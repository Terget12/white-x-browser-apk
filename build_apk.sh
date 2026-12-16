#!/usr/bin/env bash
set -e
echo "Building WHITE IG AUTOMATION Debug APK..."
if [ -x "./gradlew" ]; then
  ./gradlew assembleDebug --no-daemon
elif command -v gradle >/dev/null 2>&1; then
  gradle assembleDebug --no-daemon
else
  echo "[!] Gradle CLI not found. Open this folder in Android Studio (Build -> Build APK(s)) or push to GitHub Actions."
  exit 1
fi
echo "APK Ready: app/build/outputs/apk/debug/app-debug.apk"
