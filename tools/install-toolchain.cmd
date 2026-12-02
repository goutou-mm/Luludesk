@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo  Visual Studio 2022 Build Tools - C++ Toolchain Installer
echo  Target: MSVC x64 + Windows 11 SDK 26100 + CMake tools
echo ============================================================
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [ERROR] Administrator privileges are required.
  echo Right-click this file and choose "Run as administrator".
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0vs_BuildTools.exe" (
  echo [ERROR] vs_BuildTools.exe was not found next to this script.
  pause
  exit /b 1
)

echo Starting installation. This can take 10-40 minutes and several GB.
echo Do not close this window.
echo.

"%~dp0vs_BuildTools.exe" --quiet --wait --norestart ^
  --add Microsoft.VisualStudio.Workload.VCTools ^
  --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 ^
  --add Microsoft.VisualStudio.Component.Windows11SDK.26100 ^
  --add Microsoft.VisualStudio.Component.VC.CMake.Project ^
  --includeRecommended

set RC=%errorlevel%
echo.
echo Installer exit code: %RC%
if "%RC%"=="0" (
  echo [OK] Toolchain installed successfully.
) else if "%RC%"=="3010" (
  echo [OK] Toolchain installed. A reboot is required to finish.
) else (
  echo [FAIL] Installation did not complete. Exit code %RC%.
)
echo.
pause
exit /b %RC%
