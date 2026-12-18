# Install locked dependencies and verify a local, extracted NOACare source tree.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$npm = Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue
if (-not $npm) {
    $npm = Get-Command npm -CommandType Application -ErrorAction Stop
}
$node = Get-Command node -CommandType Application -ErrorAction Stop
$nodeVersion = & $node.Source --version
if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v24\.') {
    throw 'Install Node.js 24 before running this script.'
}

function Invoke-NpmStep {
    param([string]$Directory, [string[]]$Arguments)
    Push-Location -LiteralPath (Join-Path $PSScriptRoot $Directory)
    try {
        & $npm.Source @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "npm $($Arguments -join ' ') failed in $Directory (exit $LASTEXITCODE)."
        }
    } finally {
        Pop-Location
    }
}

Invoke-NpmStep -Directory 'frontend' -Arguments @('ci')
Invoke-NpmStep -Directory 'backend' -Arguments @('ci')
Invoke-NpmStep -Directory 'frontend' -Arguments @('run', 'lint')
Invoke-NpmStep -Directory 'frontend' -Arguments @('test')
Invoke-NpmStep -Directory 'backend' -Arguments @('test')
Invoke-NpmStep -Directory 'frontend' -Arguments @('run', 'build')

Write-Host 'Dependencies installed and software checks passed. Frontend output is in frontend/dist.'
Write-Host 'For isolated application startup and schema prerequisites, see pilot/INSTALL-AND-ROLLBACK.md.'
