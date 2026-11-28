@echo off
title Infinity Gym OS - Initialise production database
cd /d "%~dp0"
echo STOP the Gym OS server window before continuing.
echo This erases ALL customer records, documents and demo data (a backup is made first).
echo.
call npm run db:init-production --silent -- %*
if errorlevel 1 ( echo [ERROR] Initialisation did not complete. & pause & exit /b 1 )
pause
