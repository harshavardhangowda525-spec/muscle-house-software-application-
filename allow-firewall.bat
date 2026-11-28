@echo off
setlocal EnableExtensions
rem Run as administrator. Allows the tablet on the PRIVATE network to reach Gym OS. Never opens public networks.
cd /d "%~dp0"
set PORT=3000
for /f "tokens=2 delims==" %%p in ('findstr /b "PORT=" .env 2^>nul') do set PORT=%%p
netsh advfirewall firewall delete rule name="Infinity Gym OS" >nul 2>nul
netsh advfirewall firewall add rule name="Infinity Gym OS" dir=in action=allow protocol=TCP localport=%PORT% profile=private remoteip=localsubnet
if errorlevel 1 (
  echo [ERROR] Could not add the firewall rule. Right-click allow-firewall.bat and choose "Run as administrator".
  pause
  exit /b 1
)
echo Firewall rule added for TCP port %PORT% on PRIVATE networks, local subnet only.
echo Make sure the gym Wi-Fi is set to "Private network" in Windows settings.
pause
