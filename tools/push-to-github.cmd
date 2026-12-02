@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo.
echo   Luludesk - push to https://github.com/goutou-mm/Luludesk
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] git not found in PATH.
  exit /b 1
)

git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
  echo [ERROR] this folder is not a git repository.
  exit /b 1
)

git remote remove origin >nul 2>nul
git remote add origin https://github.com/goutou-mm/Luludesk.git

echo Pushing branch main ...
git -c http.version=HTTP/1.1 push -u origin main
if errorlevel 1 (
  echo.
  echo [FAILED] Common causes:
  echo   1. Remote repo not created yet - open https://github.com/new?name=Luludesk
  echo   2. GitHub login expired - a sign-in window may appear; sign in and rerun
  echo   3. Proxy blocks github.com:443 - rerun on a normal network
  echo.
  echo Local commits are safe. Nothing was lost; just rerun this script.
  exit /b 1
)

echo.
echo [OK] Pushed: https://github.com/goutou-mm/Luludesk
echo.
