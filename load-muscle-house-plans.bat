@echo off
title Infinity Gym OS - Load the Muscle House plans
cd /d "%~dp0"
echo Loads the Muscle House membership plans and the Standard PT package.
echo Plans with the same name are set back to the agreed prices; other plans are not changed.
call npm run plans:load-offer --silent
if errorlevel 1 ( echo [ERROR] The plans were not loaded. & pause & exit /b 1 )
pause
