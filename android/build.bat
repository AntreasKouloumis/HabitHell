@echo off
title Build HabitHell Mobile
cd /d "%~dp0"
rem Builds HabitHell.apk with the Java and SDK that come with Android Studio, then shows it in Explorer
if not defined JAVA_HOME set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not exist "%ANDROID_HOME%" (
  echo The Android SDK was not found. Install Android Studio first.
  goto failed
)
call "%~dp0gradlew.bat" --no-daemon --console=plain testDebugUnitTest assembleRelease
if errorlevel 1 goto failed
rem Moved, so there is only ever one app file
move /y app\build\outputs\apk\release\app-release.apk ..\HabitHell.apk >nul
if errorlevel 1 goto failed
if /i "%~1"=="ci" exit /b 0
explorer /select,"%~dp0..\HabitHell.apk"
exit /b 0
:failed
if /i "%~1"=="ci" exit /b 1
echo.
echo The build failed, see the messages above.
pause
exit /b 1
