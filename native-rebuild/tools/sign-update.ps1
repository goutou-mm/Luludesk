#requires -Version 7
param([Parameter(Mandatory)][string]$Directory, [switch]$Bridge150)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
$public = [IO.File]::ReadAllText("$root/apps/updater/manifest-public.xml").Trim()
$version = [regex]::Match((Get-Content "$root/CMakeLists.txt" -Raw),'project\(LumeNativeRebuild VERSION (\d+\.\d+\.\d+) ').Groups[1].Value
if (!$version) { throw 'Missing version' }
$file = "$Directory/update.json"
$rsa = [Security.Cryptography.RSA]::Create()
$hash = [Security.Cryptography.HashAlgorithmName]::SHA256
$padding = [Security.Cryptography.RSASignaturePadding]::Pkcs1
try {
    if ($Bridge150) {
        if ($version -ne '1.5.1') { throw 'Only 1.5.1 may use legacy signing' }
        $envelope = Get-Content $file -Raw | ConvertFrom-Json -AsHashtable
        $bytes = [Convert]::FromBase64String($envelope.payload)
        $rsa.FromXmlString($public)
        if (!$rsa.VerifyData($bytes,[Convert]::FromBase64String($envelope.signature),$hash,$padding)) { throw 'Cloud signature failed' }
        $envelope.cloudSignature = $envelope.signature
    } else {
        $bytes = [Text.Encoding]::UTF8.GetBytes((Get-Content "$Directory/plan.json" -Raw).Trim())
        $envelope = @{payload=[Convert]::ToBase64String($bytes)}
    }
    $plan = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json -AsHashtable
    if ($plan.version -cne $version) { throw 'Unexpected version' }
    function Assert-Digest($name,$expected) {
        if ('sha256:' + (Get-FileHash -LiteralPath "$Directory/$name").Hash.ToLowerInvariant() -cne $expected) { throw "Hash mismatch for $name" }
    }
    Assert-Digest "LuludeskSetup-$version.exe" $plan.full
    if ($plan.patch) {
        if ($plan.previous -notmatch '^\d+\.\d+\.\d+$' -or [version]$plan.previous -ge [version]$version) { throw 'Invalid previous version' }
        Assert-Digest "LuludeskPatch-$($plan.previous)-to-$version.exe" $plan.patch
    }
    if ($Bridge150) {
        $public = (Get-Content "$PSScriptRoot/legacy-150-public.xml" -Raw).Trim()
        $c = [Security.Cryptography.CspParameters]::new(24)
        $c.KeyContainerName = 'Luludesk.ReleaseManifest.v1'
        $c.Flags = [Security.Cryptography.CspProviderFlags]::UseExistingKey
        $rsa.Dispose()
        $rsa = [Security.Cryptography.RSACryptoServiceProvider]::new($c)
    } else {
        $read = 0
        $rsa.ImportPkcs8PrivateKey([Convert]::FromBase64String($env:LULUDESK_SIGNING_PKCS8),[ref]$read)
    }
    if ($rsa.ToXmlString($false) -cne $public) { throw 'Unexpected signing key' }
    $signature = $rsa.SignData($bytes,$hash,$padding)
    if (!$rsa.VerifyData($bytes,$signature,$hash,$padding)) { throw 'Signature verification failed' }
    $envelope.signature = [Convert]::ToBase64String($signature)
    $envelope | ConvertTo-Json -Compress | Set-Content $file -Encoding utf8NoBOM
} finally { $rsa.Dispose() }

