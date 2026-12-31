#!/usr/bin/env bash
# Builds an unsigned/ad-hoc signed IPA suitable for TrollStore on iPadOS 14.0+.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
IOS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BUILD_DIR="$IOS_DIR/build"
DERIVED_DIR="$BUILD_DIR/DerivedData"
PAYLOAD_DIR="$BUILD_DIR/Payload"
IPA_PATH="$BUILD_DIR/LittleBuilders.ipa"

cd "$IOS_DIR"

if ! command -v xcodegen >/dev/null 2>&1; then
  echo "Error: xcodegen not installed. Install with: brew install xcodegen" >&2
  exit 1
fi

echo "==> Generating Xcode project via XcodeGen..."
xcodegen generate

echo "==> Building Release iphoneos bundle (no Apple Developer certificate required)..."
rm -rf "$BUILD_DIR"
xcodebuild build \
  -project LittleBuilders.xcodeproj \
  -scheme LittleBuilders \
  -configuration Release \
  -sdk iphoneos \
  -derivedDataPath "$DERIVED_DIR" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  AD_HOC_CODE_SIGNING_ALLOWED=YES

APP_PATH="$DERIVED_DIR/Build/Products/Release-iphoneos/LittleBuilders.app"
if [[ ! -d "$APP_PATH" ]]; then
  echo "Error: Built app not found at $APP_PATH" >&2
  exit 1
fi

echo "==> Packaging Payload and ad-hoc signing for TrollStore..."
mkdir -p "$PAYLOAD_DIR"
cp -a "$APP_PATH" "$PAYLOAD_DIR/LittleBuilders.app"

# Apply clean ad-hoc signature so TrollStore recognizes and installs it cleanly
codesign --force --sign - --deep "$PAYLOAD_DIR/LittleBuilders.app"

(cd "$BUILD_DIR" && zip -qry "$IPA_PATH" Payload)

echo "==> Built IPA successfully:"
ls -lh "$IPA_PATH"
