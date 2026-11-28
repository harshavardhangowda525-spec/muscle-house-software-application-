@echo off
schtasks /delete /tn "Infinity Gym OS" /f
if errorlevel 1 ( echo [ERROR] Task not found or could not be removed. & pause & exit /b 1 )
echo Auto-start removed.
pause
