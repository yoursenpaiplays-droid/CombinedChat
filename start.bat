@echo off
cd /d "%~dp0"
if not exist config.json copy config.example.json config.json >nul
if not exist RuvviChatLite.exe (
  echo Build the project using build.bat from the x64 Native Tools Command Prompt first.
  pause
  exit /b 1
)
RuvviChatLite.exe
pause
