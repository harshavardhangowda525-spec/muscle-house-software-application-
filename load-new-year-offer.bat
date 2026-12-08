@echo off
title Infinity Gym OS - Load the Muscle House New Year offer
cd /d "%~dp0"
echo Loads the New Year Fitness Offer plans and the Standard PT package.
echo Plans with the same name are updated; other plans are not changed.
call npm run plans:load-offer --silent
if errorlevel 1 ( echo [ERROR] The offer was not loaded. & pause & exit /b 1 )
pause
