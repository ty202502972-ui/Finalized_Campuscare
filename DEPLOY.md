# Deploying CampusCare for free (Vercel + Render + Neon)

## Recommended topology

```
Browser
  └─ Vercel (static Vite build) ──HTTPS──▶ Render free web service (Express API)
        ▲  VITE_API_URL baked at        │  server.cjs, /api/*
        │  build time                   └─HTTPS──▶ Neon free Postgres (pooled)
        └─ all /api calls go direct           ▲
                                             └─HTTPS──▶ Brevo email API (OTP codes)
```

Why this split:

- **Vercel** is used only for what it's best at: serving the static frontend
  globally with zero spin-down. No database, no secrets, no serverless code.
- **Render free** runs the existing long-lived Express server unchanged —
  it was built for that (DB-backed sessions/rate-limits, uploads in
  Postgres, nothing on local disk). Its weaknesses (15-min idle spin-down,
  SMTP blocked) are worked around below.
- **Neon free Postgres** replaces Render's own free Postgres, which
  expires after 30 days.
- **Brevo free** sends OTP codes over HTTPS (Render free blocks SMTP
  ports 25/465/587). Brevo needs only a verified *sender identity* (e.g.
  your own Gmail, verified from its inbox) — no custom domain. Resend
  also works if you ever verify a domain there (`OTP_EMAIL_PROVIDER=resend`).

Fallback: Render alone also works — skip Vercel, open the
`*.onrender.com` URL directly, and set `SESSION_COOKIE_SAMESITE=lax` +
unset `VITE_API_URL` + no `ALLOWED_ORIGINS`.

## Connect from PowerShell in this folder (quick start)

Run from this repo root in PowerShell — `connect-local.ps1` creates `.env`
from `.env.example`, generates `OTP_HASH_SECRET`, saves a `DATABASE_URL`
you paste (appending `?sslmode=require` if needed), and verifies the
connection. No `psql` install is needed: `scripts/checkDatabase.cjs` is
the `\dt` equivalent, and `npm run db:init` replaces the guide's
`backup.sql` import (the schema lives in code).

```powershell
powershell -ExecutionPolicy Bypass -File .\connect-local.ps1
# or, one shot with the EXTERNAL url from Render Postgres / Neon / Supabase:
.\connect-local.ps1 -DatabaseUrl "postgresql://user:pass@<external-host>/dbname?sslmode=require" -InitDatabase
.\connect-local.ps1 -StartServer                                        # local API on :5000
.\connect-local.ps1 -HealthUrl "https://<your-service>.onrender.com"    # pre-defense warm-up + check
```

Azure-Guide mapping: Step 1 (Render Postgres) → paste its **External**
URL here or in Render's `DATABASE_URL`; Step 2 (`psql backup.sql`) →
`-InitDatabase`; Step 3 (Express, `process.env.PORT` on `0.0.0.0`) →
already in `server.cjs`; Step 4 (Vercel `VITE_API_BASE_URL=.../api`) →
accepted as an alias of `VITE_API_URL` (see Step 5); Step 5 (warm
`/api/health` 2 min early) → `-HealthUrl`. Prefer Neon/Supabase over
Render's own free Postgres for anything past 30 days (Render free
Postgres is deleted after 30 days) — see Step 1.

## Step 1 — Neon database (free)

1. Create a project at <https://neon.tech> (free plan).
2. **Pooled** connection string (Connect panel → *Connection pooling* on):
   `postgresql://…@ep-…-pooler.…neon.tech/dbname?sslmode=require`
   → this is Render's `DATABASE_URL`.
3. **Direct** connection string (pooling off) → this is what you use
   locally for migrations. Keep both handy.

## Step 2 — Initialize the database + first superadmin (locally)

Render free has no shell/one-off jobs, so run these on your machine
against the *direct* Neon URL:

```powershell
Copy-Item .env.example .env   # then edit .env
# .env: DATABASE_URL=<direct Neon URL>  and a generated OTP_HASH_SECRET:
#   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

npm install --include=dev
npm run db:init

$env:CAMPUSCARE_PROVISION_PASSWORD = "<strong temp password>"
npm run account:add -- 2024-0001 "Your Full Name" superadmin@wmsu.edu.ph superadmin
```

Provision department admins the same way (`admin` role). Students self-register.

## Step 3 — Brevo email (free, no domain)

1. Create a free account at <https://www.brevo.com>.
2. *Senders & IPs* → add/verify `BREVO_FROM` (an email you own — Brevo
   sends a verification code to that inbox).
3. *SMTP & API* → create an **API key** → `BREVO_API_KEY`.
4. Free API sending: 300 emails/day. OTP traffic for a school demo fits easily.

(Resend alternative: verify a domain in Resend, set
`OTP_EMAIL_PROVIDER=resend`, put its key/domain-sender in `RESEND_*`.
Free Resend is 100/day, and its test sender can only mail yourself.)

