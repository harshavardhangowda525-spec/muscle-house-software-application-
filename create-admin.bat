@echo off
title Infinity Gym OS - Create administrator
cd /d "%~dp0"
call npm run admin:create --silent
if errorlevel 1 ( echo [ERROR] The account was not created. & pause & exit /b 1 )
pause
