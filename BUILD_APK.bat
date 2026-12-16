@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
echo ==========================================================
echo   WHITE X BROWSER - Android APK Local Builder (Windows)
echo ==========================================================
if not defined ANDROID_HOME if exist "%LOCALAPPDATA%\Android\Sdk" set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined JAVA_HOME if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if defined JAVA_HOME set "PATH=!JAVA_HOME!\bin;!PATH!"
set "GRADLE_CMD="
if exist "gradlew.bat" set "GRADLE_CMD=gradlew.bat"
if defined GRADLE_CMD goto :run_gradle
where gradle >nul 2>nul
if not errorlevel 1 set "GRADLE_CMD=gradle"
if defined GRADLE_CMD goto :run_gradle
for /d %%D in ("%USERPROFILE%\.gradle\wrapper\dists\gradle-8.7*") do for /d %%H in ("%%D\*") do if exist "%%H\gradle-8.7\bin\gradle.bat" set "GRADLE_CMD=%%H\gradle-8.7\bin\gradle.bat"
if defined GRADLE_CMD goto :run_gradle
echo [!] Gradle CLI not found on PATH.
echo     Option 1: Open this folder in Android Studio - Build - Build APKs
echo     Option 2: Use the 1-Click GitHub Cloud APK Builder in the app.
pause
exit /b 1
:run_gradle
call "!GRADLE_CMD!" assembleDebug --no-daemon
if errorlevel 1 goto :build_err
echo [+] APK Ready: app\build\outputs\apk\debug\app-debug.apk
pause
exit /b 0
:build_err
echo [!] Build failed. Check ANDROID_HOME and JDK 17.
pause
exit /b 1
