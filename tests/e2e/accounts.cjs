'use strict';

/**
 * SINGLE SOURCE OF TRUTH for throwaway ("throwable") Playwright accounts.
 *
 * These are disposable test identities seeded directly into PostgreSQL by
 * scripts/seedE2eAccounts.cjs. They are NOT created through the public
 * registration API and they must never exist on a production database
 * without an explicit opt-in (see the guard in the seed script).
 *
 * Every account is named/numbered so it can be found and deleted as a set:
 *   - staff ids start with `e2e-`
 *   - student ids are in the reserved `2099-90xx` range
 *   - emails are `e2e-*@wmsu.edu.ph`
 * Clean-up deletes ONLY the explicit id list below (plus the complaints
 * and sessions those users own). Re-running the seed is idempotent: it
 * resets the bcrypt password hash, role and verification flags, and drops
 * the user's sessions, so a password changed by a test (must-change flow)
 * is restored on the next run.
 *
 * Passwords are intentionally public throwaway strings (8-72 bytes, as the
 * API requires). They protect nothing; do not reuse them anywhere real.
 */

const ACCOUNTS = Object.freeze([
  {
    key: 'studentVerified',
    description: 'Verified student, COR approved -> allowed to file complaints (happy path).',
    id: '2099-90001',
    fullName: 'E2E Verified Student',
    email: 'e2e-student-verified@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: true,
    submissionBlocked: false,
  },
  {
    key: 'studentUnverified',
    description: 'Student who never verified the WMSU email -> POST /api/complaints 403 "Verify your WMSU email...".',
    id: '2099-90002',
    fullName: 'E2E Unverified Student',
    email: 'e2e-student-unverified@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    emailVerified: false,
    corStatus: 'pending',
    corSubmitted: false,
    submissionBlocked: false,
  },
  {
    key: 'studentPendingCor',
    description: 'Verified student whose COR is still pending -> 403 "COR must be approved...".',
    id: '2099-90003',
    fullName: 'E2E Pending Cor Student',
    email: 'e2e-student-pending-cor@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'pending',
    corSubmitted: true,
    submissionBlocked: false,
  },
  {
    key: 'studentRejectedCor',
    description: 'Verified student whose COR was rejected -> UI shows "upload a corrected copy", filing blocked.',
    id: '2099-90004',
    fullName: 'E2E Rejected Cor Student',
    email: 'e2e-student-rejected-cor@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'rejected',
    corSubmitted: true,
    submissionBlocked: false,
  },
  {
    key: 'studentBlocked',
    description: 'Verified + COR-approved student with submissions blocked by an admin -> 403 blocked message.',
    id: '2099-90005',
    fullName: 'E2E Blocked Student',
    email: 'e2e-student-blocked@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: true,
    submissionBlocked: true,
  },
  {
    key: 'studentMustChange',
    description: 'Student with must_change_password=TRUE -> login forces #change-password before any other API call.',
    id: '2099-90006',
    fullName: 'E2E Must Change Student',
    email: 'e2e-student-must-change@wmsu.edu.ph',
    password: 'E2eTemp!2026',
    changedPassword: 'E2eChanged!2026',
    role: 'student',
    isActive: true,
    mustChangePassword: true,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: true,
    submissionBlocked: false,
  },
  {
    key: 'studentInactive',
    description: 'Deactivated student (is_active=FALSE) -> login must fail with 401 "Invalid email or password.".',
    id: '2099-90007',
    fullName: 'E2E Inactive Student',
    email: 'e2e-student-inactive@wmsu.edu.ph',
    password: 'E2eStudent!2026',
    role: 'student',
    isActive: false,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: true,
    submissionBlocked: false,
  },
  {
    key: 'admin',
    description: 'Administrator -> grievance queue, reviewers list, complaint responses/status/reviewer.',
    id: 'e2e-admin1',
    fullName: 'E2E Admin',
    email: 'e2e-admin@wmsu.edu.ph',
    password: 'E2eAdmin!2026',
    role: 'admin',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: false,
    submissionBlocked: false,
  },
  {
    key: 'superadmin',
    description: 'Dummy superadmin -> Superadmin Console (accounts/audit/overview). Seeded by direct INSERT only; deliberately NOT superadmin@wmsu.edu.ph, which provisionAccount.cjs reserves for the real bootstrap account.',
    id: 'e2e-super1',
    fullName: 'E2E Superadmin',
    email: 'e2e-superadmin@wmsu.edu.ph',
    password: 'E2eSuper!2026',
    role: 'superadmin',
    isActive: true,
    mustChangePassword: false,
    emailVerified: true,
    corStatus: 'approved',
    corSubmitted: false,
    submissionBlocked: false,
  },
]);

const ACCOUNT_IDS = Object.freeze(ACCOUNTS.map((account) => account.id));
const byKey = Object.freeze(Object.fromEntries(ACCOUNTS.map((account) => [account.key, account])));

module.exports = { ACCOUNTS, ACCOUNT_IDS, byKey };
