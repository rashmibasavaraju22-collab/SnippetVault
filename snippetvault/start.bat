@echo off
setlocal
cd /d "%~dp0"
title SnippetVault

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)" >nul 2>&1
if errorlevel 1 (
  echo SnippetVault needs Node.js 22.5 or newer. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist "server\node_modules" (
  echo Installing server packages...
  pushd server
  call npm install --no-audit --no-fund
  if errorlevel 1 ( popd & echo Install failed. & pause & exit /b 1 )
  popd
)
if not exist "client\dist\index.html" (
  echo Building the app, first run only...
  pushd client
  call npm install --no-audit --no-fund
  if errorlevel 1 ( popd & echo Install failed. & pause & exit /b 1 )
  call npm run build
  if errorlevel 1 ( popd & echo Build failed. & pause & exit /b 1 )
  popd
)

if "%PORT%"=="" set PORT=4000
echo Starting SnippetVault on http://localhost:%PORT%  (close this window to stop)
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%"
cd server
node src/index.js
pause
