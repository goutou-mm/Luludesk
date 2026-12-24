#requires -Version 7
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$dir = 'build-artifacts/upload'
$repo = $env:GITHUB_REPOSITORY
$sha = $env:GITHUB_SHA
$plan = Get-Content "$dir/plan.json" -Raw | ConvertFrom-Json -AsHashtable
$v = $plan.version
if ($v -notmatch '^\d+\.\d+\.\d+$' -or (gh api "repos/$repo/commits/main" --jq .sha) -ne $sha) { throw 'Unexpected version or main has moved' }
$assets = @("$dir/LuludeskSetup-$v.exe","$dir/Luludesk-$v-source.zip","$dir/files.json","$dir/update.json")
if ($plan.patch) { $assets += "$dir/LuludeskPatch-$($plan.previous)-to-$v.exe" }
gh release create "v$v" @assets --draft --target $sha --title "Luludesk $v" --notes-file "native-rebuild/releases/$v.md"
$r = gh release view "v$v" --json assets,isDraft,targetCommitish | ConvertFrom-Json
if (!$r.isDraft -or $r.targetCommitish -ne $sha -or $r.assets.Count -ne $assets.Count) { throw 'Draft mismatch' }
foreach ($file in $assets) {
    $asset = $r.assets | Where-Object name -eq (Split-Path $file -Leaf)
    if ($asset.state -ne 'uploaded' -or $asset.digest -ne ('sha256:' + (Get-FileHash $file).Hash)) { throw "Invalid upload $file" }
}
if ($env:PUBLISH -eq 'true' -and $v -ne '1.5.1') {
    gh release edit "v$v" --draft=false --latest
    if ((gh api "repos/$repo/releases/latest" --jq .tag_name) -ne "v$v") { throw 'Check latest tag' }
}
