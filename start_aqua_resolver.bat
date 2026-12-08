@echo off
cd /d "%~dp0"
echo Starting Aqua Resolver on http://127.0.0.1:5000 ...
start "Aqua Resolver Server" cmd /k .venv\Scripts\python.exe app.py
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:5000"
