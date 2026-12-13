@echo off
REM Genera dist\PingPongManager.exe (ejecutar en Windows con Python 3.10+ instalado)
python -m pip install -r requirements.txt pyinstaller
python -m PyInstaller --noconsole --onefile --clean --name PingPongManager --collect-all customtkinter app.py
echo.
echo Listo: dist\PingPongManager.exe
pause
