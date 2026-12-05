@echo off
REM Windows-friendly wrapper for the support backend tests.
where py >nul 2>nul && (
  py -3 "%~dp0run_tests.py" %*
  exit /b %ERRORLEVEL%
)
where python >nul 2>nul && (
  python "%~dp0run_tests.py" %*
  exit /b %ERRORLEVEL%
)
python3 "%~dp0run_tests.py" %*
exit /b %ERRORLEVEL%
