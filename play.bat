@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where.exe node >nul 2>&1
if errorlevel 1 (
  echo ABYSSAL PING requires Node.js. See README.md.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Building ABYSSAL PING...
  call pnpm.cmd build
  if errorlevel 1 (
    echo Build failed. See README.md for setup.
    pause
    exit /b 1
  )
)
node "scripts\serve.mjs" %*
if errorlevel 1 (
  if /i not "%~1"=="--check" pause
  exit /b 1
)
endlocal
