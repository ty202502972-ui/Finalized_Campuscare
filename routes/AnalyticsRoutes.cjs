// analyticsRoutes.cjs
// Complaint analytics + export endpoints for the CampusCare Admin Portal.
//
// Mount it once in server.cjs, after your `pool` and admin-auth middleware exist:
//
//   require('./AnalyticsRoutes.cjs')({ app, pool, requireAdmin });
//
// `requireAdmin` authenticates a session and restricts access to admins.
// Nothing is stored: all numbers are computed from the complaints table on each request.
// Resolution dates come from complaints.resolved_at (maintained on status transitions);
// updated_at is only a fallback for rows resolved before that column existed.

// Identifiers are trusted config, never user input.
const T = {
  table: 'complaints c',
  id: 'c.public_id',
  title: 'c.title',
  category: 'c.category',
  department: 'c.department',
  status: 'c.status',
  student: 'c.student_id',
  created: 'c.created_at',
  resolved: "COALESCE(c.resolved_at, CASE WHEN c.status IN ('Resolved', 'Closed') THEN c.updated_at END)",
};
const MAX_EXPORT_ROWS = 50000;
const STATUSES = [
  'Submitted',
  'Under Review',
  'Need More Information',
  'In Progress',
  'Resolved',
  'Rejected',
  'Withdrawn',
  'Closed',
];
const RESOLVED = 'Resolved';
const REJECTED = 'Rejected';

const DEPT = `COALESCE(NULLIF(TRIM(${T.department}), ''), 'Unassigned')`;
const CAT = `COALESCE(NULLIF(TRIM(${T.category}), ''), 'Uncategorized')`;

const SORTS = {
  ticket: T.id,
  title: T.title,
  category: CAT,
  department: DEPT,
  submitted: T.created,
  status: T.status,
  resolved: T.resolved,
};

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
const isAll = (v) => !v || v.toLowerCase() === 'all';

