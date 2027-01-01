@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22 or newer first. & pause & exit /b 1)
if not exist node_modules\@electric-sql\pglite\package.json (
 echo First-time setup downloads the pinned local PostgreSQL engine.
 call npm ci --ignore-scripts --no-fund --no-audit || (pause & exit /b 1)
)
node demo.mjs
pause
