# CampusCare — Software Analysis

Scope: full inspection of this repository (frontend, API, database, auth,
deployment) acting as software analyst, plus the Playwright throwaway-account
test setup added alongside this document. File references are to the current
codebase; behaviour below was verified against the source and by running the
suites (`npm test` → 49 passing; Playwright → see §9).

---

## 1. What the system is

CampusCare is the Western Mindanao State University (WMSU) student grievance
portal: students file/track complaints, administrators work a casework queue,
and a superadmin runs platform/account management.

| Layer      | Technology                                             | Entry point            |
| ---------- | ------------------------------------------------------ | ---------------------- |
| Frontend   | React 19 + Vite 8 + Tailwind 4, code-split lazy views  | `src/main.jsx`, `src/App.jsx` |
| API        | Express 5 (CommonJS, `server.cjs`)                     | `server.cjs`           |
| Database   | PostgreSQL via `pg` Pool                               | `config/db.cjs`, `scripts/initDatabase.cjs` |
| Auth       | bcrypt(12) passwords, opaque server-side sessions      | `routes/authRoutes.cjs`, `middleware/sessionStore.cjs` |
| Mail (OTP) | Gmail API / Brevo / Resend / Gmail SMTP (configurable) | `config/*Email*.cjs`, `config/gmailApi.cjs`, `config/brevo.cjs`, `config/resend.cjs` |
| Deploy     | Split: Vercel frontend + Render API, or single-origin Render serving `dist/` | `vercel.json`, `render.yaml`, `DEPLOY.md` |

Local development runs both processes together: `npm run dev`
(`scripts/dev.cjs`) spawns `server.cjs` **and** Vite; Vite proxies `/api` to
`127.0.0.1:${API_PORT||PORT||5000}` (`vite.config.js`). In production the same
Express app serves the built SPA from `dist/` with an SPA fallback, so the
split deployment is optional — `src/apiClient.js` accepts `VITE_API_URL` /
`VITE_API_BASE_URL` and otherwise stays same-origin.

## 2. Architecture map

```
Browser (React SPA, hash routing in src/App.jsx)
  └─ src/apiClient.js ── credentials:'include' + X-CSRF-Protection: 1 on unsafe methods
        │
        ▼  Vite proxy (dev) / same origin (prod) / VITE_API_URL (split deploy)
Express server.cjs
  ├─ security headers + CORS (credentialed, allow-list) + CSRF header check (all /api)
  ├─ /api/auth        routes/authRoutes.cjs        register/login/session/OTP/COR/accounts
  ├─ /api/complaints  routes/complaintRoutes.cjs   CRUD + responses + status/reviewer/department
  ├─ /api/notices     routes/noticeRoutes.cjs      student_messages inbox + admin send
  ├─ /api/settings    routes/settingsRoutes.cjs    portal intake/SLA settings
  ├─ /api/analytics/* routes/AnalyticsRoutes.cjs   admin overview/trend/records/export
  └─ /api/health[/live|/ready]                     liveness + schema readiness
        │
        ▼
PostgreSQL (config/db.cjs Pool — DATABASE_URL or DB_HOST/PORT/NAME/USER/PASSWORD, DB_SSL)
```

Cross-cutting middleware: `authenticateSession` (cookie → `user_sessions` join,
also the must-change-password gate), `authorizeRoles(...)` (401 if no user,
403 if role not listed), DB-backed rate limiters
(`middleware/requestRateLimit.cjs`), CSRF header check, CORS allow-list.

## 3. Data model (`scripts/initDatabase.cjs`, transactional + idempotent)

