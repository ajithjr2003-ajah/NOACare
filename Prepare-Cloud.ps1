param([switch]$Publish)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$Node='E:\NOACare_Tools\node-v24.24.0-win-x64\node.exe'
if (!(Test-Path -LiteralPath $Node)) { throw 'Node 24 not found.' }
if ($Publish) {
    if (!(Get-Command git -ErrorAction SilentlyContinue) -or !(Get-Command gh -ErrorAction SilentlyContinue)) { throw 'Install Git and GitHub CLI before publishing (see README). Run without -Publish to validate locally.' }
    & gh auth status
    if ($LASTEXITCODE -ne 0) { throw 'Run gh auth login first.' }
}
& $Node '.\cloud\frontend-source-check.cjs'
if ($LASTEXITCODE -ne 0) { throw 'Frontend source preflight failed. No publication performed.' }
& $Node --test '.\cloud\cloud-gateway.test.cjs' '.\cloud\startup-bootstrap.test.cjs' '.\cloud\smoke.test.cjs'
if ($LASTEXITCODE -ne 0) { throw 'Gateway regression failed.' }
& docker info --format '{{.OSType}}'
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop first.' }
$Tag='noacare-india-preview:local-'+[guid]::NewGuid().ToString('N').Substring(0,12)
& docker build --tag $Tag .
if ($LASTEXITCODE -ne 0) { throw 'Container build failed. No publication performed.' }
function New-Secret {
    $Bytes=New-Object byte[] 24
    $Rng=[System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
    return ([BitConverter]::ToString($Bytes)).Replace('-','').ToLowerInvariant()
}
$Name='nc-cloud-'+[guid]::NewGuid().ToString('N')
$env:NOACARE_CLOUD_PREVIEW='SYNTHETIC_ONLY'
$env:PREVIEW_PUBLIC_ORIGIN='https://noacare-india-preview.onrender.com'
$env:PREVIEW_ACCESS_CODE=New-Secret
$env:PREVIEW_DOCTOR_PASSWORD=New-Secret
$env:PREVIEW_ADMIN_PASSWORD=New-Secret
$Created=$false
$Passed=$false
try {
    & docker run -d --name $Name -p '127.0.0.1::10000' --env NOACARE_CLOUD_PREVIEW --env PREVIEW_PUBLIC_ORIGIN --env PREVIEW_ACCESS_CODE --env PREVIEW_DOCTOR_PASSWORD --env PREVIEW_ADMIN_PASSWORD $Tag
    if ($LASTEXITCODE -ne 0) { throw 'Container startup failed.' }
    $Created=$true
    $Mapping=(& docker port $Name '10000/tcp') -join ''
    if ($LASTEXITCODE -ne 0 -or $Mapping -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'Unexpected smoke-test port mapping.' }
    $SmokePort=$Matches[1]
    & $Node '.\cloud\smoke.cjs' $SmokePort
    if ($LASTEXITCODE -ne 0) { throw 'Cloud smoke test failed. No publication performed.' }
    $Passed=$true
} finally {
    if ($Created) {
        if ($Passed) {
            & docker rm -f $Name | Out-Null
        } else {
            Write-Host "FAILED CONTAINER RETAINED: $Name" -ForegroundColor Yellow
            # Do not inspect full configuration, which would expose environment secrets.
            & docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' $Name
            & docker logs --tail 80 $Name
            # Stop any surviving loopback-only preview, retain its logs for diagnosis.
            & docker stop $Name | Out-Null
            Write-Host "After diagnosing, remove with: docker rm -f $Name"
        }
    }
    foreach ($Key in @('NOACARE_CLOUD_PREVIEW','PREVIEW_PUBLIC_ORIGIN','PREVIEW_ACCESS_CODE','PREVIEW_DOCTOR_PASSWORD','PREVIEW_ADMIN_PASSWORD')) { Remove-Item "Env:$Key" -ErrorAction SilentlyContinue }
}
Write-Host 'LOCAL CONTAINER VALIDATION PASSED' -ForegroundColor Green
if ($Publish) {
    if (Test-Path '.git') { throw 'Use a freshly extracted package for publication.' }
    $UserRaw=& gh api user
    if ($LASTEXITCODE -ne 0) { throw 'Cannot verify authenticated GitHub user.' }
    $User=$UserRaw | ConvertFrom-Json
    if (!$User.login -or !$User.id) { throw 'Invalid GitHub identity.' }
    & git init -b main
    if ($LASTEXITCODE -ne 0) { throw 'Git initialization failed.' }
    & git config user.name $User.login
    & git config user.email "$($User.id)+$($User.login)@users.noreply.github.com"
    & gh auth setup-git
    if ($LASTEXITCODE -ne 0) { throw 'Git authentication setup failed.' }
    & git add --all
    if ($LASTEXITCODE -ne 0) { throw 'Git staging failed.' }
    & git commit -m 'India synthetic cloud preview candidate'
    if ($LASTEXITCODE -ne 0) { throw 'Git commit failed.' }
    $Repo='noacare-india-preview-'+(Get-Date -Format 'yyyyMMdd-HHmmss')
    & gh repo create "$($User.login)/$Repo" --private --source . --remote origin --push
    if ($LASTEXITCODE -ne 0) { throw 'Private repository publication failed.' }
    Write-Host "PRIVATE REPOSITORY: https://github.com/$($User.login)/$Repo" -ForegroundColor Green
    Write-Host 'Connect this repository to a NEW Render Docker Web Service. Do not overwrite the reference service.'
}
Write-Host 'Clinical release NOT_AUTHORIZED. Original website and main Atlas unchanged.'
