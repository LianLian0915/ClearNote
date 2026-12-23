@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0.."
if not exist "%ROOT%\plugin\ui\board.html" (
  node "%ROOT%\scripts\build.mjs"
)
node "%ROOT%\src\server\standalone-server.mjs" --open %*
