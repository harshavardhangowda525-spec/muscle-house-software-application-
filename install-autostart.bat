@echo off
setlocal EnableExtensions
title Infinity Gym OS - Install auto-start
cd /d "%~dp0"
rem Creates a Windows scheduled task that starts Gym OS (minimised) when this user signs in.
rem For starting before anyone signs in, see docs\DEPLOYMENT.md (run-at-startup option).
set TASK=Infinity Gym OS
schtasks /create /tn "%TASK%" /sc onlogon /rl limited /f /tr "cmd /c start \"Infinity Gym OS\" /min \"%~dp0start-gym-os.bat\""
if errorlevel 1 (
  echo [ERROR] Could not create the scheduled task. Try right-clicking this file and choosing "Run as administrator".
  pause
  exit /b 1
)
echo Auto-start installed. Gym OS will start whenever this Windows user signs in.
echo Tip: set this PC to sign in automatically and to never sleep (see docs\DEPLOYMENT.md).
pause
