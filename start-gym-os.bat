@echo off
setlocal EnableExtensions
title Infinity Gym OS - Server (keep this window open)
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo [ERROR] The application has not been built. Run setup.bat first.
  pause
  exit /b 1
)
node scripts/prepare-env.mjs
if errorlevel 1 ( echo [ERROR] Could not prepare the data folder. & pause & exit /b 1 )

:run
echo [%date% %time%] Starting Infinity Gym OS...
node server.mjs
set CODE=%errorlevel%
if "%CODE%"=="0" exit /b 0
echo.
echo [%date% %time%] [ERROR] The server stopped unexpectedly (exit code %CODE%). Restarting in 10 seconds...
echo Close this window to stop it permanently.
timeout /t 10 /nobreak >nul
goto :run
