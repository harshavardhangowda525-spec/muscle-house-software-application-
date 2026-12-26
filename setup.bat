@echo off
setlocal EnableExtensions
title Infinity Gym OS - Setup
cd /d "%~dp0"
echo.
echo ============================================================
echo   Infinity Gym OS - first-time setup / update
echo   by Infinity Web ^& Apps
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Install Node.js 20 LTS or 22 LTS from nodejs.org, then run setup.bat again.
  goto :fail
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo [ERROR] Node.js 20 or newer is required. Found version %NODE_MAJOR%.
  goto :fail
)
echo [1/6] Node.js found.

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [2/6] Created .env configuration. Review GYM_OS_DATA_DIR in .env before going live.
) else (
  echo [2/6] Existing .env kept.
)

echo [3/6] Installing application packages (needs internet the first time)...
call npm ci --no-audit --no-fund
if errorlevel 1 (
  echo [WARN] npm ci failed, trying npm install...
  call npm install --no-audit --no-fund
  if errorlevel 1 ( echo [ERROR] Package installation failed. Check the internet connection and try again. & goto :fail )
)
call npx next telemetry disable >nul 2>nul

echo [4/6] Preparing the database (existing data is kept; only new migrations are applied)...
call npm run db:init
if errorlevel 1 ( echo [ERROR] Database setup failed. See the message above. & goto :fail )

echo [5/6] Building the application (this can take a few minutes)...
call npm run build
if errorlevel 1 ( echo [ERROR] Build failed. See the message above. & goto :fail )

echo [6/6] Checking administrator account...
node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.adminUser.count().then(n=>{process.exit(n?0:3)}).catch(()=>process.exit(1))"
if errorlevel 3 (
  echo No administrator exists yet. Let's create the OWNER account now.
  call npm run admin:create
  if errorlevel 1 ( echo [ERROR] Could not create the administrator. Run create-admin.bat later. )
)

rem First install only: Muscle House name, plans and prices. Skipped when plans already exist.
call npm run plans:load-offer --silent -- --if-empty
if errorlevel 1 ( echo [WARN] Plans were not loaded. Run create-admin.bat, then load-muscle-house-plans.bat. )

echo.
echo ============================================================
echo   Setup complete.
echo   Start the system with start-gym-os.bat
echo   Optional: install-autostart.bat to start it when Windows starts
echo   Recommended: secure-data-folder.bat to lock the data folder
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo Setup did NOT complete. Fix the problem above and run setup.bat again.
pause
exit /b 1
