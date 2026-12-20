# NOACare — Secure Local Brevo + Isolated Neon Validation Launcher
# Prompts for secrets with hidden input; keeps credentials in memory only (never printed or committed).
# Enforces exact Neon endpoint hostname verification against the isolated `noacare-ui-settings-validation` branch
# and independently refuses to match any DATABASE_URL host in backend/.env.

$ErrorActionPreference = 'Stop'

function Read-SecretPlain {
  param([Parameter(Mandatory = $true)][string]$Prompt)
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    $secure.Dispose()
  }
}

Write-Host "=== NOACare Secure Brevo + Isolated DB Launcher ===" -ForegroundColor Cyan
Write-Host "Credentials stay in memory for this session only and are never written to disk or Git.`n" -ForegroundColor Gray

$brevoKey = Read-SecretPlain -Prompt "1. Paste BREVO_API_KEY (hidden)"
if ([string]::IsNullOrWhiteSpace($brevoKey) -or $brevoKey.Length -lt 16) {
  throw "SAFETY STOP: Invalid or empty BREVO_API_KEY."
}

$expectedHost = (Read-Host -Prompt "2. Enter exact Neon endpoint hostname for branch 'noacare-ui-settings-validation' (from Neon Console, e.g. ep-xxxx.region.aws.neon.tech)").Trim().ToLowerInvariant()
if ([string]::IsNullOrWhiteSpace($expectedHost) -or -not $expectedHost.EndsWith('.neon.tech')) {
  $brevoKey = $null
  throw "SAFETY STOP: You must enter the exact *.neon.tech endpoint hostname confirmed from the Neon Console."
}

$valDbUrl = Read-SecretPlain -Prompt "3. Paste NOACARE_VALIDATION_DATABASE_URL for branch 'noacare-ui-settings-validation' (hidden)"
if ([string]::IsNullOrWhiteSpace($valDbUrl)) {
  $brevoKey = $null
  throw "SAFETY STOP: NOACARE_VALIDATION_DATABASE_URL is required."
}

# Set isolated validation variables first (do NOT overwrite DATABASE_URL until validator passes!)
$env:NOACARE_VALIDATION_DATABASE_URL = $valDbUrl
$env:NOACARE_VALIDATION_BRANCH = 'noacare-ui-settings-validation'
$env:NOACARE_VALIDATION_EXPECTED_HOST = $expectedHost

Write-Host "`n[1/2] Verifying exact Neon endpoint host and migrations 002 & 003..." -ForegroundColor Yellow
node backend/scripts/validate-isolated-neon-003.cjs
if ($LASTEXITCODE -ne 0) {
  Remove-Item Env:NOACARE_VALIDATION_DATABASE_URL -ErrorAction SilentlyContinue
  Remove-Item Env:NOACARE_VALIDATION_BRANCH -ErrorAction SilentlyContinue
  Remove-Item Env:NOACARE_VALIDATION_EXPECTED_HOST -ErrorAction SilentlyContinue
  $brevoKey = $null
  $valDbUrl = $null
  throw "SAFETY STOP: Isolated DB validation failed (exit $LASTEXITCODE). Backend was NOT started."
}

# Only after strict endpoint verification succeeds, configure process env for the local backend
$env:NOACARE_EMAIL_PROVIDER = 'brevo'
$env:BREVO_API_KEY = $brevoKey
$env:BREVO_SENDER_EMAIL = 'noacareissue@gmail.com'
$env:BREVO_SENDER_NAME = 'NOACare Support'
$env:NOACARE_FEEDBACK_EMAIL = 'noacareissue@gmail.com'
$env:DATABASE_URL = $valDbUrl
$env:FRONTEND_URL = 'http://localhost:5173'

# Ensure JWT_SECRET is present in process env (read safely from backend/.env if not already set, never printed)
if ([string]::IsNullOrWhiteSpace($env:JWT_SECRET) -and (Test-Path "backend\.env")) {
  foreach ($line in (Get-Content "backend\.env")) {
    $trimmed = $line.Trim()
    if ($trimmed.StartsWith("JWT_SECRET=")) {
      $env:JWT_SECRET = $trimmed.Substring("JWT_SECRET=".Length).Trim().Trim('"').Trim("'")
      break
    }
  }
}

$brevoKey = $null
$valDbUrl = $null

Write-Host "`nEnvironment presence check (values never printed):" -ForegroundColor Cyan
foreach ($varName in @(
  'NOACARE_EMAIL_PROVIDER',
  'BREVO_API_KEY',
  'BREVO_SENDER_EMAIL',
  'BREVO_SENDER_NAME',
  'NOACARE_FEEDBACK_EMAIL',
  'JWT_SECRET',
  'DATABASE_URL',
  'FRONTEND_URL'
)) {
  $present = -not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($varName))
  Write-Host ("  - {0}: {1}" -f $varName, ($(if ($present) { 'PRESENT' } else { 'MISSING' })))
}
if ([string]::IsNullOrWhiteSpace($env:JWT_SECRET)) {
  throw "SAFETY STOP: JWT_SECRET is missing. Set JWT_SECRET in backend/.env before starting."
}

Write-Host "`n[2/3] Checking port 5000 for stale backend processes..." -ForegroundColor Yellow
$existingListeners = Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue
if ($existingListeners) {
  $pids = $existingListeners | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($procId in $pids) {
    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
    Write-Host "  Found process listening on port 5000: PID $procId ($($proc.ProcessName), started $($proc.StartTime))" -ForegroundColor Red
  }
  $answer = Read-Host -Prompt "Stop stale process(es) on port 5000 before starting the updated backend? (y/N)"
  if ($answer -match '^[Yy]$') {
    foreach ($procId in $pids) {
      Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 1
    Write-Host "  Stopped stale process(es) on port 5000." -ForegroundColor Green
  } else {
    throw "SAFETY STOP: Port 5000 is already in use by an outdated backend process. Stop it and re-run this script."
  }
}

Write-Host "`n[3/3] Starting local backend on http://localhost:5000 (isolated DB verified)..." -ForegroundColor Green
Write-Host "Local frontend uses VITE_API_URL=http://localhost:5000/api (no production fallback)." -ForegroundColor Gray
Write-Host "Press Ctrl+C to stop the backend and clear this session's in-memory credentials.`n" -ForegroundColor Gray

node backend/server.js
