# NOACare — Seed Synthetic Test Account (Isolated Neon DB ONLY)
# Enforces exact Neon endpoint hostname verification against `noacare-ui-settings-validation`.
# Keeps credentials in memory only; never writes passwords to disk or Git.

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

Write-Host "=== NOACare Synthetic Test Account Creator (Isolated DB Only) ===" -ForegroundColor Cyan
$expectedHost = (Read-Host -Prompt "1. Enter exact Neon endpoint hostname for 'noacare-ui-settings-validation'").Trim().ToLowerInvariant()
if ([string]::IsNullOrWhiteSpace($expectedHost) -or -not $expectedHost.EndsWith('.neon.tech')) {
  throw "SAFETY STOP: Exact *.neon.tech endpoint hostname is required."
}

$valDbUrl = Read-SecretPlain -Prompt "2. Paste NOACARE_VALIDATION_DATABASE_URL for 'noacare-ui-settings-validation' (hidden)"
if ([string]::IsNullOrWhiteSpace($valDbUrl)) {
  throw "SAFETY STOP: NOACARE_VALIDATION_DATABASE_URL is required."
}

$pwChoice = Read-Host -Prompt "3. Enter a custom test password or press Enter to auto-generate one? (c = custom / Enter = generate)"
$customPw = ''
if ($pwChoice -match '^[Cc]$') {
  $customPw = Read-SecretPlain -Prompt "Enter test password (min 10 chars, hidden)"
}

$env:NOACARE_VALIDATION_DATABASE_URL = $valDbUrl
$env:NOACARE_VALIDATION_BRANCH = 'noacare-ui-settings-validation'
$env:NOACARE_VALIDATION_EXPECTED_HOST = $expectedHost
if (-not [string]::IsNullOrWhiteSpace($customPw)) {
  $env:NOACARE_SYNTHETIC_PASSWORD = $customPw
} else {
  Remove-Item Env:NOACARE_SYNTHETIC_PASSWORD -ErrorAction SilentlyContinue
}

$valDbUrl = $null
$customPw = $null

try {
  node backend/scripts/seed-synthetic-isolated-user.cjs
} finally {
  Remove-Item Env:NOACARE_VALIDATION_DATABASE_URL -ErrorAction SilentlyContinue
  Remove-Item Env:NOACARE_VALIDATION_BRANCH -ErrorAction SilentlyContinue
  Remove-Item Env:NOACARE_VALIDATION_EXPECTED_HOST -ErrorAction SilentlyContinue
  Remove-Item Env:NOACARE_SYNTHETIC_PASSWORD -ErrorAction SilentlyContinue
}
