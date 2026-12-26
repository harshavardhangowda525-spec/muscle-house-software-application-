@echo off
setlocal EnableExtensions
title Infinity Gym OS - Secure the data folder
cd /d "%~dp0"
rem Double-click normally (not as administrator), signed in as the Windows user that runs Gym OS.
rem After this, only that user, Administrators and Windows itself can open the gym's data folder.
set "DATA="
for /f "delims=" %%d in ('node scripts\data-dir.mjs') do set "DATA=%%d"
if not defined DATA ( echo [ERROR] Could not find the data folder. Run setup.bat first. & pause & exit /b 1 )
if not exist "%DATA%\database" ( echo [ERROR] No Gym OS data in "%DATA%". Run setup.bat first. & pause & exit /b 1 )
icacls "%DATA%" /grant:r "%USERDOMAIN%\%USERNAME%:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" >nul
if errorlevel 1 goto :fail
icacls "%DATA%" /inheritance:r >nul
if errorlevel 1 goto :fail
echo Done. Only %USERNAME% and this PC's administrators can open:
echo   %DATA%
pause
exit /b 0
:fail
echo [ERROR] Windows did not allow the change. Sign in as the Windows user that ran setup.bat and try again.
pause
exit /b 1
