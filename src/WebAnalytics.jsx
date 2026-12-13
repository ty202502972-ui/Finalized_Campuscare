import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, FileText, ShieldCheck, UserCheck } from 'lucide-react';
import MagicBento from './MagicBento.jsx';
import { buildPdf } from './pdfLite.js';
import './WebAnalytics.css';

// VITE_API_URL is canonical; VITE_API_BASE_URL (Azure-Guide spelling, with
// a trailing /api) is accepted and normalized — see src/apiClient.js.
const API = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');
const authHeaders = () => {
  // The admin session is an HttpOnly cookie; fetch sends it via credentials below.
  return { Accept: 'application/json' };
};

const PRESETS = [
  ['all', 'All time'],
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['28d', 'Last 28 days'],
  ['month', 'This month'],
  ['lastMonth', 'Last month'],
  ['year', 'This year'],
  ['custom', 'Custom range'],
];
const EMPTY = { preset: 'all', start: '', end: '', status: 'all', department: 'all', category: 'all', search: '' };
const COLORS = ['#7d0a26', '#c2410c', '#2563eb', '#0f8a5f', '#6b7280', '#b7791f', '#7c3aed', '#0e7490'];
const HISTORY_KEY = 'campuscare.exportHistory';

const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function presetRange(p) {
  const t = new Date();
  const back = (n) => new Date(t.getFullYear(), t.getMonth(), t.getDate() - n);
  const y = t.getFullYear();
  const m = t.getMonth();
  switch (p) {
    case 'today': return [iso(t), iso(t)];
    case '7d': return [iso(back(6)), iso(t)];
    case '28d': return [iso(back(27)), iso(t)];
    case 'month': return [iso(new Date(y, m, 1)), iso(t)];
    case 'lastMonth': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case 'year': return [iso(new Date(y, 0, 1)), iso(t)];
    default: return ['', ''];
  }
}

const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
const fmtHours = (h) => (h == null ? '—' : h >= 48 ? `${(h / 24).toFixed(1)} days` : `${h} hrs`);

function toQuery(f, extra = {}) {
  const p = new URLSearchParams();
  const put = (k, v) => v && v !== 'all' && p.set(k, v);
  put('start', f.start);
  put('end', f.end);
  put('status', f.status);
  put('department', f.department);
  put('category', f.category);
  put('search', f.search.trim());
  Object.entries(extra).forEach(([k, v]) => v !== '' && v != null && p.set(k, v));
  return p.toString();
}

async function api(path, qs) {
  const res = await fetch(`${API}/api/admin/analytics/${path}?${qs}`, { headers: authHeaders(), credentials: 'include' });
  if (!res.ok) {
    let msg = 'Something went wrong.';
    try {
      const body = await res.json();
      msg = body.error || body.message || msg;
    } catch { /* keep default */ }
    throw new Error(msg);
  }
  return res;
}

function describe(f) {
  const out = [];
  if (f.start || f.end) out.push({ key: 'date', label: `${f.start ? fmtDate(f.start) : 'Beginning'} – ${f.end ? fmtDate(f.end) : 'Today'}` });
  if (f.status !== 'all') out.push({ key: 'status', label: `Status: ${formatStatus(f.status)}` });
  if (f.department !== 'all') out.push({ key: 'department', label: `Department: ${f.department}` });
  if (f.category !== 'all') out.push({ key: 'category', label: `Category: ${f.category}` });
  if (f.search.trim()) out.push({ key: 'search', label: `Search: “${f.search.trim()}”` });
  return out;
}

/* ---------------- charts (plain SVG, no library) ---------------- */

