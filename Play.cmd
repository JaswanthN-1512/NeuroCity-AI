@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\dist\index.html" (
  echo The source checkout needs a frontend build. Follow README.md.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  echo Creating a Python 3.12 environment...
  py -3.12 -m venv .venv
  if errorlevel 1 goto problem
)
if not exist ".venv\core-ready" (
  echo First run needs internet to install the local simulation server.
  ".venv\Scripts\python.exe" -m pip install -r backend\core.lock
  if errorlevel 1 goto problem
  echo ready >.venv\core-ready
)
echo Open http://127.0.0.1:8765 in Edge or Chrome once the server starts.
echo Keep this window open. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --port 8765
if errorlevel 1 goto problem
exit /b 0
:problem
echo Setup or startup failed. Check the error above and README.md.
pause
exit /b 1
