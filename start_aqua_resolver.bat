@echo off
cd /d "%~dp0"
echo Starting Aqua Resolver on http://127.0.0.1:5000 ...
start "" "http://127.0.0.1:5000"
".venv\Scripts\python.exe" app.py
pause
