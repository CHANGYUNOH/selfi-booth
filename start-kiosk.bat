@echo off
rem Kiosk mode: opens the booth full screen.
rem Exit with Alt+F4, then close the server window.
cd /d "%~dp0"

set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%CHROME%" (
  echo Chrome or Edge was not found. Use start.bat instead.
  pause
  exit /b 1
)

start "Photo Booth Server" /min node server.js
timeout /t 2 /nobreak >nul
start "" "%CHROME%" --kiosk --user-data-dir="%LOCALAPPDATA%\SelfieBoothProfile" --no-first-run "http://localhost:8317"