| Table | Purpose / notable columns |
|---|---|
| `departments` | id, name (unique), email |
| `users` | id VARCHAR(20) PK (student ID or staff id), email UNIQUE, `password_hash`, `role ∈ student/admin/superadmin`, `is_active`, `must_change_password`, `is_submission_blocked`, `email_verified_at`, `cor_status ∈ pending/approved/rejected`, `cor_document` JSONB, OTP send counters |
| `user_sessions` | `token_hash` (SHA-256 of the cookie value) PK, user_id CASCADE, expires_at (8 h) |
| `email_verification_codes` / `password_reset_codes` | peppered SHA-256 code hashes, expiry, failed_attempts |
| `request_rate_limits` | hashed (action, IP, identity) buckets |
| `complaints` | `public_id` (`CMP-<year>-<8 hex>`), user_id SET NULL, category/title/description/location, `attachment` JSONB (base64 image), urgency 1–4, `assigned_admin_id`, `status`, department text, resolved_at |
| `complaint_activity` | append-only timeline per complaint (submitted/edited/status/response/resolution/withdrawn/assignment…) |
| `student_messages` | notices inbox (recipient = student) |
| `system_settings` | single `portal` JSONB row: `{intakeOpen, slaHours:48, urgentSlaHours:12}` |
| `admin_audit_log` | superadmin actions + `portal_settings_updated` with before/after details |

`db:init` preserves data, maps legacy complaint statuses, backfills activity
rows, and **aborts + rolls back** if the existing `complaints` schema lacks
required columns — it never drops a database.

## 4. Process flows (the logic that matters)

### 4.1 Registration → verification → COR → filing eligibility
1. `POST /api/auth/register`: validates student ID (`^\d{4}-?\d{4,5}$`, hyphens
   normalised), structured name, `@wmsu.edu.ph` email, 8–72-byte password +
   matching confirmation; rejects the reserved `superadmin@wmsu.edu.ph`;
   bcrypt-12 hash; role forced to `student`. Duplicate id/email → 409.
2. Email verification (students only): `POST /verification/send` applies a
   1-per-minute + 5-per-hour permit **in the UPDATE itself**, mints a 6-digit
   code, stores only its hash (10 min), sends via the configured provider
   (provider failure deletes the code and returns 503). `/verification/verify`
   consumes the code atomically (single-use DELETE … RETURNING) and counts
   failed attempts (5 → code destroyed).
3. COR upload: `POST /api/auth/cor` accepts JPEG/PNG/WebP/PDF ≤ 2 MB
   (data-URL + signature check), sets `cor_status='pending'`. An admin
   approves/rejects via `PATCH /api/auth/students/:id/cor`.
4. Filing gate — `POST /api/complaints` re-checks eligibility server-side in
   this exact order: **submission blocked → email unverified → COR not
   approved → intake paused** (`system_settings.portal.intakeOpen`), each a
   distinct 403 message. The UI mirrors it (`Dashboard.jsx`:
   `canFileGrievance = emailVerified && corStatus==='approved'`), but the
   server check is authoritative.

### 4.2 Login / sessions / password change
`POST /api/auth/login` accepts student ID (hyphen-insensitive) **or** email,
runs a dummy bcrypt compare when the user/hash is absent (timing-oracle
reduction, `config/passwordAuth.cjs`), and on success creates an opaque
32-byte session id; only its SHA-256 hash is stored; the browser gets an
HttpOnly cookie (`campuscare.sid`, `__Host-` prefix in production, 8 h TTL).
`authenticateSession` joins sessions→users and **blocks every route except
`/session`, `/logout`, `/password/change` with 403 `PASSWORD_CHANGE_REQUIRED`
when `must_change_password` is set**. Role changes, password resets and
deactivation delete the target's sessions. Login is rate-limited
(10 / 15 min per identifier+IP), registration 20/h, password-reset request
5/15 min + attempts 10/15 min.

### 4.3 Roles & routing (defence in depth)
`middleware/rolePermissions.cjs`: `student`, `admin`, `superadmin`;
`ADMIN_ROLES = [admin, superadmin]`; only superadmin manages admin/superadmin
accounts. The SPA re-implements the same matrix in `App.jsx` (hash routing,
`getDefaultViewForUser`, protected-view redirect, forced `#change-password`),
but every privileged call is re-authorized on the server — the UI guards are
cosmetic. Complaint rows are owner-scoped in SQL for students
(`WHERE user_id = $1`) and global for admins; detail/activity queries include
the same ownership predicate, so cross-student access returns 404, not data.

