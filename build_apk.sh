#!/usr/bin/env bash
set -e
echo "Building WHITE IG AUTOMATION Debug APK..."
gradle assembleDebug --no-daemon
echo "APK Ready: app/build/outputs/apk/debug/app-debug.apk"
