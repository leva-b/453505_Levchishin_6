@echo off
setlocal
cd /d "%~dp0"
if exist ".runtime\node.exe" set "PATH=%CD%\.runtime;%PATH%"
node -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)" 2>nul
if errorlevel 1 (
    echo Install Node.js 24 with npm, then reopen PowerShell and run start-local.cmd.
    exit /b 1
)
if not exist "node_modules\express\package.json" (
    call npm.cmd ci
    if errorlevel 1 exit /b 1
)
node build.js
if errorlevel 1 exit /b 1
if exist ".env" (
    node --env-file=.env server/index.js
) else (
    node server/index.js
)
