#requires -Version 7
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$repo = $env:GITHUB_REPOSITORY
$version = [regex]::Match((Get-Content native-rebuild/CMakeLists.txt -Raw),'project\(LumeNativeRebuild VERSION (\d+\.\d+\.\d+) ').Groups[1].Value
if (!(Get-Content "native-rebuild/releases/$version.md" -Raw).Trim()) { throw 'Missing release notes' }
$latest = gh api "repos/$repo/releases/latest" | ConvertFrom-Json
if ($latest.tag_name -notmatch '^v\d+\.\d+\.\d+$' -or [version]$version -le [version]$latest.tag_name.Substring(1)) { throw 'Version must increase' }
node --test native-rebuild/ui/tests/version-consistency.test.js
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -version "[17.0,18.0)" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { $vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath }
Import-Module "$vs\Common7\Tools\Microsoft.VisualStudio.DevShell.dll"
Enter-VsDevShell -VsInstallPath $vs -DevCmdArguments '-arch=x64 -host_arch=x64' -SkipAutomaticLocation
$env:LUME_ISCC = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (!(Test-Path $env:LUME_ISCC)) { choco install innosetup --yes --no-progress }
$out = (New-Item -ItemType Directory -Force build-artifacts/upload).FullName
powershell -NoProfile -ExecutionPolicy Bypass -File native-rebuild/tests/scripts/package-original-pages.ps1 -PublicBeta -VerificationMode Quick -HeadlessBuild -OutputDirectory $out
$package = (Get-ChildItem build-artifacts/native-rebuild/package-original-pages -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
$index = $latest.assets | Where-Object name -eq 'files.json'
$options = @{}
if ($index) {
    gh release download $latest.tag_name --pattern files.json --dir build-artifacts
    if ('sha256:' + (Get-FileHash build-artifacts/files.json).Hash -ne $index.digest) { throw 'Invalid file index' }
    if ((Get-Content build-artifacts/files.json -Raw | ConvertFrom-Json -AsHashtable).version -ne $latest.tag_name.Substring(1)) { throw 'Wrong baseline version' }
    $options.PreviousIndex = 'build-artifacts/files.json'
}
& "$PSScriptRoot/build-update.ps1" -PackageRoot $package -OutputDirectory $out @options
git archive --format=zip "--prefix=Luludesk-$version/" -o "$out/Luludesk-$version-source.zip" HEAD

