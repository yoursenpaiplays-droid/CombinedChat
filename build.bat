@echo off
setlocal
cd /d "%~dp0"
where cl.exe >nul 2>&1
if errorlevel 1 (
  echo Open the x64 Native Tools Command Prompt for Visual Studio, then run this file.
  exit /b 1
)
if /i not "%VSCMD_ARG_TGT_ARCH%"=="x64" (
  echo Use the x64 Native Tools Command Prompt, not the x86 prompt.
  exit /b 1
)
if not exist include\nlohmann mkdir include\nlohmann
if not exist include\httplib.h (
  echo Downloading cpp-httplib single header...
  curl.exe -fL --retry 2 --connect-timeout 15 --max-time 120 "https://raw.githubusercontent.com/yhirose/cpp-httplib/v0.18.7/httplib.h" -o include\httplib.tmp
  if errorlevel 1 goto download_failed
  move /y include\httplib.tmp include\httplib.h >nul
  if errorlevel 1 goto download_failed
)
if not exist include\nlohmann\json.hpp (
  echo Downloading nlohmann JSON single header...
  curl.exe -fL --retry 2 --connect-timeout 15 --max-time 120 "https://github.com/nlohmann/json/releases/download/v3.12.0/json.hpp" -o include\nlohmann\json.tmp
  if errorlevel 1 goto download_failed
  move /y include\nlohmann\json.tmp include\nlohmann\json.hpp >nul
  if errorlevel 1 goto download_failed
)
if not exist build mkdir build
echo Compiling RuvviChat Lite directly with MSVC - release only...
cl.exe /nologo /std:c++17 /EHsc /O2 /MT /utf-8 /DNDEBUG /DNOMINMAX /DWIN32_LEAN_AND_MEAN /D_WIN32_WINNT=0x0A00 /Iinclude /Fobuild\main.obj /Fe:RuvviChatLite.exe src\main.cpp /link winhttp.lib ws2_32.lib crypt32.lib
if errorlevel 1 (
  echo Compilation failed. Copy the first compiler error to troubleshoot.
  exit /b 1
)
if not exist config.json copy config.example.json config.json >nul
echo Build complete. Run start.bat.
exit /b 0
:download_failed
echo Header download failed. Check access to GitHub and retry build.bat.
exit /b 1
