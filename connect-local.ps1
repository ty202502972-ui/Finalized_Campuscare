<#
.SYNOPSIS
  Connect this CampusCare folder to its cloud PostgreSQL from PowerShell.

  Maps the Azure-Guide full-stack steps onto this repo:
    Guide Step 1 (Render Postgres) -> paste the EXTERNAL database URL
                                      (Render Postgres, Neon, or Supabase pooler)
    Guide Step 2 (psql backup.sql) -> npm run db:init  (schema lives in code;
                                      psql is not required)
    Guide Step 3 (Express on Render, process.env.PORT + 0.0.0.0)
                                   -> server.cjs already does this; npm start to test
    Guide Step 4 (Vercel frontend) -> VITE_API_URL (VITE_API_BASE_URL also accepted)
    Guide Step 5 (pre-defense warm-up)
                                   -> -HealthUrl pings /api/health/live + /api/health/ready

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\connect-local.ps1

.EXAMPLE
  .\connect-local.ps1 -DatabaseUrl "postgresql://user:pass@dpg-xxxx-a.singapore-postgres.render.com/db?sslmode=require" -InitDatabase

.EXAMPLE
  .\connect-local.ps1 -HealthUrl "https://campuscare.onrender.com"

.EXAMPLE
  .\connect-local.ps1 -StartServer
#>
[CmdletBinding()]
param(
  [string]$DatabaseUrl,
  [switch]$InitDatabase,
  [switch]$StartServer,
  [string]$HealthUrl,
  [switch]$SkipInstall,
  [switch]$NonInteractive
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host ''
Write-Host '== CampusCare - PowerShell connection setup == ' -ForegroundColor Cyan
Write-Host "Folder: $PWD"
if (Test-Path (Join-Path $PSScriptRoot '..\.env')) {
  Write-Host '[WARN] A .env also exists in the PARENT folder. config/loadEnv.cjs loads the parent .env first - move it or expect it to shadow this folder''s .env.' -ForegroundColor Yellow
}

# --- Node / npm -------------------------------------------------------------
$node = Get-Command node -ErrorAction SilentlyContinue
$npm = Get-Command npm -ErrorAction SilentlyContinue
if (-not $node -or -not $npm) {
  Write-Host '[FAIL] Node.js 22+ and npm are required (package.json engines.node >=22).' -ForegroundColor Red
  exit 1
}
Write-Host "[OK] node $(node --version), npm $(npm --version)"

if (-not $SkipInstall -and -not (Test-Path 'node_modules\pg')) {
  Write-Host 'Installing dependencies (npm install --include=dev)...'
  npm install --include=dev
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# --- .env -------------------------------------------------------------------
$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $envPath)) {
  Copy-Item '.env.example' '.env'
  Write-Host '[OK] Created .env from .env.example (gitignored - never commit it).'
  $secret = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
  $content = (Get-Content $envPath -Encoding UTF8) -replace '^OTP_HASH_SECRET=.*$', "OTP_HASH_SECRET=$secret"
  Set-Content -Path $envPath -Value $content -Encoding UTF8
  Write-Host '[OK] Generated OTP_HASH_SECRET in .env.'
}

# --- DATABASE_URL -----------------------------------------------------------
if (-not $DatabaseUrl) {
  $existing = (Get-Content $envPath -Encoding UTF8 | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1)
  if ($existing -and $existing -notmatch '^DATABASE_URL=\s*$') {
    $DatabaseUrl = $existing -replace '^DATABASE_URL=', ''
    Write-Host '[OK] Using DATABASE_URL already set in .env.'
  } elseif (-not $NonInteractive) {
    $DatabaseUrl = Read-Host 'Paste the EXTERNAL database URL (Render Postgres / Neon / Supabase pooler), or press Enter to skip'
  }
}

if ($DatabaseUrl) {
  if ($DatabaseUrl -notmatch 'sslmode=') {
    # NOTE: do not write "$DatabaseUrl?" — PowerShell would parse $? as a
    # variable name and swallow the '?'. Concatenate explicitly instead.
    if ($DatabaseUrl.Contains('?')) { $DatabaseUrl = $DatabaseUrl + '&' } else { $DatabaseUrl = $DatabaseUrl + '?' }
    $DatabaseUrl = $DatabaseUrl + 'sslmode=require'
    Write-Host '[OK] Appended ?sslmode=require (required for external cloud Postgres).'
  }
  $lines = Get-Content $envPath -Encoding UTF8
  $found = $false
  $lines = foreach ($line in $lines) {
    if ($line -match '^DATABASE_URL=') { $found = $true; "DATABASE_URL=$DatabaseUrl" } else { $line }
  }
  if (-not $found) { $lines += "DATABASE_URL=$DatabaseUrl" }
  Set-Content -Path $envPath -Value $lines -Encoding UTF8
  Write-Host '[OK] DATABASE_URL saved to .env (value not printed).'
} else {
  Write-Host '[WARN] No DATABASE_URL set - the DB check below will fail until you set one.' -ForegroundColor Yellow
}

# --- Optional: initialize schema (guide Step 2 equivalent) ------------------
if ($InitDatabase) {
  Write-Host ''
  Write-Host 'Initializing database schema (npm run db:init)...'
  npm run db:init
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# --- Verify DB connection (guide Step 2 psql \dt equivalent) ----------------
Write-Host ''
node scripts/checkDatabase.cjs
$dbOk = ($LASTEXITCODE -eq 0)
if (-not $dbOk) {
  Write-Host '[FAIL] Database check failed. Fix DATABASE_URL above, then re-run. Skipping the rest.' -ForegroundColor Red
  exit 1
}

# --- Optional: wake + verify a deployed API (guide Step 5) ------------------
if ($HealthUrl) {
  $base = $HealthUrl.TrimEnd('/')
  Write-Host ''
  Write-Host "Warming up $base/api/health/live (Render cold start can take ~1 minute)..."
  $live = Invoke-RestMethod -Uri "$base/api/health/live" -TimeoutSec 120
  Write-Host "[OK] /api/health/live -> $($live | ConvertTo-Json -Compress)"
  $ready = Invoke-RestMethod -Uri "$base/api/health/ready" -TimeoutSec 30
  Write-Host "[OK] /api/health/ready -> $($ready | ConvertTo-Json -Compress)"
}

# --- Optional: run locally ----------------------------------------------------
if ($StartServer) {
  Write-Host ''
  Write-Host 'Starting API (Ctrl+C to stop). Test: http://127.0.0.1:5000/api/health/ready'
  npm start
  exit $LASTEXITCODE
}

Write-Host ''
Write-Host 'Next:' -ForegroundColor Cyan
Write-Host '  npm run account:add -- 2024-0001 "Your Full Name" superadmin@wmsu.edu.ph superadmin   # in a NEW session:' -NoNewline
Write-Host ''
Write-Host '    $env:CAMPUSCARE_PROVISION_PASSWORD = "<strong temp password>"' -NoNewline
Write-Host ''
Write-Host '  .\connect-local.ps1 -StartServer   # run the API locally'
Write-Host '  .\connect-local.ps1 -HealthUrl "https://<your-render-service>.onrender.com"   # after Render deploy'
