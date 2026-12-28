@echo off
title IM Planning
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
echo Starting IM Planning...
start http://localhost:5173
call npm run dev
pause