## Step 4 — Render API (free web service)

Push this repo to GitHub first (root folder only — don't commit `.env`,
the nested `campus_care2/` copy, or stray files). Then either import the
Blueprint (Render reads `render.yaml`) or create a Web Service manually:

| Setting | Value |
|---|---|
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health/live` |
| Plan | Free |

`--include=dev` is essential: with `NODE_ENV=production`, plain
`npm install` drops Vite and the build fails.

Environment variables on Render:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `OTP_EMAIL_PROVIDER` | `brevo` (or `resend`) |
| `DATABASE_URL` | Neon **pooled** URL from Step 1 |
| `OTP_HASH_SECRET` | Same secret generated in Step 2 |
| `BREVO_API_KEY` / `BREVO_FROM` | From Step 3 |
| `SESSION_COOKIE_SAMESITE` | `none` (cross-site Vercel→Render cookies) |
| `TRUST_PROXY_HOPS` | `1` |
| `ALLOWED_ORIGINS` | Set in Step 6, after the Vercel deploy |

Verify: wait ~1 minute for first wake-up, then
`https://<your-service>.onrender.com/api/health/live` → `{"status":"ok"}`,
and `/api/health/ready` → `{"status":"ok","database":"connected"}`.

## Step 5 — Vercel frontend (free)

1. Import the same GitHub repo as a new Vercel project
   (committed `vercel.json` already sets framework/build/output).
2. Before deploying, add environment variable (Production):
   `VITE_API_URL` = `https://<your-service>.onrender.com` (no trailing slash).
   This is a **build-time** variable baked into the bundle — change it
   later requires a redeploy.
3. Deploy. Note your production domain, e.g. `campuscare.vercel.app`.

## Step 6 — Connect them

On Render set `ALLOWED_ORIGINS=https://<your-vercel-domain>` (exact
origin, add a custom domain here too if you attach one later), then
redeploy the Render service (Manual Deploy → Deploy latest commit, or
push an empty commit). The API now allows credentialed cross-origin
calls from your Vercel frontend, and the session cookie rides along
with `SameSite=None; Secure`.

## Step 7 — Smoke test

1. Open the Vercel URL. First load may be slow (Render waking) — the
   frontend automatically retries read requests while the server wakes.
2. Register a test student with an `@wmsu.edu.ph` address → OTP arrives
   via Brevo (check Brevo's transaction logs if not).
3. Verify email, upload a COR, sign in as superadmin → approve the COR.
4. Submit a grievance with an image attachment; check the admin queue,
   messages, and Web Analytics export.
5. `curl https://<render-url>/api/health/ready` → database connected.

## Free-tier limits & demo-day tips

- **Render free** spins down after ~15 min idle; wake takes ~1 min.
  Warm it up 2 minutes before a demo: `curl https://<render-url>/api/health/live`.
  Keeping a dashboard open also keeps it awake (it polls every ~15 s),
  but that burns the 750 free instance-hours/month — fine around demo week.
- **Neon free** scales to zero when idle; the first query after idle
  takes a few extra seconds. Normal.
- **Brevo free**: 300 emails/day — OTPs only, fine.
- **Vercel Hobby**: static hosting is effectively unlimited for this;
  Preview deployments get random URLs that are *not* in `ALLOWED_ORIGINS`,
  so previews can't call the API until you add their exact origin.
  Demo from the Production deployment.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Render build: `vite: command not found` | Use `npm install --include=dev` (NODE_ENV=production drops devDeps). |
| Browser CORS error / login loop | `ALLOWED_ORIGINS` missing/mismatched, `SESSION_COOKIE_SAMESITE` not `none`, or `VITE_API_URL` wrong (redeploy Vercel after fixing). |
| OTP never arrives | Brevo sender not verified; check Render logs (`OTP delivery via … failed`) and Brevo transaction logs. |
| `/api/health/ready` 503 | Wrong `DATABASE_URL`, or schema missing → rerun `npm run db:init` locally with the **direct** Neon URL. |
| Everyone gets registration 429 | `TRUST_PROXY_HOPS` unset — must be `1` on Render so rate limits key on real client IPs. |
| Site works but very slow first hit | Normal free-tier cold start (Render wake ~1 min, Neon wake seconds). Warm with `/api/health/live`. |

## What deliberately lives where

| Platform | Secrets/config |
|---|---|
| Render | `DATABASE_URL`, `OTP_HASH_SECRET`, `BREVO_*`/`RESEND_*`, `ALLOWED_ORIGINS`, `SESSION_COOKIE_SAMESITE=none` |
| Vercel | Only `VITE_API_URL` (public, baked into JS — never put DB/email secrets here) |
| Local `.env` | Direct Neon URL for `db:init` / `account:add` only |
