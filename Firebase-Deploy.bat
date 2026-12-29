@echo off
chcp 65001 >nul
title DreamRise Exam App - Deploy
cd /d "%~dp0"
echo ===================================================
echo    DreamRise Exam App - Firebase Deploy
echo ===================================================
where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js nei. https://nodejs.org theke LTS install korun, tarpor abar chalan.
  pause
  exit /b 1
)
where firebase >nul 2>nul
if errorlevel 1 (
  echo [~] firebase-tools install hocche...
  call npm install -g firebase-tools
)
findstr /C:"PASTE_API_KEY" web\js\config.js >nul
if not errorlevel 1 (
  echo [!] web\js\config.js e Firebase er apiKey/appId bosano hoyni. Setup guide dekhun.
  pause
  exit /b 1
)
set /p LOGIN=Google e login korte hobe? [Y/N, Default: N]: 
if /I "%LOGIN%"=="Y" call firebase login
echo [~] Site, security rules ar index pathano hocche...
call firebase deploy --only hosting,firestore:rules,firestore:indexes --project dreamrise-exam
if errorlevel 1 (
  echo [!] Deploy hoyni. Upore error ta dekhun ba screenshot pathan.
) else (
  echo [+] Hoye geche: https://dreamrise-app.web.app
)
pause
