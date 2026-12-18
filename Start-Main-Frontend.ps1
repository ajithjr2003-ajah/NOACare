#Requires -Version 5.1
param([string]$Root='E:\NOACare',[string]$Node='E:\NOACare_Pilot_Validation\tools\node-v24.24.0-win-x64\node.exe')
$ErrorActionPreference='Stop'
if(!(Test-Path -LiteralPath (Join-Path $Root '.noacare-main-release.json'))){throw 'Main source must be successfully validated first.'}
if((Get-Content -LiteralPath (Join-Path $Root '.noacare-main-release.json') -Raw | ConvertFrom-Json).release -ne 'MAIN-104-U97'){throw 'Wrong main release marker.'}
if(!(Test-Path -LiteralPath $Node -PathType Leaf) -or (& $Node -v) -ne 'v24.24.0'){throw 'Node v24.24.0 required.'}
Set-Location (Join-Path $Root 'frontend')
$env:Path="$(Split-Path -Parent $Node);$env:Path"
$env:VITE_DEV_API_TARGET='http:'+'//127.0.0.1:5001'
$env:VITE_API_URL='/api'
$env:VITE_NOACARE_DEPLOYMENT_SCOPE='india-only'
$env:VITE_NOACARE_PILOT_MODE='true'
# Refuse to start the login UI against a missing security endpoint.
try {
 $api='http:'+'//127.0.0.1:5001/api/auth'
 $csrf=Invoke-RestMethod -Uri "$api/csrf" -TimeoutSec 5
 if(!$csrf.success -or $csrf.authRevision -ne 96 -or $csrf.feedbackRevision -ne 97 -or $csrf.csrfToken -notmatch '^[A-Za-z0-9_-]{43}$'){throw 'Invalid CSRF response'}
 $info=Invoke-RestMethod -Uri "$api/pilot-info" -TimeoutSec 5
 if(!$info.enabled){throw 'Pilot backend is not enabled'}
 Write-Host 'BACKEND SECURITY SERVICE VERIFIED' -ForegroundColor Green
}catch{throw 'Start the main NOACare backend first; verify its startup output and port 5001. Security service unavailable.'}
& $Node .\node_modules\vite\bin\vite.js --host localhost --port 5173 --strictPort
if($LASTEXITCODE -ne 0){throw 'Frontend failed.'}
