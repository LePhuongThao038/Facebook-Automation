@echo off
rem FB Desk Hub: man hinh tong cho moi profile tren may nay (chi quan sat).
cd /d "%~dp0"
start "" /min cmd /c "node --no-warnings hub\server.mjs"
timeout /t 2 >nul
where msedge >nul 2>nul && (start "" msedge --app=http://127.0.0.1:47840) || start "" http://127.0.0.1:47840
