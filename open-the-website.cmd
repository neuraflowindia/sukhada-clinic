@echo off
rem open-the-website.cmd - opens R. K. Medical Centre's website on this computer.
rem Double-click this file. A window opens and starts the website inside Ubuntu (WSL) from the folder this file
rem sits in, so it keeps working if the project folder is moved or renamed. The first time, it installs what the
rem website needs (a few minutes). Your web browser then opens http://localhost:4321/ by itself.
rem To stop the website, close the window (or press Ctrl+C in it).
if "%~1"==":open" goto :open
setlocal
set "HERE=%~dp0"
set "HERE=%HERE:~0,-1%"
set "WSLDIR="
for /f "usebackq delims=" %%P in (`wsl.exe -e wslpath -a "%HERE%"`) do set "WSLDIR=%%P"
if not defined WSLDIR (
  echo Ubuntu ^(WSL^) did not answer. Open Ubuntu once from the Start menu, then double-click this file again.
  pause
  exit /b 1
)
title R. K. Medical Centre website
start "" /min cmd /c ""%~f0" :open"
wsl.exe --cd "%WSLDIR%" -e bash -lc "export NVM_DIR=$HOME/.nvm; [ -s $NVM_DIR/nvm.sh ] && . $NVM_DIR/nvm.sh; if [ ! -d node_modules ]; then echo 'Getting the website ready (first time only, a few minutes)...'; npm ci --no-audit --no-fund || exit 1; fi; npm run dev"
if errorlevel 1 pause
exit /b

:open
rem wait until the website answers (up to two minutes), then open it in the default browser
for /l %%i in (1,1,120) do (
  curl.exe -s -o nul http://localhost:4321/ && (start "" http://localhost:4321/ & exit /b 0)
  timeout /t 1 /nobreak >nul
)
start "" http://localhost:4321/
exit /b 0
