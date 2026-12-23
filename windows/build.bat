@echo off
title Build HabitHell for Windows
cd /d "%~dp0"
rem Builds HabitHell.exe in the project folder with the .NET SDK, then starts it. "build.bat ci" only builds.
where dotnet >nul 2>nul
if errorlevel 1 (
  echo The .NET SDK was not found. Install version 9 or newer from https://dotnet.microsoft.com/download
  goto failed
)
dotnet publish HabitHell.csproj -c Release -o bin\out -v q -nologo
if errorlevel 1 goto failed
rem A running HabitHell would hold on to its file
if exist ..\HabitHell.exe ..\HabitHell.exe --quit
copy /y bin\out\HabitHell.exe ..\HabitHell.exe >nul
if errorlevel 1 goto failed
if /i "%~1"=="ci" exit /b 0
start "" "%~dp0..\HabitHell.exe"
exit /b 0
:failed
if /i "%~1"=="ci" exit /b 1
echo.
echo The build failed, see the messages above.
pause
exit /b 1
