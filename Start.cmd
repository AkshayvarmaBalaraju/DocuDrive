@echo off
cd /d "%~dp0"
if not exist node_modules\express\package.json call npm.cmd ci
if errorlevel 1 goto failed
if not exist public\app.js call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd start
:failed
pause
