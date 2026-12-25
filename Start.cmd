@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe python -m venv .venv
if not exist .venv\ready (
 .venv\Scripts\python.exe -m pip install -r requirements.txt
 if errorlevel 1 goto problem
 echo ready>.venv\ready
)
.venv\Scripts\python.exe launch.py
if not errorlevel 1 exit /b
:problem
echo Setup or startup failed. Check Python and your internet connection.
pause
