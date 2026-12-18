# Windows PowerShell 5.1 compatible. No production writes or service startup.
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Node = 'E:\NOACare_Tools\node-v24.24.0-win-x64\node.exe'
if (!(Test-Path -LiteralPath $Node -PathType Leaf)) { throw 'Validated Node 24 executable not found.' }
$Tool = Join-Path $Root 'backend\mongo-main\main-migration-inventory.cjs'
if (!(Test-Path -LiteralPath $Tool -PathType Leaf)) { throw 'Main migration inventory not installed.' }
function Read-PrivateValue([string]$Prompt) {
    $Secure = Read-Host $Prompt -AsSecureString
    $Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr); $Secure.Dispose() }
}
$OldRole = [Environment]::GetEnvironmentVariable('NOACARE_ROLE_URI','Process')
$OldSource = [Environment]::GetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI','Process')
try {
    $Role = Read-PrivateValue 'Main NOACareRuntimeApp Atlas URI (hidden)'
    if ([string]::IsNullOrWhiteSpace($Role)) { throw 'Main runtime URI required.' }
    $Source = Read-PrivateValue 'Current production PostgreSQL URI (hidden; Enter to skip source inventory)'
    [Environment]::SetEnvironmentVariable('NOACARE_ROLE_URI',$Role,'Process')
    [Environment]::SetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI',$Source,'Process')
    $ReportDirectory = 'E:\NOACare_Updates'
    $null = New-Item -Path $ReportDirectory -ItemType Directory -Force
    $Report = Join-Path $ReportDirectory ('MainMigrationInventory_' + [guid]::NewGuid().ToString('N') + '.json')
    $Output = & $Node $Tool
    if ($LASTEXITCODE -ne 0) { throw 'Read-only inventory failed; no changes applied.' }
    $Json = $Output -join [Environment]::NewLine
    $null = $Json | ConvertFrom-Json
    [IO.File]::WriteAllText($Report,$Json,(New-Object System.Text.UTF8Encoding($false)))
    Write-Host $Json
    Write-Host "MAIN INVENTORY SAVED: $Report" -ForegroundColor Green
}
finally {
    [Environment]::SetEnvironmentVariable('NOACARE_ROLE_URI',$OldRole,'Process')
    [Environment]::SetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI',$OldSource,'Process')
    Remove-Variable Role,Source -ErrorAction SilentlyContinue
}
