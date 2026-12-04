@echo off
cd /d "%~dp0"
if exist "%LOCALAPPDATA%\Programs\lumina\Lumina.exe" (
  start "" "%LOCALAPPDATA%\Programs\lumina\Lumina.exe"
) else if exist "release\win-unpacked\Lumina.exe" (
  start "" "release\win-unpacked\Lumina.exe"
) else (
  start "" "dist\win-unpacked\Lumina.exe"
)