function TrendChart({ points }) {
  const [hover, setHover] = useState(null);
  if (!points.length) return <Empty text="No submissions in this period." />;
  const w = 640, h = 220, pl = 34, pr = 12, pt = 14, pb = 28;
  const max = Math.max(...points.map((p) => p.count), 1);
  const nice = Math.max(4, Math.ceil(max / 4) * 4);
  const x = (i) => pl + (points.length === 1 ? (w - pl - pr) / 2 : (i * (w - pl - pr)) / (points.length - 1));
  const y = (v) => pt + (1 - v / nice) * (h - pt - pb);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.count)}`).join(' ');
  const step = Math.ceil(points.length / 7);
  return (
    <div className="wa-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Complaint submissions over time" onMouseLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map((i) => {
          const v = (nice / 4) * i;
          return (
            <g key={i}>
              <line x1={pl} x2={w - pr} y1={y(v)} y2={y(v)} className="wa-grid" />
              <text x={pl - 8} y={y(v) + 4} textAnchor="end" className="wa-axis">{v}</text>
            </g>
          );
        })}
        <path d={`${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className="wa-area" />
        <path d={path} className="wa-line" />
        {points.map((p, i) => (
          <g key={p.bucket} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - 12} y={pt} width="24" height={h - pt - pb} fill="transparent" />
            <circle cx={x(i)} cy={y(p.count)} r={hover === i ? 5 : 3} className="wa-dot" />
            {i % step === 0 && (
              <text x={x(i)} y={h - 8} textAnchor="middle" className="wa-axis">
                {new Date(p.bucket).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
              </text>
            )}
          </g>
        ))}
      </svg>
      {hover != null && (
        <div className="wa-tip" style={{ left: `${(x(hover) / w) * 100}%`, top: `${(y(points[hover].count) / h) * 100}%` }}>
          <b>{points[hover].count}</b> complaint{points[hover].count === 1 ? '' : 's'}
          <span>{fmtDate(points[hover].bucket)}</span>
        </div>
      )}
    </div>
  );
}

