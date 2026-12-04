@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   Publicando nova versao do Lumina online
echo ============================================
call npm run release:patch
echo.
pause