### 4.4 Complaint lifecycle (state machine)
`Submitted` (student-created; the only state from which the **owner student**
may still `PATCH` (edit) or `DELETE` (withdraw → status `Withdrawn`, row kept),
and only while `assigned_admin_id IS NULL` — otherwise 409) →
assign reviewer (`PATCH /:id/reviewer`, transactional `FOR UPDATE`; first
assignment flips status to `Under Review` and notifies the student via
`student_messages`) → admin transitions via `PATCH /:id/status`:
`Under Review ↔ Need More Information → In Progress → Resolved/Rejected → Closed`,
with a mandatory note (≤3000 chars) for `Resolved`, `Rejected`,
`Need More Information`. Invalid moves → 409 naming the current status.
Every mutation writes a `complaint_activity` row in the same statement/transaction,
and the student sees that timeline ("responses, status changes, resolution
notes") in ticket tracking. Student replies are only accepted while the status
is `Need More Information` (which flips it back to `Under Review`).

### 4.5 Other processes
- **Notices**: admins post to a student by email/ID (both → must agree, else
  400); students read only their own inbox.
- **Settings**: students see only `intakeOpen`; platform admins see/edit all
  three values (SLA 1–720 h); every edit is audit-logged with before/after.
- **Analytics**: admin-only aggregate overview/trend/records/export over
  saved complaints (no complaint-level exposure needed for the superadmin
  overview counts).
- **Superadmin console**: create/promote/demote/activate/deactivate/reset
  admin accounts (reset issues a one-time temp password +
  `must_change_password`, revokes sessions; deactivation refused while the
  admin owns active complaints), student password resets, audit history.
  Bootstrap of the real superadmin is CLI-only (`scripts/provisionAccount.cjs`,
  password via env var, never printed; email pinned to
  `superadmin@wmsu.edu.ph`, `must_change_password=TRUE`).
- **Housekeeping**: hourly deletion of expired sessions/codes/rate-limit rows;
  `/api/health/ready` verifies the required tables exist (503 otherwise).
- **Cold-start tolerance**: `apiClient.js` retries safe GETs with backoff when
  the free-tier host returns its HTML wake-up page, instead of crashing on
  non-JSON responses.

## 5. Security posture (strengths & observations)

Strengths: hashed-only session tokens + OTP codes (with pepper), single-use
codes, DB-backed rate limits that fail closed, bcrypt-12 with timing-safe
dummy compare, CSRF header on all unsafe methods + credentialed-CORS
allow-list, HttpOnly/SameSite cookies, security headers, parameterized SQL
throughout, owner-scoping in SQL, audit log for privileged changes.

Observations for the maintainers (not changed by this analysis):
1. `config/db.cjs` parses `sslmode=require` as `rejectUnauthorized:false` —
   fine for free-tier Postgres, but `verify-full` is preferable where the
   provider’s CA is available.
2. Complaint/COR attachments are base64 JSONB in Postgres (≤2 MB each) — workable
   at campus scale, but object storage would be cheaper as volume grows.
3. The custom SPA hash-router duplicates server authorization logic in
   `App.jsx`; keep the two matrices in sync when adding views.
4. `GET /api/auth/students/pending` is reachable by any authenticated user
   (route-level `authenticateSession` only) — verify the payload is intended
   to be student-visible.
5. Frontend polling refreshes complaints every 15 s while a session exists —
   simple and effective, but long-lived tabs will keep hitting the API.

## 6. How to run / test today

```powershell
npm install
npm run db:init        # create/update schema (transactional)
npm run dev            # API (5000) + Vite (5173) together
npm test               # node --test: 49 unit tests, DB-free by default
$env:CAMPUSCARE_RUN_INTEGRATION=1; npm test   # + real-DB API integration suite
```

Pre-existing local changes (`src/CampusCareLanding.jsx`, `src/index.css`,
`src/system-theme.css`) were present before this analysis and were not touched.

## 7. Testing strategy (existing)

- **Unit** (`tests/*.test.cjs`, `node --test`): role permissions, session
  cookie rules, schema readiness, rate limiter, password-reset hashing,
  Resend config, complaint pagination/progress, COR validation, deploy compat.
  Verified locally: **49 pass, 0 fail**.
- **Integration** (`tests/integration.test.cjs`): boots the real server against
  a real PostgreSQL, inserts throwaway users/complaints directly, exercises the
  main flows, cleans up. Opt-in via `CAMPUSCARE_RUN_INTEGRATION=1`.
- **E2E (new, §8)**: drives the real browser through UI + API for every role.

## 8. Playwright throwaway ("throwable") dummy accounts

**Single source of truth:** `tests/e2e/accounts.cjs` — nine disposable accounts,
each isolating one logic branch:

| Key | ID | Email | Password* | State it isolates |
|---|---|---|---|---|
| `studentVerified` | `2099-90001` | `e2e-student-verified@wmsu.edu.ph` | `E2eStudent!2026` | verified + COR approved → can file (happy path) |
| `studentUnverified` | `2099-90002` | `e2e-student-unverified@wmsu.edu.ph` | `E2eStudent!2026` | email never verified → 403 “Verify your WMSU email…” |
| `studentPendingCor` | `2099-90003` | `e2e-student-pending-cor@wmsu.edu.ph` | `E2eStudent!2026` | verified, COR pending → 403 COR message |
| `studentRejectedCor` | `2099-90004` | `e2e-student-rejected-cor@wmsu.edu.ph` | `E2eStudent!2026` | verified, COR rejected → same 403 + UI copy |
| `studentBlocked` | `2099-90005` | `e2e-student-blocked@wmsu.edu.ph` | `E2eStudent!2026` | verified+approved but `is_submission_blocked` → 403 blocked |
| `studentMustChange` | `2099-90006` | `e2e-student-must-change@wmsu.edu.ph` | `E2eTemp!2026` | `must_change_password` → forced `#change-password` |
| `studentInactive` | `2099-90007` | `e2e-student-inactive@wmsu.edu.ph` | `E2eStudent!2026` | `is_active=false` → login 401 |
| `admin` | `e2e-admin1` | `e2e-admin@wmsu.edu.ph` | `E2eAdmin!2026` | casework queue, reviewers, responses, status |
| `superadmin` | `e2e-super1` | `e2e-superadmin@wmsu.edu.ph` | `E2eSuper!2026` | Superadmin Console (dummy; **not** the reserved `superadmin@wmsu.edu.ph`) |

\*Public throwaway strings, valid under the API rule (8–72 bytes). They protect
nothing and must never be reused outside this seed.

**Seeding** — `scripts/seedE2eAccounts.cjs` (idempotent upsert keyed by id,
bcrypt-12, resets flags + password, deletes that user’s sessions):

```powershell
$env:CAMPUSCARE_E2E_SEED=1; npm run e2e:seed     # create/reset the 9 accounts
$env:CAMPUSCARE_E2E_SEED=1; npm run e2e:clean    # delete ONLY those ids + their complaints/sessions
```

Guards: seeding refuses without `CAMPUSCARE_E2E_SEED=1`, and refuses under
`NODE_ENV=production` unless `CAMPUSCARE_E2E_ALLOW_PRODUCTION=1` is also set.
Verified behaviour: a bare `node scripts/seedE2eAccounts.cjs` exits 1 with the
refusal message; with the flag it seeded **9 accounts (DB user count 5 → 14)**
into the database configured in this workspace’s `.env`, and a direct
`bcrypt.compare` check in the DB confirmed every password/flag combination.

> ⚠️ The `.env` in this workspace points at a **remote Neon PostgreSQL**
> (`neondb`), so those 9 rows are real (disposable, self-identifying) rows in
> that database right now — not only on a local machine. Delete them with
> `npm run e2e:clean` when you no longer need them. Prefer a dedicated local/
> staging Postgres for routine E2E runs.

**Playwright wiring** — `playwright.config.js` + `tests/e2e/`:

- `global-setup.js` re-seeds the accounts once per run (skip with
  `E2E_SKIP_SEED=1`; skipped entirely when `E2E_BASE_URL` targets an existing
  deployment).
- `webServer` boots the API on `E2E_API_PORT` (default 5100) and Vite on
  `E2E_WEB_PORT` (default **5174**, deliberately not the dev server’s 5173 —
  reusing an already-running `npm run dev` Vite served stale transforms and
  blank pages in testing) with `API_PORT` pointed at that API, mirroring
  `npm run dev`. Browser: bundled Chromium by default
  (`npx playwright install chromium` once), or `E2E_BROWSER_CHANNEL=chrome`
  to reuse a locally installed Google Chrome.
- `auth.setup.js` logs `studentVerified`/`admin`/`superadmin` in through the
  real login form and saves `storageState` cookies (`tests/e2e/.auth/`,
  git-ignored) reused by the role projects.
- Specs: `auth.spec.js` (landing, UI login, wrong password, inactive 401,
  unauthenticated redirect, CSRF 403) · `student.spec.js` (dashboard, full UI
  file-a-grievance flow incl. confirmation modal + ticket id, withdraw API,
  student-forbidden admin transition) · `admin.spec.js` (queue UI; assign
  reviewer → `Under Review`; response; resolve-without-note 400 /
  with-note stamps `resolvedAt`; activity timeline events) ·
  `superadmin.spec.js` (console UI, accounts/overview APIs, admin→403) ·
  `eligibility.spec.js` (each filing gate’s exact 403 + unverified UI gate) ·
  `must-change.spec.js` (forced change, mismatch rejection, dashboard landing;
  re-seed restores the account next run).

```powershell
npm run e2e        # seed + boot both servers + run all projects (Chromium)
npm run e2e:ui     # Playwright UI mode
npm run e2e:clean  # remove dummy accounts/complaints when finished
```

Caveats: login is rate-limited (10/15 min per identifier+IP), so rapid
repeat runs can attract 429s on an identifier — wait for the window rather
than working around the limiter. E2E complaints carry `[e2e]` titles and are
deleted by `e2e:clean` (owner-scoped).

## 9. Verification performed for this analysis

- `npm test` → **49 pass, 0 fail** (unit suite, DB-free).
- Seed guard: invocation without `CAMPUSCARE_E2E_SEED=1` → exit 1, database untouched.
- Seed with flag → 9 accounts inserted; DB read-back shows correct
  role/active/must-change/blocked/verified/COR flags and `pwMatch=true` for all 9.
- Playwright: **24 passed, 0 failed** (1.2 min, Chromium via the installed
  Google Chrome channel — the one-time bundled-Chromium download stalled on
  this network, so `E2E_BROWSER_CHANNEL=chrome` was used; a fresh machine
  should run `npx playwright install chromium`). Iteration failures found and
  fixed en route: direct API calls in specs must carry the
  `X-CSRF-Protection: 1` header the UI adds automatically; Dashboard
  title-cases display names (`E2E` → `E2e`); `MaskedHeading` splits landing
  text into spans; admin queue renders two “Grievance Queue” headings.
- Cleanup cycle verified end-to-end: `e2e:clean` deleted 8 E2E complaints,
  10 sessions and the 9 dummy users (DB back to the original 5 users), then
  `e2e:seed` re-injected all 9 accounts (DB read-back: all flags correct,
  `pwMatch=true`), leaving the dummy accounts in place as requested.
- ESLint clean on all new/changed files (`playwright.config.js`,
  `tests/e2e/*`, `scripts/seedE2eAccounts.cjs`, `eslint.config.js`).
