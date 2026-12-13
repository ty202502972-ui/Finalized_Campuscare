const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// End-to-end API integration tests. They boot the real server against a real
// PostgreSQL database, create throwaway users/complaints, exercise the main
// flows, and clean up after themselves. They run only when explicitly enabled
// (CAMPUSCARE_RUN_INTEGRATION=1, set in CI with a Postgres service) so the
// default `npm test` stays fast and DB-free.
const RUN_INTEGRATION = process.env.CAMPUSCARE_RUN_INTEGRATION === '1';

const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
const CSRF_HEADERS = { 'Content-Type': 'application/json', 'X-CSRF-Protection': '1' };

test.describe('CampusCare API integration', { skip: !RUN_INTEGRATION && 'set CAMPUSCARE_RUN_INTEGRATION=1 (with a configured PostgreSQL database) to run' }, () => {
  const root = path.join(__dirname, '..');
  const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const studentId = `2099-${String((Date.now() + Math.floor(Math.random() * 100000)) % 100000).padStart(5, '0')}`;
  const adminUserId = `itadmin${runId.slice(0, 6)}`.slice(0, 20);
  const superadminUserId = `itsuper${runId.slice(0, 6)}`.slice(0, 20);
  const studentEmail = `itstudent-${runId}@wmsu.edu.ph`;
  const adminEmail = `itadmin-${runId}@wmsu.edu.ph`;
  const superadminEmail = `itsuper-${runId}@wmsu.edu.ph`;
  const fillerPrefix = `CMP-IT-${runId}-`;
  const port = 19100 + Math.floor(Math.random() * 800);
  const base = `http://127.0.0.1:${port}`;

  let db;
  let server;
  let studentCookie;
  let adminCookie;
  let superadminCookie;
  let complaintId;
  let departmentId;
  let registeredStudentId;

  const api = async (method, requestPath, cookie, body) => {
    const res = await fetch(base + requestPath, {
      method,
      headers: { ...CSRF_HEADERS, ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON body */ }
    return { status: res.status, json, text, headers: res.headers };
  };

  const login = async (identifier, password) => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(res.status, 200, `login failed for ${identifier}`);
    await res.json().catch(() => {});
    return (res.headers.get('set-cookie') || '').split(';')[0];
  };

  // OTP integration tests run against the non-production Gmail capture
  // hook: each OTP email the server "sends" is appended to this file as
  // JSON (from the Gmail sender to the WMSU recipient) instead of going
  // to real Gmail. Skipped unless CAMPUSCARE_OTP_CAPTURE_FILE is set.
  const otpCapturePath = process.env.CAMPUSCARE_OTP_CAPTURE_FILE || '';
  const readLatestCapturedOtpMail = (to, subjectPart) => {
    if (!otpCapturePath || !fs.existsSync(otpCapturePath)) return null;
    const lines = fs.readFileSync(otpCapturePath, 'utf8').split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      try {
        const mail = JSON.parse(lines[i]);
        if (mail.to === to && String(mail.subject).includes(subjectPart)) return mail;
      } catch { /* ignore partial line */ }
    }
    return null;
  };
  const extractOtpCode = (mail) => {
    const match = /\b(\d{6})\b/.exec(String(mail?.text || ''));
    return match ? match[1] : null;
  };

  test.before(async () => {
    require('../config/loadEnv.cjs');
    db = require('../config/db.cjs');
    const bcrypt = require('bcryptjs');

    await db.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, email_verified_at, cor_status)
       VALUES ($1, $2, $3, $4, 'student', CURRENT_TIMESTAMP, 'approved')`,
      [studentId, 'Integration Student', studentEmail, await bcrypt.hash('StudentPass1', 12)],
    );
    await db.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, is_active, must_change_password)
       VALUES ($1, $2, $3, $4, 'admin', TRUE, FALSE)`,
      [adminUserId, 'Integration Admin', adminEmail, await bcrypt.hash('AdminPass1', 12)],
    );
    await db.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, is_active, must_change_password)
       VALUES ($1, $2, $3, $4, 'superadmin', TRUE, FALSE)`,
      [superadminUserId, 'Integration Superadmin', superadminEmail, await bcrypt.hash('SuperadminPass1', 12)],
    );
    const department = await db.query(
      'INSERT INTO departments (name, email) VALUES ($1, $2) RETURNING id',
      [`Integration Department ${runId}`, `dept-${runId}@wmsu.edu.ph`],
    );
    departmentId = department.rows[0].id;
    // Filler rows proving export truncation (deleted in after()).
    await db.query(
      `INSERT INTO complaints (public_id, user_id, submitted_by, submitted_by_name, student_id, category, title, description, location, urgency)
       SELECT $1 || g, $2, $3, 'Integration Student', $2, 'Other', 'Filler ' || g, 'filler', '', 1
       FROM generate_series(1, 50001) AS g`,
      [fillerPrefix, studentId, studentEmail],
    );

    server = spawn(process.execPath, ['server.cjs'], {
      cwd: root,
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const deadline = Date.now() + 30000;
    for (;;) {
      try {
        const res = await fetch(base + '/api/health/live');
        if (res.ok) break;
      } catch { /* not up yet */ }
      if (Date.now() > deadline) throw new Error('Test server did not start in time.');
      await new Promise((resolve) => { setTimeout(resolve, 250); });
    }

    studentCookie = await login(studentEmail, 'StudentPass1');
    adminCookie = await login(adminEmail, 'AdminPass1');
    superadminCookie = await login(superadminEmail, 'SuperadminPass1');
  });

  test.after(async () => {
    if (server) server.kill();
    if (db) {
      await db.query('DELETE FROM complaints WHERE public_id LIKE $1', [`${fillerPrefix}%`]).catch(() => {});
      await db.query('DELETE FROM complaints WHERE user_id IN ($1, $2, $3, $4)', [studentId, adminUserId, superadminUserId, registeredStudentId || '']).catch(() => {});
      await db.query('DELETE FROM users WHERE id IN ($1, $2, $3, $4)', [studentId, adminUserId, superadminUserId, registeredStudentId || '']).catch(() => {});
      if (departmentId) {
        await db.query('DELETE FROM departments WHERE id = $1', [departmentId]).catch(() => {});
      }
      await db.end().catch(() => {});
    }
  });

  test('health ready verifies schema completeness', async () => {
    const res = await fetch(base + '/api/health/ready');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', database: 'connected' });
  });

  test('complaint create returns attachment; list strips data; detail includes it', async () => {
    const created = await api('POST', '/api/complaints', studentCookie, {
      category: 'Other',
      title: 'Integration attachment check',
      description: 'list must omit base64 data, detail must include it',
      location: 'Room 1',
      urgency: 2,
      attachment: { name: 'evidence.png', type: 'image/png', data: PNG_DATA_URL },
    });
    assert.equal(created.status, 201, created.text.slice(0, 200));
    complaintId = created.json.complaint.id;
    assert.equal(created.json.complaint.attachment.data, PNG_DATA_URL);

    const list = await api('GET', '/api/complaints?limit=100', studentCookie);
    assert.equal(list.status, 200);
    const inList = list.json.complaints.find((c) => c.id === complaintId);
    assert.ok(inList, 'created complaint should appear in the student list');
    assert.equal(inList.attachment.name, 'evidence.png');
    assert.equal('data' in inList.attachment, false, 'list payload must not embed base64 attachment data');
    assert.equal(typeof list.json.total, 'number');
    assert.equal(typeof list.json.hasMore, 'boolean');

    const detail = await api('GET', `/api/complaints/${complaintId}`, studentCookie);
    assert.equal(detail.status, 200);
    assert.equal(detail.json.complaint.attachment.data, PNG_DATA_URL);
  });

  test('resolved_at is set on resolve and cleared on reopen', async () => {
    const assigned = await api('PATCH', `/api/complaints/${complaintId}/reviewer`, adminCookie, { reviewerId: adminUserId });
    assert.equal(assigned.status, 200, assigned.text.slice(0, 200));
    assert.equal(assigned.json.complaint.status, 'Under Review');
    assert.equal(assigned.json.complaint.resolvedAt, null);

    const resolved = await api('PATCH', `/api/complaints/${complaintId}/status`, adminCookie, { status: 'Resolved', statusNote: 'Fixed.' });
    assert.equal(resolved.status, 200, resolved.text.slice(0, 200));
    assert.ok(resolved.json.complaint.resolvedAt, 'resolvedAt must be set after resolving');

    const reopened = await api('PATCH', `/api/complaints/${complaintId}/status`, adminCookie, { status: 'In Progress' });
    assert.equal(reopened.status, 200, reopened.text.slice(0, 200));
    assert.equal(reopened.json.complaint.resolvedAt, null, 'resolvedAt must be cleared on reopen');

    const detail = await api('GET', `/api/complaints/${complaintId}`, adminCookie);
    assert.equal(detail.json.complaint.resolvedAt, null);
  });

  test('analytics export reports truncation at the 50,000 row cap', async () => {
    const search = encodeURIComponent(fillerPrefix);
    const exp = await api('GET', `/api/admin/analytics/export?format=json&search=${search}`, adminCookie);
    assert.equal(exp.status, 200, exp.text.slice(0, 200));
    assert.equal(exp.json.total, 50001);
    assert.equal(exp.json.truncated, true);
    assert.equal(exp.json.limit, 50000);
    assert.equal(exp.json.rows.length, 50000);
    assert.equal(exp.headers.get('x-campuscare-export-truncated'), 'true');
    assert.equal(exp.headers.get('x-campuscare-export-count'), '50001');

    const csv = await fetch(base + `/api/admin/analytics/export?format=csv&search=${search}`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(csv.status, 200);
    assert.equal(csv.headers.get('x-campuscare-export-truncated'), 'true');
    const firstLine = (await csv.text()).split('\n')[0];
    assert.match(firstLine, /Resolution Date/);
    assert.doesNotMatch(firstLine, /estimated/);
  });

  test('departments list is public and registration stores department_id', async () => {
    const listed = await fetch(base + '/api/auth/departments');
    assert.equal(listed.status, 200);
    const { departments } = await listed.json();
    assert.ok(departments.some((d) => d.id === departmentId), 'temp department should be listed');

    const numericBase = 10000 + (Date.now() % 80000);
    registeredStudentId = `2099-${numericBase}`;
    const registered = await api('POST', '/api/auth/register', null, {
      id: registeredStudentId,
      first_name: 'Dept',
      middle_name: 'Marie',
      last_name: 'Tester',
      email: `dept-${runId}@wmsu.edu.ph`,
      password: 'StudentPass1',
      confirm_password: 'StudentPass1',
      department_id: departmentId,
    });
    assert.equal(registered.status, 201, registered.text.slice(0, 200));
    assert.equal(registered.json.user.department_id, departmentId);
    assert.equal(registered.json.user.full_name, 'Dept Marie Tester');

    const mismatchedPasswords = await api('POST', '/api/auth/register', null, {
      id: `2099-${numericBase + 2}`,
      first_name: 'Password',
      last_name: 'Mismatch',
      email: `mismatch-${runId}@wmsu.edu.ph`,
      password: 'StudentPass1',
      confirm_password: 'DifferentPass1',
    });
    assert.equal(mismatchedPasswords.status, 400);
    assert.match(mismatchedPasswords.json.message, /passwords do not match/i);

    const bogus = await api('POST', '/api/auth/register', null, {
      id: `2099-${numericBase + 1}`,
      first_name: 'Bad',
      last_name: 'Dept',
      email: `baddept-${runId}@wmsu.edu.ph`,
      password: 'StudentPass1',
      confirm_password: 'StudentPass1',
      department_id: 999999,
    });
    assert.equal(bogus.status, 400, bogus.text.slice(0, 200));
    assert.match(bogus.json.message, /department/i);
  });

  test('blocked students cannot file complaints until an admin unblocks them', async () => {
    const payload = {
      category: 'Other',
      title: 'Integration blocked check',
      description: 'should be rejected while blocked',
      location: '',
      urgency: 1,
      attachment: null,
    };

    const selfToggle = await api('PATCH', `/api/auth/students/${studentId}/submission-blocked`, studentCookie, { isSubmissionBlocked: true });
    assert.equal(selfToggle.status, 403, 'students must not toggle their own block');

    const blocked = await api('PATCH', `/api/auth/students/${studentId}/submission-blocked`, adminCookie, { isSubmissionBlocked: true });
    assert.equal(blocked.status, 200, blocked.text.slice(0, 200));
    assert.equal(blocked.json.student.is_submission_blocked, true);

    const whileBlocked = await api('POST', '/api/complaints', studentCookie, payload);
    assert.equal(whileBlocked.status, 403, whileBlocked.text.slice(0, 200));
    assert.match(whileBlocked.json.message, /submission access is currently blocked/i);

    const unblocked = await api('PATCH', `/api/auth/students/${studentId}/submission-blocked`, adminCookie, { isSubmissionBlocked: false });
    assert.equal(unblocked.status, 200, unblocked.text.slice(0, 200));
    assert.equal(unblocked.json.student.is_submission_blocked, false);

    const afterUnblock = await api('POST', '/api/complaints', studentCookie, payload);
    assert.equal(afterUnblock.status, 201, afterUnblock.text.slice(0, 200));
  });

  test('unauthenticated and malformed requests get JSON errors', async () => {
    const unauth = await api('GET', '/api/complaints', null);
    assert.equal(unauth.status, 401);
    assert.equal(unauth.json.message, 'A valid session is required.');

    const malformed = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: '{bad json',
    });
    assert.equal(malformed.status, 400);
    const body = await malformed.json();
    assert.equal(body.message, 'The request body is not valid JSON.');
  });

  test('superadmin can issue a student one-time password and student must change it', async () => {
    const searchPath = `/api/auth/students?search=${encodeURIComponent(studentId)}`;
    const studentDenied = await api('GET', searchPath, studentCookie);
    assert.equal(studentDenied.status, 403);
    const adminDenied = await api('GET', searchPath, adminCookie);
    assert.equal(adminDenied.status, 403);

    const invalidSearch = await api('GET', '/api/auth/students?search=a', superadminCookie);
    assert.equal(invalidSearch.status, 400);

    const search = await api('GET', searchPath, superadminCookie);
    assert.equal(search.status, 200, search.text.slice(0, 200));
    assert.equal(search.json.students.length, 1);
    assert.equal(search.json.students[0].id, studentId);
    assert.equal('password_hash' in search.json.students[0], false);

    const reset = await api(
      'POST',
      `/api/auth/students/${encodeURIComponent(studentId)}/reset-password`,
      superadminCookie,
    );
    assert.equal(reset.status, 200, reset.text.slice(0, 200));
    assert.match(reset.json.temporaryPassword, /^[A-Za-z0-9_-]{20,}$/);
    assert.equal(reset.json.student.id, studentId);

    const oldSession = await api('GET', '/api/auth/session', studentCookie);
    assert.equal(oldSession.status, 401, 'reset should revoke the student’s existing session');

    const temporaryCookie = await login(studentId, reset.json.temporaryPassword);
    const blockedUntilChanged = await api('GET', '/api/complaints', temporaryCookie);
    assert.equal(blockedUntilChanged.status, 403);
    assert.equal(blockedUntilChanged.json.code, 'PASSWORD_CHANGE_REQUIRED');

    const changed = await api('POST', '/api/auth/password/change', temporaryCookie, {
      currentPassword: reset.json.temporaryPassword,
      newPassword: 'StudentNewPass2',
    });
    assert.equal(changed.status, 200, changed.text.slice(0, 200));
    const session = await api('GET', '/api/auth/session', temporaryCookie);
    assert.equal(session.status, 200);
    assert.equal(session.json.user.mustChangePassword, false);
  });

  test('verification OTP goes from the Gmail sender to the WMSU recipient and verifies', { skip: !otpCapturePath && 'set CAMPUSCARE_OTP_CAPTURE_FILE (capture mode) to run OTP integration tests' }, async () => {
    // The preceding test changed the student's password and revoked the
    // seeded studentCookie, so authenticate afresh with the new password.
    const otpCookie = await login(studentEmail, 'StudentNewPass2');
    const sent = await api('POST', '/api/auth/verification/send', otpCookie);
    assert.equal(sent.status, 200, sent.text.slice(0, 200));

    const mail = readLatestCapturedOtpMail(studentEmail, 'verification code');
    assert.ok(mail, 'expected a captured verification email to the WMSU recipient');
    assert.match(mail.from, /<[^>]+@gmail\.com>/, 'OTP must be sent from the Gmail account');
    assert.equal(mail.to, studentEmail);
    const code = extractOtpCode(mail);
    assert.ok(code, 'verification email should contain a 6-digit code');

    const wrongCode = code === '000000' ? '111111' : '000000';
    const wrong = await api('POST', '/api/auth/verification/verify', otpCookie, { code: wrongCode });
    assert.equal(wrong.status, 400);

    const verified = await api('POST', '/api/auth/verification/verify', otpCookie, { code });
    assert.equal(verified.status, 200, verified.text.slice(0, 200));
    assert.equal(verified.json.user.emailVerified, true);
  });

  // NOTE: must run last in this suite — a successful reset revokes all of
  // the student's sessions, including studentCookie used above.
  test('password reset OTP goes from the Gmail sender to the WMSU recipient and resets the password', { skip: !otpCapturePath && 'set CAMPUSCARE_OTP_CAPTURE_FILE (capture mode) to run OTP integration tests' }, async () => {
    const forgot = await api('POST', '/api/auth/password/forgot', null, { email: studentEmail });
    assert.equal(forgot.status, 200, forgot.text.slice(0, 200));
    assert.match(forgot.json.message, /email address/);

    const mail = readLatestCapturedOtpMail(studentEmail, 'password reset code');
    assert.ok(mail, 'expected a captured reset email to the WMSU recipient');
    assert.match(mail.from, /<[^>]+@gmail\.com>/, 'OTP must be sent from the Gmail account');
    assert.equal(mail.to, studentEmail);
    const code = extractOtpCode(mail);
    assert.ok(code, 'reset email should contain a 6-digit code');

    const wrongCode = code === '000000' ? '111111' : '000000';
    const wrong = await api('POST', '/api/auth/password/reset', null, {
      email: studentEmail,
      code: wrongCode,
      password: 'StudentResetPass3',
      confirm_password: 'StudentResetPass3',
    });
    assert.equal(wrong.status, 400);

    const reset = await api('POST', '/api/auth/password/reset', null, {
      email: studentEmail,
      code,
      password: 'StudentResetPass3',
      confirm_password: 'StudentResetPass3',
    });
    assert.equal(reset.status, 200, reset.text.slice(0, 200));

    const revoked = await api('GET', '/api/auth/session', studentCookie);
    assert.equal(revoked.status, 401, 'password reset must revoke existing sessions');

    const newCookie = await login(studentEmail, 'StudentResetPass3');
    const session = await api('GET', '/api/auth/session', newCookie);
    assert.equal(session.status, 200);
  });
});
