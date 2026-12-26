@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 or newer. & pause & exit /b 1)
if not exist "node_modules\esbuild" call npm ci --omit=dev
node abrir.mjs
if errorlevel 1 pause
