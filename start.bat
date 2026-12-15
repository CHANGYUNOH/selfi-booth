@echo off
rem Normal mode: starts the local server and opens the booth in the default browser.
cd /d "%~dp0"
start "" "http://localhost:8317"
node server.js
pause
