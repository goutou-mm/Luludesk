#requires -Version 7
param([string]$PreviousRoot, [Parameter(Mandatory)][string]$PackageRoot,
      [Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
$stage = (Resolve-Path "$PackageRoot\stage").Path
$OutputDirectory = (Resolve-Path $OutputDirectory).Path
$version = (Get-Item "$stage\LuludeskShell.exe").VersionInfo.ProductVersion
function Get-Digest($File) { 'sha256:' + (Get-FileHash -LiteralPath $File).Hash.ToLowerInvariant() }
$plan = [ordered]@{ version=$version; full=Get-Digest "$OutputDirectory\LuludeskSetup-$version.exe" }
if ($PreviousRoot) {
    $old = (Resolve-Path "$PreviousRoot\stage").Path
    $previous = (Get-Item "$old\LuludeskShell.exe").VersionInfo.ProductVersion
    if ([version]$previous -ge [version]$version) { throw 'Expected older baseline' }
    $name = "LuludeskPatch-$previous-to-$version"
    $required = [ordered]@{}
    $files = [Collections.Generic.List[string]]::new()
    foreach ($file in Get-ChildItem $old -File -Recurse) {
        if (!(Test-Path -LiteralPath (Join-Path $stage ([IO.Path]::GetRelativePath($old,$file.FullName))))) {
            throw "Removed file $file requires full release. Omit PreviousRoot."
        }
    }
    foreach ($file in Get-ChildItem $stage -File -Recurse) {
        $path = [IO.Path]::GetRelativePath($stage,$file.FullName)
        if ($path -in 'MicrosoftEdgeWebView2Setup.exe','ui-integrity.stamp') { continue }
        if ($path -match "['{}#]" -or $path.Contains('..')) { throw "Unsafe name $path" }
        $hash = (Get-FileHash -LiteralPath $file.FullName).Hash
        if ($path -notlike 'LuludeskMinimizeHook*.dll' -and (Test-Path -LiteralPath "$old\$path") -and
            (Get-FileHash -LiteralPath "$old\$path").Hash -eq $hash) {
            $required[$path] = $hash
        } else {
            $dest = ('{app}\' + [IO.Path]::GetDirectoryName($path)).TrimEnd('\')
            $files.Add(('Source: "{#SourceDir}\' + $path + '"; DestDir: "' + $dest + '"; Flags: ignoreversion'))
        }
    }
    Copy-Item "$root\packaging\installer-languages" $PackageRoot -Recurse -Force
    $template = Get-Content "$root\packaging\LuludeskSetup.iss" -Raw
    $start = $template.IndexOf('Source: "{#SourceDir}\LuludeskSetupShutdown.exe"')
    $end = $template.IndexOf('Source: "{#SourceDir}\ui-integrity.stamp"')
    if ($start -lt 0 -or $end -le $start) { throw 'Unexpected installer template' }
    $template = $template.Substring(0,$start) + ($files -join "`n") + "`n" + '#if FileExists(SourceDir + "\WebView2Loader.dll")' + "`n" + $template.Substring($end)
    $template = $template.Replace('UninstallLogMode=overwrite','UninstallLogMode=append')
    $shutdown = Get-Content "$root\packaging\installer_shutdown.iss" -Raw
    $marker = "  Log('正在关闭"
    if (!$shutdown.Contains($marker)) { throw 'Missing preflight insertion point' }
    $checks = [Collections.Generic.List[string]]::new()
    $checks.Add("  Result := '安装目录与增量包不匹配，请使用完整安装包。';")
    foreach ($item in @(@{ 'LuludeskShell.exe'=(Get-FileHash "$old\LuludeskShell.exe").Hash }.GetEnumerator()) + @($required.GetEnumerator())) {
        $f = "ExpandConstant('{app}\$($item.Key)')"
        $checks.Add("  if not FileExists($f) then exit;")
        $checks.Add("  if CompareText(GetSHA256OfFile($f), '$($item.Value)') <> 0 then exit;")
    }
    $checks.Add("  Result := '';")
    $shutdown = $shutdown.Replace($marker, ($checks -join "`n") + "`n" + $marker)
    $template.Replace('#include "installer_shutdown.iss"',$shutdown) | Set-Content "$PackageRoot\delta.iss" -Encoding utf8BOM
    Copy-Item "$root\packaging\installer_ui_integrity.iss" $PackageRoot -Force
    $iscc = $env:LUME_ISCC ?? "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
    & $iscc /Q "/DSourceDir=$stage" "/DOutputDir=$OutputDirectory" "/DOutputBaseFilename=$name" "/DIconFile=$root\packaging\lume.ico" "/DShutdownHelperFile=$stage\LuludeskSetupShutdown.exe" "/DWebView2RuntimeInstallerFile=$stage\MicrosoftEdgeWebView2Setup.exe" "/DUiIntegrityChecksFile=$PackageRoot\ui-integrity-checks.iss" "$PackageRoot\delta.iss"
    if ($LASTEXITCODE) { throw 'Incremental build failed' }
    $plan.previous = $previous
    $plan.patch = Get-Digest "$OutputDirectory\$name.exe"
    $plan.required = $required
}
$c = [Security.Cryptography.CspParameters]::new(24)
$c.KeyContainerName = 'Luludesk.ReleaseManifest.v1'
$c.Flags = [Security.Cryptography.CspProviderFlags]::UseExistingKey
$rsa = [Security.Cryptography.RSACryptoServiceProvider]::new($c)
try {
    if ($rsa.ToXmlString($false) -cne [IO.File]::ReadAllText("$root\apps\updater\manifest-public.xml").Trim()) { throw 'Unexpected signing key' }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($plan | ConvertTo-Json -Compress -Depth 5))
    $sig = $rsa.SignData($bytes,'SHA256')
    @{ payload=[Convert]::ToBase64String($bytes); signature=[Convert]::ToBase64String($sig) } |
        ConvertTo-Json -Compress | Set-Content "$OutputDirectory\update.json" -Encoding utf8NoBOM
} finally { $rsa.Dispose() }

