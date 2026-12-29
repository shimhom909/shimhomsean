@echo off
if not exist "%~dp0Install.ps1" (
  echo Please extract the ZIP file first, then run this again.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1" -Uninstall
pause
