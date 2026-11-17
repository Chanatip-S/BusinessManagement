@echo off
setlocal
cd /d "%~dp0"
echo ===============================================
echo       STOCKWISE - START LOCAL WEBSITE
echo ===============================================
echo.
if not exist ".venv\Scripts\python.exe" (
  echo Creating Python virtual environment...
  py -m venv .venv
  if errorlevel 1 (
    echo Could not create the environment. Install Python 3.11+ and try again.
    pause
    exit /b 1
  )
)
echo Installing/checking dependencies...
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)
echo.
echo Open http://127.0.0.1:8000/ in your browser.
echo Press Ctrl+C to stop the website.
echo.
".venv\Scripts\python.exe" -m uvicorn app.main:app --reload
pause