function Donut({ data }) {
  const total = data.reduce((a, d) => a + d.count, 0);
  const [active, setActive] = useState(null);
  if (!total) return <Empty text="No category data for these filters." />;
  const r = 52, c = 2 * Math.PI * r;
  const shown = active != null ? data[active] : null;
  return (
    <div className="wa-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Complaints by category">
        <g transform="rotate(-90 70 70)">
          {data.map((d, i) => {
            const len = (d.count / total) * c;
            const offset = (data.slice(0, i).reduce((sum, item) => sum + item.count, 0) / total) * c;
            return (
              <circle key={d.label} cx="70" cy="70" r={r} fill="none" stroke={COLORS[i % COLORS.length]}
                strokeWidth={active === i ? 20 : 16} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} />
            );
          })}
        </g>
        <text x="70" y="66" textAnchor="middle" className="wa-donut-n">{shown ? shown.count : total}</text>
        <text x="70" y="82" textAnchor="middle" className="wa-donut-l">{shown ? `${Math.round((shown.count / total) * 100)}%` : 'total'}</text>
      </svg>
      <ul className="wa-legend">
        {data.map((d, i) => (
          <li key={d.label} className={active === i ? 'on' : ''} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
            <i style={{ background: COLORS[i % COLORS.length] }} />
            <span>{formatStatus(d.label)}</span>
            <b>{d.count}</b>
            <em>{((d.count / total) * 100).toFixed(1)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bars({ data }) {
  const max = Math.max(...data.map((d) => d.count), 0);
  if (!max) return <Empty text="No department data for these filters." />;
  return (
    <ul className="wa-bars">
      {data.map((d) => (
        <li key={d.label} title={`${d.label}: ${d.count}`}>
          <span>{formatStatus(d.label)}</span>
          <div><i style={{ width: `${(d.count / max) * 100}%` }} /></div>
          <b>{d.count}</b>
        </li>
      ))}
    </ul>
  );
}

const STATUS_COLOR = {
  Submitted: '#2563eb',
  'Under Review': '#b7791f',
  'Need More Information': '#6b7280',
  'In Progress': '#7c3aed',
  Resolved: '#0f8a5f',
  Rejected: '#b42318',
  Withdrawn: '#6b7280',
  Closed: '#64748b',
};
const formatStatus = (status) => status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
function StatusBar({ data }) {
  const total = data.reduce((a, d) => a + d.count, 0);
  if (!total) return <Empty text="No status data for these filters." />;
  return (
    <>
      <div className="wa-stack" role="img" aria-label="Complaint status distribution">
        {data.filter((d) => d.count).map((d) => (
          <i key={d.label} style={{ width: `${(d.count / total) * 100}%`, background: STATUS_COLOR[d.label] || '#6b7280' }}
            title={`${d.label}: ${d.count} (${((d.count / total) * 100).toFixed(1)}%)`} />
        ))}
      </div>
      <ul className="wa-legend wa-legend-cols">
        {data.map((d) => (
          <li key={d.label}>
            <i style={{ background: STATUS_COLOR[d.label] || '#6b7280' }} />
            <span>{d.label}</span>
            <b>{d.count}</b>
            <em>{((d.count / total) * 100).toFixed(1)}%</em>
          </li>
        ))}
      </ul>
    </>
  );
}

const Empty = ({ text }) => <div className="wa-empty">{text}</div>;

/* ---------------- page ---------------- */

export default function WebAnalytics({ onViewComplaint }) {
  const [draft, setDraft] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [options, setOptions] = useState({ statuses: [], departments: [], categories: [] });
  const [overview, setOverview] = useState(null);
  const [trend, setTrend] = useState([]);
  const [gran, setGran] = useState('day');
  const [table, setTable] = useState({ rows: [], total: 0 });
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ key: 'submitted', dir: 'desc' });
  const [tableSearch, setTableSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; }
  });
  const pageSize = 10;

  const dateError = draft.start && draft.end && draft.end < draft.start ? 'End date cannot be earlier than the start date.' : '';
  const chips = useMemo(() => describe(applied), [applied]);
  const flash = (type, msg) => { setToast({ type, msg }); setTimeout(() => setToast(null), 4500); };

  useEffect(() => {
    api('options', '').then((r) => r.json()).then(setOptions).catch((e) => setError(e.message));
  }, []);

  // Cards + breakdown charts
  useEffect(() => {
    let live = true;
    api('overview', toQuery(applied))
      .then((r) => r.json())
      .then((d) => { if (live) { setOverview(d); setError(''); } })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [applied]);

  useEffect(() => {
    let live = true;
    api('trend', toQuery(applied, { granularity: gran }))
      .then((r) => r.json())
      .then((d) => live && setTrend(d.points))
      .catch(() => live && setTrend([]));
    return () => { live = false; };
  }, [applied, gran]);

  useEffect(() => {
    let live = true;
    const qs = toQuery(applied, { page, pageSize, sort: sort.key, dir: sort.dir, tableSearch: tableSearch.trim() });
    api('records', qs)
      .then((r) => r.json())
      .then((d) => live && setTable(d))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [applied, page, sort, tableSearch]);

  const setField = (k, v) =>
    setDraft((d) => {
      const next = { ...d, [k]: v };
      if (k === 'preset') {
        if (v !== 'custom') [next.start, next.end] = presetRange(v);
      } else if (k === 'start' || k === 'end') next.preset = 'custom';
      return next;
    });

  const apply = () => { if (dateError) return; setPage(1); setLoading(true); setApplied(draft); };
  const reset = () => { setDraft(EMPTY); setApplied(EMPTY); setTableSearch(''); setPage(1); setLoading(true); };
  const removeChip = (key) => {
    const next = { ...applied };
    if (key === 'date') { next.start = ''; next.end = ''; next.preset = 'all'; }
    else next[key] = key === 'search' ? '' : 'all';
    setDraft(next); setApplied(next); setPage(1); setLoading(true);
  };
  const sortBy = (key) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
    setPage(1);
  };

  const s = overview?.summary;
  const pages = Math.max(1, Math.ceil(table.total / pageSize));

  const cards = [
    {
      id: 'total',
      label: 'Total complaints',
      value: s ? s.total : '…',
      description: s ? `${s.rejected} rejected` : 'Loading summary…',
      icon: <FileText size={16} aria-hidden="true" />,
    },
    {
      id: 'resolved',
      label: 'Resolved',
      value: s ? s.resolved : '…',
      description: s ? `${s.resolutionRate}% resolution rate` : 'Loading summary…',
      icon: <CheckCircle2 size={16} aria-hidden="true" />,
    },
    {
      id: 'open',
      label: 'Open / pending',
      value: s ? s.open : '…',
      description: s ? `${s.unresolved} not yet resolved` : 'Loading summary…',
      icon: <Clock size={16} aria-hidden="true" />,
    },
    {
      id: 'rate',
      label: 'Resolution rate',
      value: s ? `${s.resolutionRate}%` : '…',
      description: 'of complaints resolved',
      icon: <ShieldCheck size={16} aria-hidden="true" />,
    },
    {
      id: 'students',
      label: 'Unique student filers',
      value: s ? s.students : '…',
      description: 'distinct students',
      icon: <UserCheck size={16} aria-hidden="true" />,
    },
    {
      id: 'resolution-time',
      label: 'Avg. resolution time',
      value: s ? fmtHours(s.avgResolutionHours) : '…',
      description: 'resolved cases only',
      icon: <Clock size={16} aria-hidden="true" />,
    },
  ];

  const columns = [
    ['ticket', 'Ticket ID'], ['title', 'Complaint title'], ['category', 'Category'], ['department', 'Department'],
    ['submitted', 'Submitted'], ['status', 'Status'], ['resolved', 'Resolved on*'],
  ];

  /* ---- export ---- */
  const [fmt, setFmt] = useState('csv');
  const [busy, setBusy] = useState(false);

  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  async function generate() {
    setBusy(true);
    try {
      const day = iso(new Date());
      const name = `CampusCare_Complaint_Report_${day}.${fmt}`;
      let count = table.total;
      let truncatedNote = '';
      if (fmt === 'csv') {
        const res = await api('export', toQuery(applied, { format: 'csv', tableSearch: tableSearch.trim() }));
        if (res.headers.get('X-CampusCare-Export-Truncated') === 'true') {
          truncatedNote = ` Export limited to the first ${res.headers.get('X-CampusCare-Export-Limit') || '50,000'} matching complaints — narrow the filters for a complete report.`;
        }
        download(await res.blob(), name);
      } else {
        const res = await api('export', toQuery(applied, { format: 'json', tableSearch: tableSearch.trim() }));
        const data = await res.json();
        count = data.total;
        if (data.truncated) {
          truncatedNote = ` Export limited to the first ${data.limit || '50,000'} matching complaints — narrow the filters for a complete report.`;
        }
        const rows = data.rows.map((r) => ({ ...r, submitted: fmtDate(r.submitted), resolved: fmtDate(r.resolved) }));
        const blob = buildPdf({
          heading: 'CampusCare — Student Complaint and Grievance Tracking System',
          title: 'Complaint Analytics Report',
          generated: new Date().toLocaleString('en-PH'),
          info: [
            ['Date range', applied.start || applied.end ? `${applied.start ? fmtDate(applied.start) : 'Beginning'} to ${applied.end ? fmtDate(applied.end) : 'Today'}` : 'All time'],
            ['Applied filters', chips.filter((c) => c.key !== 'date').map((c) => c.label)
              .concat(tableSearch.trim() ? [`Table search: ${tableSearch.trim()}`] : [])
              .join('; ') || 'None'],
            ['Matching complaints', String(data.total)],
          ],
          summary: tableSearch.trim() ? [] : [
            ['Total', s.total], ['Resolved', s.resolved], ['Rejected', s.rejected], ['Pending / open', s.open],
            ['Unique filers', s.students], ['Resolution rate', `${s.resolutionRate}%`],
          ],
          columns: [
            { key: 'ticket', label: 'Ticket ID', w: 1.2 }, { key: 'title', label: 'Complaint title', w: 3 },
            { key: 'category', label: 'Category', w: 1.6 }, { key: 'department', label: 'Department', w: 1.8 },
            { key: 'submitted', label: 'Submitted', w: 1.3 }, { key: 'status', label: 'Status', w: 1.2 },
            { key: 'resolved', label: 'Resolved on (estimated)', w: 1.3 },
          ],
          rows,
        });
        download(blob, name);
      }
      const entry = { name, at: new Date().toISOString(), format: fmt.toUpperCase(), count };
      const next = [entry, ...history].slice(0, 8);
      setHistory(next);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
      setExportOpen(false);
      flash('ok', `${name} downloaded (${count} complaints).${truncatedNote}`);
    } catch (e) {
      flash('err', `Export failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  const refresh = useCallback(() => {
    setLoading(true);
    setApplied((a) => ({ ...a }));
  }, []);

  return (
    <section className="wa">
      <header className="wa-head">
        <div>
          <h2>Web Analytics</h2>
          <p>Track complaint activity, spot patterns, and export reports.</p>
        </div>
        <div className="wa-head-actions">
          <button className="wa-btn ghost" onClick={refresh}>Refresh</button>
          <button className="wa-btn primary" onClick={() => setExportOpen(true)}>Export report</button>
        </div>
      </header>

      {/* filters */}
      <div className="wa-card wa-filters">
        <div className="wa-grid-f">
          <label>Date range
            <select value={draft.preset} onChange={(e) => setField('preset', e.target.value)}>
              {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>From
            <input type="date" value={draft.start} max={draft.end || undefined} onChange={(e) => setField('start', e.target.value)} />
          </label>
          <label>To
            <input type="date" value={draft.end} min={draft.start || undefined} onChange={(e) => setField('end', e.target.value)} />
          </label>
          <label>Status
            <select value={draft.status} onChange={(e) => setField('status', e.target.value)}>
              <option value="all">All statuses</option>
              {options.statuses.map((x) => <option key={x} value={x}>{formatStatus(x)}</option>)}
            </select>
          </label>
          <label>Department
            <select value={draft.department} onChange={(e) => setField('department', e.target.value)}>
              <option value="all">All departments</option>
              {options.departments.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Category
            <select value={draft.category} onChange={(e) => setField('category', e.target.value)}>
              <option value="all">All categories</option>
              {options.categories.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="wide">Search
            <input type="search" placeholder="Ticket ID, title, category, department…" value={draft.search}
              onChange={(e) => setField('search', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
          </label>
          <div className="wa-f-actions">
            <button className="wa-btn primary" onClick={apply} disabled={!!dateError}>Apply filters</button>
            <button className="wa-btn ghost" onClick={reset}>Reset</button>
          </div>
        </div>
        {dateError && <p className="wa-err">{dateError}</p>}
        <div className="wa-chips">
          <span className="wa-count">{s ? s.total : '…'} matching complaint{s && s.total === 1 ? '' : 's'}</span>
          {chips.length === 0 && <span className="wa-muted">No filters applied</span>}
          {chips.map((c) => (
            <button key={c.key} className="wa-chip" onClick={() => removeChip(c.key)} title="Remove this filter">
              {c.label}<span aria-hidden>×</span>
            </button>
          ))}
        </div>
      </div>

      {error && <div className="wa-banner err" role="alert">{error}</div>}

      <MagicBento
        items={cards.map((card) => ({
          id: card.id,
          label: card.label,
          content: (
            <>
              <div className="magic-bento__header">
                <span className="magic-bento__icon">{card.icon}</span>
                <span className="magic-bento__label">{card.label}</span>
              </div>
              <div className="wa-magic-value">{card.value}</div>
              <div className="magic-bento__text">
                <p className="magic-bento__description">{card.description}</p>
              </div>
            </>
          ),
        }))}
        columns={4}
        rowHeight={200}
        gap={12}
        radius={20}
        enableBorderGlow
        enableSpotlight
        spotlightRadius={300}
        clickEffect
        enableStars={false}
        particleCount={24}
        enableTilt={false}
        enableMagnetism={false}
        textAutoHide
        intro
        theme="light"
        glowColor="#c50337"
        className={`wa-magic-bento${loading ? ' loading' : ''}`}
      />

      {/* charts */}
      {s && s.total === 0 ? (
        <div className="wa-card wa-nomatch">
          <h3>No complaints match these filters</h3>
          <p>Try widening the date range or removing a filter.</p>
          <button className="wa-btn ghost" onClick={reset}>Reset filters</button>
        </div>
      ) : (
        <div className="wa-charts">
          <div className="wa-card span2">
            <div className="wa-card-h">
              <h3>Submission trend</h3>
              <div className="wa-seg">
                {['day', 'week', 'month'].map((g) => (
                  <button key={g} className={gran === g ? 'on' : ''} onClick={() => setGran(g)}>
                    {g === 'day' ? 'Daily' : g === 'week' ? 'Weekly' : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>
            <TrendChart points={trend} />
          </div>
          <div className="wa-card"><h3>By category</h3><Donut data={overview?.byCategory || []} /></div>
          <div className="wa-card"><h3>By department</h3><Bars data={overview?.byDepartment || []} /></div>
          <div className="wa-card span2"><h3>Status distribution</h3><StatusBar data={overview?.byStatus || []} /></div>
        </div>
      )}

      {/* table */}
      <div className="wa-card wa-table-card">
        <div className="wa-card-h">
          <h3>Complaint records <span className="wa-muted">({table.total})</span></h3>
          <input className="wa-mini-search" type="search" placeholder="Search within results…" value={tableSearch}
            onChange={(e) => { setTableSearch(e.target.value); setPage(1); }} />
        </div>
        <div className="wa-scroll">
          <table>
            <thead>
              <tr>
                {columns.map(([k, l]) => (
                  <th key={k} onClick={() => sortBy(k)} aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                    {l}<span>{sort.key === k ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={r.ticket}>
                  <td className="mono">{r.ticket}</td>
                  <td className="ttl">{r.title}</td>
                  <td>{r.category}</td>
                  <td>{r.department}</td>
                  <td>{fmtDate(r.submitted)}</td>
                  <td><span className="wa-pill" style={{ '--c': STATUS_COLOR[r.status] || '#6b7280' }}>{formatStatus(r.status)}</span></td>
                  <td>{fmtDate(r.resolved)}</td>
                  <td><button className="wa-link" onClick={() => onViewComplaint?.(r.ticket)}>View</button></td>
                </tr>
              ))}
              {table.rows.length === 0 && (
                <tr><td colSpan="8" className="wa-empty-row">No complaints to show.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="wa-pager">
          <span>
            {table.total ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, table.total)} of ${table.total}` : '0 results'}
          </span>
          <div>
            <button className="wa-btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="wa-muted"> Page {page} of {pages} </span>
            <button className="wa-btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
          <p className="wa-muted wa-note">* The schema has no resolved_at column. For resolved complaints, this date is estimated from updated_at.</p>
        </div>
      </div>

      {/* export history */}
      {history.length > 0 && (
        <div className="wa-card">
          <div className="wa-card-h">
            <h3>Recent exports</h3>
            <button className="wa-link" onClick={() => { setHistory([]); localStorage.removeItem(HISTORY_KEY); }}>Clear</button>
          </div>
          <ul className="wa-history">
            {history.map((h) => (
              <li key={h.at + h.name}>
                <span className="mono">{h.name}</span>
                <span>{h.format}</span>
                <span>{h.count} records</span>
                <span className="wa-muted">{new Date(h.at).toLocaleString('en-PH')}</span>
              </li>
            ))}
          </ul>
          <p className="wa-muted wa-note">Stored in this browser only.</p>
        </div>
      )}

      {/* export dialog */}
      {exportOpen && (
        <div className="wa-modal" role="dialog" aria-modal="true" aria-labelledby="wa-exp-t" onClick={() => !busy && setExportOpen(false)}>
          <div className="wa-dialog" onClick={(e) => e.stopPropagation()}>
            <h3 id="wa-exp-t">Export report</h3>
            <div className="wa-fmt">
              {[['csv', 'CSV', 'Opens in Excel or Google Sheets'], ['pdf', 'PDF', 'Printable report with summary']].map(([v, l, d]) => (
                <label key={v} className={fmt === v ? 'on' : ''}>
                  <input type="radio" name="fmt" checked={fmt === v} onChange={() => setFmt(v)} />
                  <b>{l}</b><small>{d}</small>
                </label>
              ))}
            </div>
            <dl className="wa-review">
              <dt>Date range</dt>
              <dd>{applied.start || applied.end ? `${applied.start ? fmtDate(applied.start) : 'Beginning'} – ${applied.end ? fmtDate(applied.end) : 'Today'}` : 'All time'}</dd>
              <dt>Filters</dt>
              <dd>{chips.filter((c) => c.key !== 'date').map((c) => c.label).join(' · ') || 'None'}</dd>
              <dt>Complaints included</dt>
              <dd><b>{table.total}</b></dd>
            </dl>
            {table.total === 0 && <p className="wa-err">Nothing to export. Adjust your filters first.</p>}
            <div className="wa-dialog-actions">
              <button className="wa-btn ghost" onClick={() => setExportOpen(false)} disabled={busy}>Cancel</button>
              <button className="wa-btn primary" onClick={generate} disabled={busy || table.total === 0}>
                {busy ? 'Generating…' : 'Generate report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`wa-toast ${toast.type}`} role="status">{toast.msg}</div>}
    </section>
  );
}
