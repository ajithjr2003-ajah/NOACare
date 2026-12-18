$ErrorActionPreference = 'Stop'
$Node = 'E:\NOACare_Tools\node-v24.24.0-win-x64\node.exe'
$Tool = Join-Path $PSScriptRoot 'backend\mongo-main\main-migration-bundle.cjs'
$Dir = Join-Path $env:LOCALAPPDATA 'NOACare\PrivateMigrationBackups'
$Backup = Join-Path $Dir 'SourceRecords_22a9a5efd93e4ca08d648a68f172a439.enc.json'
foreach ($File in @($Node,$Tool,$Backup)) { if (!(Test-Path -LiteralPath $File -PathType Leaf)) { throw 'Required local file is absent.' } }
$Hash = (Get-FileHash -LiteralPath $Backup -Algorithm SHA256).Hash.ToLowerInvariant()
if ($Hash -ne 'f34d44c823d03123b9e20d998c7332c9d047a111a16e1b622c56233b0891067d') { throw 'Original encrypted backup digest mismatch.' }
$OldPass = [Environment]::GetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE','Process')
$Secure = Read-Host 'Existing backup passphrase (hidden)' -AsSecureString
$Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
try {
    [Environment]::SetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE',[Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr),'Process')
    $Bundle = Join-Path $Dir ('HeldMigrationBundle_' + [guid]::NewGuid().ToString('N') + '.enc.json')
    $Output = & $Node $Tool $Backup $Bundle
    if ($LASTEXITCODE -ne 0) { throw 'Migration bundle failed; no database writes.' }
    $Json = $Output -join "`n"
    $Result = $Json | ConvertFrom-Json
    if ($Result.status -ne 'HELD_MIGRATION_BUNDLE_VERIFIED' -or $Result.databaseWrites -ne 0 -or $Result.sourceEncryptedSha256 -ne $Hash -or $Result.bundleEncryptedSha256 -ne (Get-FileHash -LiteralPath $Bundle -Algorithm SHA256).Hash.ToLowerInvariant()) { throw 'Unexpected report.' }
    $Report = Join-Path $Dir ('HeldBundleReport_' + [guid]::NewGuid().ToString('N') + '.json')
    [IO.File]::WriteAllText($Report,$Json,(New-Object System.Text.UTF8Encoding($false)))
    Write-Host $Json
    Write-Host "Private encrypted bundle: $Bundle"
    Write-Host "Private aggregate report: $Report"
    Write-Host 'MIGRATION BUNDLE VERIFIED; NO DATABASE WRITES' -ForegroundColor Green
} finally {
    [Environment]::SetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE',$OldPass,'Process')
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr)
    $Secure.Dispose()
}
