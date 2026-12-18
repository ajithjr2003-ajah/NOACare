param([string]$Inventory = 'E:\NOACare_Updates\MainMigrationInventory_9caf303ebab64d7fa7c7b6c2494b117c.json')
$ErrorActionPreference = 'Stop'
$Node = 'E:\NOACare_Tools\node-v24.24.0-win-x64\node.exe'
$Tool = Join-Path $PSScriptRoot 'backend\mongo-main\main-source-preservation.cjs'
foreach ($File in @($Node,$Tool,$Inventory)) { if (!(Test-Path -LiteralPath $File -PathType Leaf)) { throw "Required file absent: $File" } }
function Read-Private([string]$Prompt) {
    $Secure = Read-Host $Prompt -AsSecureString
    $Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr); $Secure.Dispose() }
}
$OldSource = [Environment]::GetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI','Process')
$OldPass = [Environment]::GetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE','Process')
try {
    $Source = Read-Private 'Same production PostgreSQL URI used for the successful inventory (hidden)'
    if ([string]::IsNullOrWhiteSpace($Source)) { throw 'Production PostgreSQL URI required.' }
    $Pass = Read-Private 'NEW strong backup passphrase, minimum 16 characters (hidden; retain securely)'
    $Confirm = Read-Private 'Repeat the backup passphrase (hidden)'
    if ($Pass.Length -lt 16 -or $Pass.Length -gt 256 -or $Pass -cne $Confirm) { throw 'Backup passphrase length or confirmation failed.' }
    Remove-Variable Confirm
    $Dir = Join-Path $env:LOCALAPPDATA 'NOACare\PrivateMigrationBackups'
    $null = New-Item -ItemType Directory -Path $Dir -Force
    $Id = [guid]::NewGuid().ToString('N')
    $Backup = Join-Path $Dir ('SourceRecords_' + $Id + '.enc.json')
    $Report = Join-Path $Dir ('MappingReport_' + $Id + '.json')
    [Environment]::SetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI',$Source,'Process')
    [Environment]::SetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE',$Pass,'Process')
    $Output = & $Node $Tool capture $Inventory $Backup
    if ($LASTEXITCODE -ne 0) { throw 'Source preservation failed; no database writes performed.' }
    $Json = $Output -join [Environment]::NewLine
    $Result = $Json | ConvertFrom-Json
    if ($Result.status -ne 'ENCRYPTED_SOURCE_RECORD_SNAPSHOT_VERIFIED' -or $Result.databaseWrites -ne 0) { throw 'Unexpected snapshot result.' }
    [Environment]::SetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI',$null,'Process')
    $VerifyOutput = & $Node $Tool verify $Backup
    if ($LASTEXITCODE -ne 0) { throw 'Independent encrypted backup verification failed.' }
    $Verified = ($VerifyOutput -join "`n") | ConvertFrom-Json
    if ($Verified.status -ne 'AUTHENTICATED_DECRYPTION_PASSED' -or $Verified.encryptedSha256 -ne $Result.encryptedSha256 -or $Verified.totalRows -ne $Result.totalRows) { throw 'Backup verification mismatch.' }
    [IO.File]::WriteAllText($Report,$Json,(New-Object System.Text.UTF8Encoding($false)))
    Write-Host $Json
    Write-Host 'ENCRYPTED BACKUP REOPEN: PASS' -ForegroundColor Green
    Write-Host "Private encrypted backup: $Backup"
    Write-Host "Private mapping report: $Report"
    Write-Host 'NO DATABASE WRITES; NO CLINICAL RELEASE OR CUTOVER AUTHORIZATION.'
    Write-Host 'Retain the passphrase and backup separately; do not upload either to chat or GitHub.'
}
finally {
    [Environment]::SetEnvironmentVariable('NOACARE_MIGRATION_SOURCE_URI',$OldSource,'Process')
    [Environment]::SetEnvironmentVariable('NOACARE_BACKUP_PASSPHRASE',$OldPass,'Process')
    Remove-Variable Source,Pass,Confirm -ErrorAction SilentlyContinue
}
