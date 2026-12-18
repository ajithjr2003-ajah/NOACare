[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$InstallDirectory,
    [switch]$ReplaceExisting
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$destination = [IO.Path]::GetFullPath($InstallDirectory)
$source = [IO.Path]::GetFullPath($PSScriptRoot)
$parent = Split-Path -Parent $destination
if (!$parent -or !(Test-Path -LiteralPath $parent -PathType Container)) {
    throw 'Choose an installation directory inside an existing parent directory.'
}
if ($destination.Equals($source, 'OrdinalIgnoreCase') -or
    $destination.StartsWith($source + [IO.Path]::DirectorySeparatorChar, 'OrdinalIgnoreCase') -or
    $source.StartsWith($destination + [IO.Path]::DirectorySeparatorChar, 'OrdinalIgnoreCase')) {
    throw 'Choose an installation directory separate from the extracted package.'
}

$existing = Test-Path -LiteralPath $destination
if ($existing) {
    if (!$ReplaceExisting) { throw 'Choose a fresh destination or explicitly specify -ReplaceExisting.' }
    $item = Get-Item -LiteralPath $destination -Force
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'The existing destination must be a regular directory.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $destination 'frontend/package.json')) -or
        !(Test-Path -LiteralPath (Join-Path $destination 'backend/package.json'))) {
        throw 'The existing destination does not have the expected NOACare source layout.'
    }
}

$token = [Guid]::NewGuid().ToString('N')
$stage = Join-Path $parent ".noacare-stage-$token"
$backup = "$destination.backup-$token"
$manifest = Join-Path $source 'SHA256-MANIFEST.txt'
$movedExisting = $false
try {
    New-Item -ItemType Directory -Path $stage | Out-Null
    foreach ($line in Get-Content -LiteralPath $manifest -Encoding UTF8) {
        if ($line -notmatch '^([0-9a-f]{64})  ([^\\:]+)$') { throw "Invalid manifest entry." }
        $digest = $Matches[1]
        $relative = $Matches[2]
        if (($relative.Split('/') | Where-Object { $_ -in @('', '.', '..') })) {
            throw 'Invalid relative path in manifest.'
        }
        $from = Join-Path $source $relative
        $to = Join-Path $stage $relative
        New-Item -ItemType Directory -Path (Split-Path -Parent $to) -Force | Out-Null
        Copy-Item -LiteralPath $from -Destination $to
        if ((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ine $digest) {
            throw "Checksum mismatch for $relative."
        }
    }
    Copy-Item -LiteralPath $manifest -Destination $stage
    $shell = (Get-Process -Id $PID).Path
    & $shell -NoProfile -File (Join-Path $stage 'Verify-NOACare-Source.ps1')
    if ($LASTEXITCODE -ne 0) { throw "Source verification exited with code $LASTEXITCODE." }
    if ($existing) {
        [IO.Directory]::Move($destination, $backup)
        $movedExisting = $true
    }
    [IO.Directory]::Move($stage, $destination)
}
catch {
    if ($movedExisting -and !(Test-Path -LiteralPath $destination)) {
        try { [IO.Directory]::Move($backup, $destination) }
        catch { throw "Could not automatically restore the installation. Original directory is at $backup. $_" }
    }
    throw
}
finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
Write-Output "Verified source installed at $destination."
if ($movedExisting) { Write-Output "Previous installation retained at $backup." }
