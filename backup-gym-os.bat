@echo off
setlocal EnableExtensions
title Infinity Gym OS - Backup
cd /d "%~dp0"
call npm run backup --silent
if errorlevel 1 (
  echo [ERROR] Backup FAILED. Check the message above.
  pause
  exit /b 1
)
echo Backup finished. Copy it to a USB drive or another computer if no external folder is configured.
if "%1"=="" pause
exit /b 0
