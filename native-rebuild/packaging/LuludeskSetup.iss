#ifndef SourceDir
#error SourceDir must be supplied by package-original-pages.ps1
#endif
#ifndef OutputDir
#error OutputDir must be supplied by package-original-pages.ps1
#endif
#ifndef OutputBaseFilename
#define OutputBaseFilename "LuludeskSetup-1.5.1"
#endif
#ifndef IconFile
#error IconFile must be supplied by package-original-pages.ps1
#endif
#ifndef ShutdownHelperFile
#error ShutdownHelperFile must be supplied by package-original-pages.ps1
#endif
#ifndef WebView2RuntimeInstallerFile
#error WebView2RuntimeInstallerFile must be supplied by package-original-pages.ps1
#endif
#ifndef UiIntegrityChecksFile
#error UiIntegrityChecksFile must be supplied by package-original-pages.ps1
#endif
#if FileExists(SourceDir + "\notification-identity\Luludesk.NotificationIdentity.msix")
  #ifndef NotificationIdentityPackageSha256
    #error Signed notification identity must have its packaging-verified hash
  #endif
  #if Len(NotificationIdentityPackageSha256) != 64
    #error Invalid signed notification identity package hash
  #endif
  #define SignedNotificationIdentity
#endif

[Setup]
#ifdef LumeCodeSigning
SignTool=LumeSign
SignedUninstaller=yes
SignedUninstallerDir={#SignedUninstallerDirectory}
SignToolRetryCount=1
#endif
AppId={{BFD915C7-F3F6-48C0-945A-AE1927687A30}
AppName=Luludesk
AppVersion=1.5.1
AppPublisher=Luludesk
AppPublisherURL=https://github.com/goutou-mm/Luludesk
AppSupportURL=https://github.com/goutou-mm/Luludesk
AppUpdatesURL=https://github.com/goutou-mm/Luludesk
DefaultDirName={autopf}\Luludesk
UsePreviousAppDir=yes
UsePreviousTasks=yes
UninstallLogMode=overwrite
DefaultGroupName=Luludesk
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename={#OutputBaseFilename}
SetupIconFile={#IconFile}
UninstallDisplayIcon={app}\LuludeskShell.exe
Compression=lzma2/ultra64
SolidCompression=yes
#ifdef LumeParallelCompression
; Quick packages only: the stream is cut into 192 MB blocks that are compressed
; side by side. Each block thread needs several hundred megabytes at this level,
; more than the 32-bit compiler can address, so the compressor runs in its own
; 64-bit process.
LZMANumBlockThreads=3
LZMABlockSize=196608
LZMAUseSeparateProcess=yes
#endif
WizardStyle=modern
ArchitecturesAllowed=x64compatible
; Windows 10 22H2 is the oldest locally exercised build.
MinVersion=10.0.19045
PrivilegesRequired=admin
ChangesAssociations=yes
DisableDirPage=no
DirExistsWarning=no
CloseApplications=no
RestartApplications=no
LanguageDetectionMethod=uilanguage
ShowLanguageDialog=yes
VersionInfoVersion=1.5.1
VersionInfoCompany=Luludesk
VersionInfoDescription=Luludesk Setup
VersionInfoProductName=Luludesk
VersionInfoProductVersion=1.5.1

[Languages]
Name: "chinesesimp"; MessagesFile: "{#SourcePath}\installer-languages\ChineseSimplified.isl"

[Dirs]
; Account, to-dos, music library and settings live here by default. Same rule:
; the signed-in user writes it and an uninstall keeps it.
Name: "{app}\Data"; Permissions: users-modify; Flags: uninsneveruninstall

[Files]
#ifdef CableDir
Source: "{#CableDir}\*"; DestDir: "{tmp}\VB-CABLE"; Tasks: vbcable; Check: OfferCable; Flags: recursesubdirs deleteafterinstall
#endif
Source: "{#ShutdownHelperFile}"; DestDir: "{tmp}"; DestName: "LuludeskSetupShutdown.exe"; Flags: dontcopy
Source: "{#WebView2RuntimeInstallerFile}"; DestDir: "{tmp}"; DestName: "MicrosoftEdgeWebView2Setup.exe"; Flags: dontcopy
Source: "{#SourceDir}\LuludeskSetupShutdown.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskLauncher.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskUpdater.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskShell.exe"; DestDir: "{app}"; Flags: ignoreversion
#if DirExists(SourceDir + "\notification-identity")
; A signed identity is registered for the original user before launch.
Source: "{#SourceDir}\notification-identity\*"; DestDir: "{app}\notification-identity"; Flags: ignoreversion recursesubdirs createallsubdirs
#endif
#if DirExists(SourceDir + "\Assets")
; Sparse application logos are looked up relative to the installation root.
Source: "{#SourceDir}\Assets\Square44x44Logo.png"; DestDir: "{app}\Assets"; Flags: ignoreversion
Source: "{#SourceDir}\Assets\Square150x150Logo.png"; DestDir: "{app}\Assets"; Flags: ignoreversion
Source: "{#SourceDir}\Assets\StoreLogo.png"; DestDir: "{app}\Assets"; Flags: ignoreversion
#endif
#if FileExists(SourceDir + "\LuludeskGlass.dll")
Source: "{#SourceDir}\LuludeskGlass.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskGlass.NOTICE"; DestDir: "{app}"; Flags: ignoreversion
#endif
Source: "{#SourceDir}\LuludeskMusicHost.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskIconHost.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimizeHost32.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimizeHost64.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimizeHook32.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimizeHook64.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimize.NOTICE.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LuludeskMinimize.SOURCES.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\taskbar-runtime\*"; DestDir: "{app}\taskbar-runtime"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceDir}\AcceptanceNotes.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\ATTRIBUTION.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\THIRD-PARTY.md"; DestDir: "{app}"; Flags: ignoreversion
#if FileExists(SourceDir + "\WidgetUI-LICENSE.txt")
Source: "{#SourceDir}\WidgetUI-LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\WidgetUI-SOURCES.md"; DestDir: "{app}"; Flags: ignoreversion
#endif
#if DirExists(SourceDir + "\agent-hooks")
Source: "{#SourceDir}\agent-hooks\*"; DestDir: "{app}\agent-hooks"; Flags: ignoreversion
#endif
#if DirExists(SourceDir + "\licenses")
Source: "{#SourceDir}\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion recursesubdirs createallsubdirs
#endif
#if FileExists(SourceDir + "\WebView2Loader.dll")
Source: "{#SourceDir}\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\WebView2-LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\WebView2-NOTICE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\ui\*"; DestDir: "{app}\ui"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceDir}\ui-recovery\*"; DestDir: "{app}\ui-recovery"; Flags: ignoreversion recursesubdirs createallsubdirs
; Finish both UI verification and identity registration before ANY [Run] entry.
; ssPostInstall is too late for the silent-update Run entry.
Source: "{#SourceDir}\ui-integrity.stamp"; DestDir: "{app}"; Flags: ignoreversion; AfterInstall: PrepareInstalledLume
#endif

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "附加快捷方式："
#ifdef CableDir
Name: "vbcable"; Description: "安装 VB-Audio 的 VB-CABLE，用于麦克风软件增幅（需重启）"; GroupDescription: "可选音频驱动 · www.vb-cable.com · VB-CABLE 是捐赠软件，欢迎捐赠支持"; Check: OfferCable; Flags: unchecked dontinheritcheck
#endif

[UninstallDelete]
; Hook DLLs moved aside during an update while another process still had them loaded.
Type: files; Name: "{app}\LuludeskMinimizeHook*.dll.*.old"

[Icons]
Name: "{group}\Luludesk"; Filename: "{app}\LuludeskShell.exe"; WorkingDir: "{app}"; IconFilename: "{app}\LuludeskShell.exe"
Name: "{autodesktop}\Luludesk"; Filename: "{app}\LuludeskShell.exe"; WorkingDir: "{app}"; IconFilename: "{app}\LuludeskShell.exe"; Tasks: desktopicon

[Run]
#ifdef CableDir
Filename: "{tmp}\VB-CABLE\VBCABLE_Setup_x64.exe"; WorkingDir: "{tmp}\VB-CABLE"; Tasks: vbcable; Check: OfferCable; Flags: waituntilterminated skipifsilent; StatusMsg: "请在 VB-CABLE 窗口中确认安装驱动，完成后请重启电脑。"
#endif
Filename: "{app}\LuludeskShell.exe"; Description: "运行 Luludesk"; Flags: postinstall nowait skipifsilent; Check: IsVerifiedLumeStart
Filename: "{app}\LuludeskShell.exe"; Flags: nowait skipifnotsilent runasoriginaluser; Check: IsVerifiedLumeUpdate

[Code]
function OfferCable: Boolean;
begin
  Result := IsWin64 and not WizardSilent and
    (ExpandConstant('{param:LULUDESKUPDATE|0}') <> '1') and
    not RegKeyExists(HKLM, 'SYSTEM\CurrentControlSet\Services\VBAudioVACMME');
end;

function IsLumeUpdate: Boolean;
begin
  Result := ExpandConstant('{param:LULUDESKUPDATE|0}') = '1';
end;

function IsVerifiedLumeUpdate: Boolean; forward;
function IsVerifiedLumeStart: Boolean; forward;

#include "installer_shutdown.iss"
#include "installer_ui_integrity.iss"

var InstallPreparedForLaunch: Boolean;

function IsVerifiedLumeStart: Boolean;
begin
  Result := UiWasVerified and InstallPreparedForLaunch;
end;

function IsVerifiedLumeUpdate: Boolean;
begin
  Result := IsLumeUpdate and IsVerifiedLumeStart;
end;

procedure RegisterSignedNotificationIdentity;
var
  PackageFile: String;
  ResultCode: Integer;
begin
  #ifdef SignedNotificationIdentity
  PackageFile := ExpandConstant('{app}\notification-identity\Luludesk.NotificationIdentity.msix');
  if CompareText(GetSHA256OfFile(PackageFile), '{#NotificationIdentityPackageSha256}') <> 0 then
    RaiseException('通知身份安装文件校验失败，Luludesk 尚未启动。请重新下载安装包。');
  Log('Registering the verified signed notification identity as the original user before Shell launch.');
  if not ExecAsOriginalUser(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
    '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' +
    ExpandConstant('{app}\notification-identity\Register-NotificationIdentity.ps1') +
    '" -IdentityPackagePath "' + PackageFile + '" -InstallDirectory "' + ExpandConstant('{app}') + '" -CloseRunningLume',
    ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    Log('Notification identity registration could not start (Windows error ' + IntToStr(ResultCode) + '). Continuing with desktop fallback.');
    Exit;
  end;
  Log('Signed notification identity registration result: ' + IntToStr(ResultCode));
  if ResultCode <> 0 then
  begin
    Log('Notification identity unavailable. Continuing with desktop fallback. See %LOCALAPPDATA%\Luludesk\Logs\notification-identity-install.log for registration details.');
    Exit;
  end;
  Log('notification-identity=signed-auto-registration; original-user registration completed before launch.');
  #else
  Log('notification-identity=metadata-only-not-user-ready; no signed package, registration skipped, desktop fallback retained.');
  #endif
end;

procedure RemoveOwnedLoginProtocol(RootKey: Integer);
var
  ProtocolCommand: String;
  ExpectedProtocolCommand: String;
begin
  ExpectedProtocolCommand := '"' + ExpandConstant('{app}\LuludeskShell.exe') + '" --login-callback "%1"';
  if RegQueryStringValue(RootKey, 'Software\Classes\luludesk\shell\open\command', '', ProtocolCommand) then
  begin
    if CompareText(ProtocolCommand, ExpectedProtocolCommand) = 0 then
      RegDeleteKeyIncludingSubkeys(RootKey, 'Software\Classes\luludesk');
  end;
end;

procedure PrepareInstalledLume;
begin
  InstallPreparedForLaunch := False;
  VerifyAllInstalledUi;
  RemoveOwnedLoginProtocol(HKLM);
  RemoveOwnedLoginProtocol(HKCU);
  RegisterSignedNotificationIdentity;
  InstallPreparedForLaunch := True;
end;

function WebView2RuntimeVersion(RootKey: Integer; const Key: String): String;
begin
  if not RegQueryStringValue(RootKey, Key, 'pv', Result) then
    Result := '';
  if Result = '0.0.0.0' then
    Result := '';
end;

function HasWebView2Runtime: Boolean;
begin
  // Setup is elevated: HKCU can belong to a different administrator account.
  // Require the machine-wide runtime that is also available to the launch user.
  Result := (WebView2RuntimeVersion(HKLM,
      'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}') <> '');
end;

procedure EnsureWebView2Runtime;
var
  ResultCode: Integer;
  Attempts: Integer;
begin
  if HasWebView2Runtime then
    exit;
  ExtractTemporaryFile('MicrosoftEdgeWebView2Setup.exe');
  ResultCode := -1;
  if (not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebView2Setup.exe'),
      '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, ResultCode)) or (ResultCode <> 0) then
    RaiseException('WebView2 Runtime 安装失败（错误码 ' + IntToStr(ResultCode) + '）。请检查网络后重试，或先安装 Microsoft Edge WebView2 Runtime。');
  for Attempts := 1 to 60 do
  begin
    if HasWebView2Runtime then
      exit;
    Sleep(500);
  end;
  RaiseException('WebView2 Runtime 安装失败：未检测到有效版本。请检查网络后重试，或先安装 Microsoft Edge WebView2 Runtime。');
end;

<event('PrepareToInstall')>
function PrepareWebView2Runtime(var NeedsRestart: Boolean): String;
begin
  Result := '';
  try
    EnsureWebView2Runtime;
  except
    Result := GetExceptionMessage;
    Log(Result);
  end;
end;

function InitializeUninstall: Boolean;
var
  ExitCode: Integer;
begin
  Result := Exec(ExpandConstant('{app}\LuludeskSetupShutdown.exe'),
    '--directory "' + ExpandConstant('{app}\.') + '"', ExpandConstant('{app}'),
    SW_HIDE, ewWaitUntilTerminated, ExitCode) and ((ExitCode = 0) or (ExitCode = 10));
  if not Result then
    SuppressibleMsgBox('未能关闭此目录中的 Luludesk，请退出程序后重试卸载。', mbError, MB_OK, IDOK);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  RunCommand: String;
  ResultCode: Integer;
begin
  if CurUninstallStep = usUninstall then
  begin
    { Remove only the current user's identity with this exact external location.
      The script preserves registrations belonging to other installs/users. }
    if FileExists(ExpandConstant('{app}\notification-identity\Remove-NotificationIdentity.ps1')) then
    begin
      if not Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
        '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' +
        ExpandConstant('{app}\notification-identity\Remove-NotificationIdentity.ps1') +
        '" -InstallDirectory "' + ExpandConstant('{app}') + '"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
        Log('Unable to launch optional notification identity cleanup.')
      else if ResultCode <> 0 then
        Log('Optional notification identity cleanup did not complete; preserved unmatched registrations.');
    end;
    RemoveOwnedLoginProtocol(HKLM);
    RemoveOwnedLoginProtocol(HKCU);
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Luludesk', RunCommand) then
    begin
      if CompareText(RunCommand, '"' + ExpandConstant('{app}\LuludeskShell.exe') + '" --tray-only') = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Luludesk');
    end;
    { The logon task Luludesk keeps beside the Run entry (startup_task.cpp). }
    Exec(ExpandConstant('{sys}\schtasks.exe'),
      '/Delete /TN "Luludesk Startup (' + GetUserNameString + ')" /F', '', SW_HIDE,
      ewWaitUntilTerminated, ResultCode);
  end;
end;
