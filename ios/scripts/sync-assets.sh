#!/usr/bin/env bash
# Syncs dist/puzzle/ into ios/LittleBuilders/Resources/puzzle/ for native iPadOS builds.
# By default transcodes WAV voice lines to 64kbps AAC (.m4a) via macOS afconvert so the
# resulting IPA is ~70 MB instead of ~150 MB (source WAVs in dist/ remain untouched).
# Pass --keep-wav to bundle original WAV files directly.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
SRC_DIR="$ROOT_DIR/dist/puzzle"
DST_DIR="$ROOT_DIR/ios/LittleBuilders/Resources/puzzle"
ICON_DIR="$ROOT_DIR/ios/LittleBuilders/Assets.xcassets/AppIcon.appiconset"

AUDIO_MODE="m4a"
if [[ "${1:-}" == "--keep-wav" ]]; then
  AUDIO_MODE="wav"
fi

if [[ ! -f "$SRC_DIR/vehicles.json" ]]; then
  echo "Error: $SRC_DIR/vehicles.json not found. Run 'npm run build' first." >&2
  exit 1
fi

echo "==> Syncing puzzle assets ($AUDIO_MODE audio mode)..."
rm -rf "$DST_DIR"
mkdir -p "$DST_DIR"

# Copy everything except web-only runtime files (CSS/JS/modules) and raw WAV when transcoding
rsync -a \
  --exclude='*.css' \
  --exclude='*.mjs' \
  --exclude='*.js' \
  --exclude='modules/' \
  --exclude='icon*.png' \
  --exclude='audio/*.wav' \
  "$SRC_DIR/" "$DST_DIR/"

mkdir -p "$DST_DIR/audio"
if [[ "$AUDIO_MODE" == "m4a" ]] && command -v afconvert >/dev/null 2>&1; then
  echo "==> Transcoding WAV voice clips to 64kbps AAC (.m4a) using afconvert..."
  find "$SRC_DIR/audio" -maxdepth 1 -name '*.wav' -print0 | xargs -0 -n 1 -P 4 bash -c '
    src="$1"
    dst_dir="$2"
    base="$(basename "$src" .wav)"
    afconvert -f m4af -d aac -b 64000 "$src" "$dst_dir/$base.m4a"
  ' _ {} "$DST_DIR/audio"
else
  echo "==> Copying original WAV voice clips..."
  cp -a "$SRC_DIR/audio/"*.wav "$DST_DIR/audio/"
fi

# Generate opaque iPad/iPhone AppIcon PNGs from dist/puzzle/icon-512.png
ICON_SRC="$SRC_DIR/icon-512.png"
if [[ -f "$ICON_SRC" ]] && command -v swift >/dev/null 2>&1; then
  echo "==> Generating opaque AppIcon set from $ICON_SRC..."
  swift - "$ICON_SRC" "$ICON_DIR" <<'SWIFT'
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let srcURL = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])

guard let source = CGImageSourceCreateWithURL(srcURL as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    fputs("Failed to read icon source image\n", stderr)
    exit(1)
}

let sizes = [76, 120, 152, 167, 180, 1024]
let cs = CGColorSpaceCreateDeviceRGB()

for size in sizes {
    guard let ctx = CGContext(
        data: nil,
        width: size,
        height: size,
        bitsPerComponent: 8,
        bytesPerRow: size * 4,
        space: cs,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else {
        fputs("Failed to create CGContext for size \(size)\n", stderr)
        exit(1)
    }
    ctx.interpolationQuality = .high
    // Warm sky background matching web manifest theme_color (#c8ebff)
    ctx.setFillColor(red: 200.0/255.0, green: 235.0/255.0, blue: 255.0/255.0, alpha: 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size))

    guard let outImg = ctx.makeImage() else { exit(1) }
    let outURL = outDir.appendingPathComponent("icon-\(size).png")
    guard let dest = CGImageDestinationCreateWithURL(outURL as CFURL, "public.png" as CFString, 1, nil) else {
        exit(1)
    }
    CGImageDestinationAddImage(dest, outImg, nil)
    if !CGImageDestinationFinalize(dest) {
        fputs("Failed to write \(outURL.path)\n", stderr)
        exit(1)
    }
}
SWIFT
fi

echo "==> Synced resources size:"
du -sh "$DST_DIR"
