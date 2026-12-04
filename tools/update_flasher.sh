#!/usr/bin/env bash
# Copies the current OS build and app images into flash/ and writes the
# ESP Web Tools manifest. Run after `pio run -e sticky` in ../os and
# `make` in each app (and pack the slot images, see below).
#
# Usage: tools/update_flasher.sh
# Apps: every file ../<repo>/build/*.slot<N>.sapp (made by `make` + pack_app.py,
# e.g. `make build/hello.slot0.sapp`) is installed into slot N.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
SEED="$(cd "$HERE/.." && pwd)"
OS="$SEED/os"
BUILD="$OS/.pio/build/sticky"
OUT="$HERE/flash/fw"
BOOT_APP0="$HOME/.platformio/packages/framework-arduinoespressif32/tools/partitions/boot_app0.bin"

for f in "$BUILD/bootloader.bin" "$BUILD/partitions.bin" "$BUILD/firmware.bin" "$BOOT_APP0"; do
  [ -f "$f" ] || { echo "missing: $f" >&2; exit 1; }
done

mkdir -p "$OUT/apps"
find "$OUT" -type f -name '*.bin' -delete
find "$OUT/apps" -type f -name '*.sapp' -delete
cp "$BUILD/bootloader.bin" "$BUILD/partitions.bin" "$BUILD/firmware.bin" "$OUT/"
cp "$BOOT_APP0" "$OUT/boot_app0.bin"

VERSION="$(git -C "$OS" describe --always --dirty)"
PARTS='{"path": "fw/bootloader.bin", "offset": 0},
        {"path": "fw/partitions.bin", "offset": 32768},
        {"path": "fw/boot_app0.bin", "offset": 57344},
        {"path": "fw/firmware.bin", "offset": 65536}'

APPS=""
for sapp in "$SEED"/sdk/examples/*/build/*.slot*.sapp "$SEED"/app-*/build/*.slot*.sapp; do
  [ -f "$sapp" ] || continue
  name="$(basename "$sapp")"
  slot="$(echo "$name" | sed -E 's/.*\.slot([0-9]+)\.sapp$/\1/')"
  cp "$sapp" "$OUT/apps/$name"
  offset=$((0x1000000 + slot * 0x100000))
  PARTS="$PARTS,
        {\"path\": \"fw/apps/$name\", \"offset\": $offset}"
  APPS="$APPS $name"
done

cat > "$HERE/flash/manifest.json" <<EOF
{
  "name": "Seed OS for reTerminal Sticky",
  "version": "$VERSION",
  "new_install_prompt_erase": false,
  "builds": [
    {
      "chipFamily": "ESP32-S3",
      "parts": [
        $PARTS
      ]
    }
  ]
}
EOF
echo "flasher updated: OS $VERSION, apps:${APPS:- none}"
