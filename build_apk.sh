#!/usr/bin/env bash
set -euo pipefail

# Compila la app de Android en APK (requiere Java 17+, Android SDK y Gradle 8+)
cd "$(dirname "$0")/android"
gradle assembleDebug

OUT_DIR="../dist"
mkdir -p "$OUT_DIR"
cp app/build/outputs/apk/debug/app-debug.apk "$OUT_DIR/PingPongManager.apk"
echo "Listo: dist/PingPongManager.apk"
