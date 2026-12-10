@echo off
setlocal
echo ==========================================================
echo   WHITE X BROWSER - Android APK Local Builder (Windows)
echo ==========================================================
where gradle >nul 2>&1
if errorlevel 1 (
  echo [!] Gradle CLI not found on PATH.
  echo     Option 1: Open this folder in Android Studio - Build - Build APK(s^)
  echo     Option 2: Push to a free GitHub repo; .github/workflows/build-apk.yml builds the APK automatically!
  pause
  exit /b 1
)
call gradle assembleDebug --no-daemon
if errorlevel 1 (
  echo [!] Build failed. Check ANDROID_HOME and JDK 17.
  pause
  exit /b 1
)
echo [+] APK Ready: app\build\outputs\apk\debug\app-debug.apk
pause
