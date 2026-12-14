@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "%~dp0..\save-garage\SaveGarage\app\python\python.exe" (
  "%~dp0..\save-garage\SaveGarage\app\python\python.exe" "%~dp0server.py" --open
) else (
  python "%~dp0server.py" --open
)
