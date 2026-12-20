@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Start-Video.ps1" -Setup
if errorlevel 1 (
    echo FB Desk setup failed. See the error above.
    pause
    exit /b 1
)
pause