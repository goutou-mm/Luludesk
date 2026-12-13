param(
    [Parameter(Mandatory = $true)][string] $ReleaseRoot,
    [Parameter(Mandatory = $true)][string] $Stage
)
$ErrorActionPreference = 'Stop'

# LuludeskShell.exe embeds the SHA-256 of every staged UI file and refuses to
# start when the installed copy differs. Ninja does not relink the shell when
# StageUi.cmake regenerates ui_integrity_manifest.h, so an incremental build can
# ship a shell still holding the previous release's UI hashes: the installer
# verifies the files it placed and passes, then the app dies at boot with
# "release-version.js (0x80070017)". That is exactly how the first 1.0.7 build
# shipped broken.
#
# Extract the digests the shell embeds once, then look each staged file up. The
# shell is ~9.5 MB, so scanning it per file would mean 700+ full passes.
$shellPath = Join-Path $ReleaseRoot 'LuludeskShell.exe'
if (-not (Test-Path -LiteralPath $shellPath -PathType Leaf)) { throw "Missing shell binary: $shellPath" }

$shellAscii = [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($shellPath))
$shellHashes = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
foreach ($found in [regex]::Matches($shellAscii, '[0-9a-f]{64}')) { [void]$shellHashes.Add($found.Value) }
Write-Host ("shell embeds {0} distinct digests" -f $shellHashes.Count)

$manifestPath = Join-Path $ReleaseRoot 'ui/payload-manifest.txt'
$mismatch = @()
$checked = 0
foreach ($relative in Get-Content -LiteralPath $manifestPath) {
    if (-not $relative) { throw "Empty UI manifest entry" }
    $stagedUi = Join-Path $Stage ('ui/' + $relative)
    if (-not (Test-Path -LiteralPath $stagedUi -PathType Leaf)) { throw "Missing staged UI: $relative" }
    $checked++
    $stagedHash = (Get-FileHash -LiteralPath $stagedUi -Algorithm SHA256).Hash.ToLowerInvariant()
    if (-not $shellHashes.Contains($stagedHash)) { $mismatch += "$relative ($stagedHash)" }
}

if ($checked -eq 0) { throw "Empty UI manifest" }
if ($mismatch.Count -gt 0) {
    throw ("LuludeskShell.exe does not embed the staged UI hashes for: " + ($mismatch -join ', ') +
        ". Relink the shell against the current ui_integrity_manifest.h before packaging.")
}
Write-Host ("PASS: shell embeds all {0} staged UI hashes" -f $checked)
