@echo off
echo Restarting Brave with Studio remote control enabled (port 9222)...
taskkill /IM brave.exe /F >nul 2>&1
timeout /t 2 /nobreak >nul
start "" "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" --remote-debugging-port=9222 --restore-last-session http://localhost:3456
