[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$InstallDirectory,
    [Parameter(Mandatory = $true)][string]$BackupDirectory
)
$ErrorActionPreference = 'Stop'
$destination = [IO.Path]::GetFullPath($InstallDirectory)
$backup = [IO.Path]::GetFullPath($BackupDirectory)
if ($backup -notmatch ('^' + [Regex]::Escape($destination) + '\.backup-[a-f0-9]{32}$')) {
    throw 'Provide the backup directory reported by Install-NOACare.ps1.'
}
foreach ($directory in @($destination, $backup)) {
    $item = Get-Item -LiteralPath $directory -Force
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'The installation and its backup must be regular directories.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $directory 'frontend/package.json')) -or
        !(Test-Path -LiteralPath (Join-Path $directory 'backend/package.json'))) {
        throw 'Expected the NOACare source layout in both directories.'
    }
}
$displaced = "$destination.displaced-$([Guid]::NewGuid().ToString('N'))"
[IO.Directory]::Move($destination, $displaced)
try {
    [IO.Directory]::Move($backup, $destination)
}
catch {
    try { [IO.Directory]::Move($displaced, $destination) }
    catch { throw "Could not restore the current installation. It is at $displaced. $_" }
    throw
}
Write-Output "Previous source restored at $destination. Displaced build retained at $displaced."
