param(
    [Parameter(Mandatory = $true)][string]$PriorArchive,
    [Parameter(Mandatory = $true)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$ExpectedSha256,
    [Parameter(Mandatory = $true)][string]$RestoreDirectory
)

$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 5) { throw 'PowerShell 5 or newer is required.' }
if (Test-Path -LiteralPath $RestoreDirectory) { throw 'Use a new restore directory.' }
$archive = (Resolve-Path -LiteralPath $PriorArchive).Path
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $ExpectedSha256) {
    throw 'The prior archive did not match the approved SHA-256.'
}

Expand-Archive -LiteralPath $archive -DestinationPath $RestoreDirectory
Write-Output "Restored prior source archive to $RestoreDirectory. Keep the active deployment and database untouched until an authorized release operator completes the rollback."
