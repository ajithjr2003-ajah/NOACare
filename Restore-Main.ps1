#Requires -Version 5.1
param([Parameter(Mandatory=$true)][string]$BackupPath,[switch]$ConfirmRestore)
$ErrorActionPreference='Stop'
if(!$ConfirmRestore){throw 'Specify -ConfirmRestore after checking the backup path.'}
$Main='E:\NOACare';$BackupRoot='E:\NOACare_Backups'
Set-Location E:\
foreach($port in @(5000,5001,5173)){if(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue){throw "Stop frontend/backend on port $port first."}}
$BackupPath=[IO.Path]::GetFullPath($BackupPath)
if((Split-Path -Parent $BackupPath) -ne $BackupRoot -or (Split-Path -Leaf $BackupPath) -notmatch '^Original-\d{8}-\d{6}-[a-f0-9]{8}$'){throw 'Unexpected backup directory.'}
foreach($dir in @($Main,$BackupRoot,$BackupPath)){
 if(!(Test-Path -LiteralPath $dir -PathType Container) -or ((Get-Item -LiteralPath $dir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Unsafe or missing directory: $dir"}
}
$marker=Get-Content -LiteralPath (Join-Path $Main '.noacare-main-release.json') -Raw | ConvertFrom-Json
if($marker.release -ne 'MAIN-104-U97' -or $marker.backupPath -ne $BackupPath){throw 'Backup does not match the installed main release.'}
$lock=[IO.File]::Open((Join-Path $BackupRoot 'main-install.lock'),'OpenOrCreate','ReadWrite','None')
$retained=Join-Path $BackupRoot ('Retained-New-'+[Guid]::NewGuid().ToString('N'))
try {
 [IO.Directory]::Move($Main,$retained)
 try{[IO.Directory]::Move($BackupPath,$Main)}catch{if(!(Test-Path -LiteralPath $Main)){[IO.Directory]::Move($retained,$Main)};throw}
 Write-Host "Original folder restored to $Main. New candidate retained at $retained." -ForegroundColor Green
 Write-Host 'No database rollback performed; database and pilot audit are separate.'
}finally{$lock.Dispose()}
