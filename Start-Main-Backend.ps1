#Requires -Version 5.1
param([string]$Root='E:\NOACare',[string]$Node='E:\NOACare_Pilot_Validation\tools\node-v24.24.0-win-x64\node.exe')
$ErrorActionPreference='Stop'
if(!(Test-Path -LiteralPath (Join-Path $Root '.noacare-main-release.json'))){throw 'Main source must be successfully validated first.'}
if((Get-Content -LiteralPath (Join-Path $Root '.noacare-main-release.json') -Raw | ConvertFrom-Json).release -ne 'MAIN-104-U97'){throw 'Wrong main release marker.'}
if(!(Test-Path -LiteralPath $Node -PathType Leaf) -or (& $Node -v) -ne 'v24.24.0'){throw 'Node v24.24.0 required.'}
Set-Location (Join-Path $Root 'backend')
$env:Path="$(Split-Path -Parent $Node);$env:Path"
if($env:DATABASE_URL -or $env:NODE_ENV -eq 'production' -or $env:NOACARE_ISOLATED_TEST_MODE -eq 'true' -or (Test-Path '.env')){throw 'Unsafe inherited environment or unexpected .env.'}
if((Get-NetTCPConnection -State Listen -LocalPort 5001 -ErrorAction SilentlyContinue)){throw 'Port 5001 is occupied. Stop the old backend first.'}
$candidate=(Join-Path (Get-Location).Path '.env.test')
if(!(Test-Path -LiteralPath $candidate -PathType Leaf)){throw 'Verified local test environment missing. Do not use production configuration.'}
& $Node (Join-Path $Root '.noacare-release\Check-Local-Config.cjs') (Join-Path $Root 'backend') $candidate 'E:\NOACare_Pilot_Validation\U94\pilot-config.json'
if($LASTEXITCODE -ne 0){throw 'Pilot configuration validation failed.'}
$env:NOACARE_DEPLOYMENT_SCOPE='india-only'
$env:NODE_ENV='test'
if ($env:NOACARE_ISOLATED_TEST_MODE -eq 'true') { throw 'Unexpected isolated environment.' }
$env:NOACARE_PILOT_MODE='true'
$env:NOACARE_PILOT_CONFIG='E:\NOACare_Pilot_Validation\U94\pilot-config.json'
# Reuse the existing U94 identity namespace and administrative audit. Do not regenerate on update.
if(!(Test-Path -LiteralPath $env:NOACARE_PILOT_CONFIG -PathType Leaf)){throw 'Existing pilot configuration missing. Restore it from the validated pilot workspace; do not recreate it automatically.'}
# Only a sending API key is required; never paste it into chat or the source.
if (!$env:NOACARE_FEEDBACK_API_KEY) {
 $Secret=Read-Host 'Resend sending API key (blank disables feedback email)' -AsSecureString
 if($Secret.Length -gt 0){
  $Ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
  try{$env:NOACARE_FEEDBACK_API_KEY=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr)}
 }
}
try { & $Node .\start-test.js; if($LASTEXITCODE -ne 0){throw 'Backend failed.'} }
finally { Remove-Item Env:NOACARE_FEEDBACK_API_KEY -ErrorAction SilentlyContinue }