// Builds one WHERE clause shared by overview, table and export, so they can never disagree.
function buildWhere(query) {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  const start = clean(query.start);
  const end = clean(query.end);
  if (start && !isDate(start)) return { error: 'Invalid start date.' };
  if (end && !isDate(end)) return { error: 'Invalid end date.' };
  if (start && end && end < start) return { error: 'End date cannot be earlier than start date.' };
  if (start) add(`${T.created}::date >= ?`, start);
  if (end) add(`${T.created}::date <= ?`, end);

  const status = clean(query.status);
  if (!isAll(status)) {
    const match = STATUSES.find((s) => s.toLowerCase() === status.toLowerCase());
    if (!match) return { error: 'Unknown status.' };
    add(`LOWER(${T.status}) = LOWER(?)`, match);
  }

  const department = clean(query.department);
  if (!isAll(department)) add(`${DEPT} = ?`, department);

  const category = clean(query.category);
  if (!isAll(category)) add(`${CAT} = ?`, category);

  // Two search boxes (filter panel + table) are ANDed together.
  for (const key of ['search', 'tableSearch']) {
    const term = clean(query[key]);
    if (!term) continue;
    const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
    params.push(like);
    const n = `$${params.length}`;
    where.push(
      `(${T.id}::text ILIKE ${n} OR ${T.title} ILIKE ${n} OR ${CAT} ILIKE ${n} OR ${DEPT} ILIKE ${n})`
    );
  }

  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

function csvCell(v) {
  let s = v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

module.exports = function mountAnalytics({ app, pool, requireAdmin }) {
  if (!requireAdmin || (Array.isArray(requireAdmin) && requireAdmin.length === 0)) {
    throw new TypeError('An admin authentication middleware is required for analytics routes.');
  }
  const guard = requireAdmin;
  const base = '/api/admin/analytics';

  const parse = (req, res) => {
    const w = buildWhere(req.query);
    if (w.error) {
      res.status(400).json({ error: w.error });
      return null;
    }
    return w;
  };

  // Dropdown options come from real data.
  app.get(`${base}/options`, guard, async (req, res) => {
    try {
      const [d, c] = await Promise.all([
        pool.query(`SELECT DISTINCT ${DEPT} AS v FROM ${T.table} ORDER BY 1`),
        pool.query(`SELECT DISTINCT ${CAT} AS v FROM ${T.table} ORDER BY 1`),
      ]);
      res.json({
        statuses: STATUSES,
        departments: d.rows.map((r) => r.v),
        categories: c.rows.map((r) => r.v),
      });
    } catch (e) {
      console.error('analytics/options', e);
      res.status(500).json({ error: 'Could not load filter options.' });
    }
  });

  // Summary cards + category / department / status breakdowns.
  app.get(`${base}/overview`, guard, async (req, res) => {
    const w = parse(req, res);
    if (!w) return;
    try {
      const [sum, cat, dep, st] = await Promise.all([
        pool.query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE LOWER(${T.status}) IN (LOWER('${RESOLVED}'), 'closed'))::int AS resolved,
                  COUNT(DISTINCT ${T.student})::int AS students,
                  AVG(EXTRACT(EPOCH FROM (${T.resolved} - ${T.created})) / 3600.0)
                    FILTER (WHERE LOWER(${T.status}) IN (LOWER('${RESOLVED}'), 'closed') AND ${T.resolved} IS NOT NULL) AS avg_hours
             FROM ${T.table} ${w.sql}`,
          w.params
        ),
        pool.query(
          `SELECT ${CAT} AS label, COUNT(*)::int AS count FROM ${T.table} ${w.sql}
            GROUP BY 1 ORDER BY 2 DESC, 1`,
          w.params
        ),
        pool.query(
          `SELECT ${DEPT} AS label, COUNT(*)::int AS count FROM ${T.table} ${w.sql}
            GROUP BY 1 ORDER BY 2 DESC, 1`,
          w.params
        ),
        pool.query(
          `SELECT ${T.status} AS label, COUNT(*)::int AS count FROM ${T.table} ${w.sql} GROUP BY 1`,
          w.params
        ),
      ]);

      const s = sum.rows[0];
      const rejected = st.rows
        .filter((r) => (r.label || '').toLowerCase() === REJECTED.toLowerCase())
        .reduce((a, r) => a + r.count, 0);
      const withdrawn = st.rows
        .filter((r) => (r.label || '').toLowerCase() === 'withdrawn')
        .reduce((a, r) => a + r.count, 0);
      const open = s.total - s.resolved - rejected - withdrawn;
      const byStatus = STATUSES.map((name) => ({
        label: name,
        count: st.rows
          .filter((r) => (r.label || '').toLowerCase() === name.toLowerCase())
          .reduce((a, r) => a + r.count, 0),
      }));

      res.json({
        summary: {
          total: s.total,
          resolved: s.resolved,
          rejected,
          open,
          unresolved: s.total - s.resolved,
          students: s.students,
          resolutionRate: s.total ? Math.round((s.resolved / s.total) * 1000) / 10 : 0,
          avgResolutionHours: s.avg_hours == null ? null : Math.round(Number(s.avg_hours) * 10) / 10,
        },
        byCategory: cat.rows,
        byDepartment: dep.rows,
        byStatus,
      });
    } catch (e) {
      console.error('analytics/overview', e);
      res.status(500).json({ error: 'Could not load analytics.' });
    }
  });

  // Submission trend (day / week / month).
  app.get(`${base}/trend`, guard, async (req, res) => {
    const w = parse(req, res);
    if (!w) return;
    const unit = { day: 'day', week: 'week', month: 'month' }[req.query.granularity] || 'day';
    try {
      const r = await pool.query(
        `SELECT TO_CHAR(DATE_TRUNC('${unit}', ${T.created}), 'YYYY-MM-DD') AS bucket, COUNT(*)::int AS count
           FROM ${T.table} ${w.sql} GROUP BY 1 ORDER BY 1`,
        w.params
      );
      res.json({ granularity: unit, points: r.rows });
    } catch (e) {
      console.error('analytics/trend', e);
      res.status(500).json({ error: 'Could not load trend.' });
    }
  });

  const selectCols = `${T.id} AS ticket, ${T.title} AS title, ${CAT} AS category, ${DEPT} AS department,
                      ${T.created} AS submitted, ${T.status} AS status, ${T.resolved} AS resolved`;

  // Paginated records table.
  app.get(`${base}/records`, guard, async (req, res) => {
    const w = parse(req, res);
    if (!w) return;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(req.query.pageSize, 10) || 10));
    const sortCol = SORTS[req.query.sort] || SORTS.submitted;
    const dir = req.query.dir === 'asc' ? 'ASC' : 'DESC';
    try {
      const [count, rows] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS n FROM ${T.table} ${w.sql}`, w.params),
        pool.query(
          `SELECT ${selectCols} FROM ${T.table} ${w.sql}
            ORDER BY ${sortCol} ${dir} NULLS LAST, ${T.id} DESC
            LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
          w.params
        ),
      ]);
      res.json({ total: count.rows[0].n, page, pageSize, rows: rows.rows });
    } catch (e) {
      console.error('analytics/records', e);
      res.status(500).json({ error: 'Could not load complaint records.' });
    }
  });

  // Export: same filters, no pagination. format=csv downloads a file, format=json feeds the PDF builder.
  // Capped at MAX_EXPORT_ROWS; the true total and truncation flag are reported in
  // X-CampusCare-Export-* headers (CSV) and the JSON body so callers can warn the user.
  app.get(`${base}/export`, guard, async (req, res) => {
    const w = parse(req, res);
    if (!w) return;
    try {
      const [countResult, rowsResult] = await Promise.all([
        pool.query(`SELECT COUNT(*)::bigint AS total FROM ${T.table} ${w.sql}`, w.params),
        pool.query(
          `SELECT ${selectCols} FROM ${T.table} ${w.sql}
           ORDER BY ${T.created} DESC, ${T.id} DESC
           LIMIT $${w.params.length + 1}`,
          [...w.params, MAX_EXPORT_ROWS + 1],
        ),
      ]);
      const total = Number(countResult.rows[0].total);
      if (!total) return res.status(404).json({ error: 'No complaints match the selected filters.' });
      const truncated = total > MAX_EXPORT_ROWS;
      const rows = rowsResult.rows.slice(0, MAX_EXPORT_ROWS);
      res.setHeader('X-CampusCare-Export-Count', String(total));
      res.setHeader('X-CampusCare-Export-Limit', String(MAX_EXPORT_ROWS));
      res.setHeader('X-CampusCare-Export-Truncated', String(truncated));

      if (req.query.format === 'csv') {
        const head = ['Ticket ID', 'Complaint Title', 'Category', 'Department', 'Submission Date', 'Current Status', 'Resolution Date'];
        const lines = [head.join(',')].concat(
          rows.map((x) =>
            [x.ticket, x.title, x.category, x.department, x.submitted, x.status, x.resolved].map(csvCell).join(',')
          )
        );
        const day = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="CampusCare_Complaint_Report_${day}.csv"`);
        return res.send('\uFEFF' + lines.join('\r\n')); // BOM so Excel reads UTF-8
      }
      return res.json({ total, rows, truncated, limit: MAX_EXPORT_ROWS });
    } catch (e) {
      console.error('analytics/export', e);
      res.status(500).json({ error: 'Export failed. Please try again.' });
    }
  });
};

module.exports.buildWhere = buildWhere;
module.exports.csvCell = csvCell;
module.exports.MAX_EXPORT_ROWS = MAX_EXPORT_ROWS;