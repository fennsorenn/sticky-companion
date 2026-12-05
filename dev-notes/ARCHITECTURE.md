# Architecture (companion)

Static web pages (no build step, ES modules) served by GitHub Pages from branch
`feature/notes` for now. They talk to the Sticky over Web Bluetooth (Android: Chrome; iPhone:
Bluefy / BLE Link). Device side: `../os` (`src/seed/SeedBle.cpp`, `src/seed/BleFiles.cpp`).
Public repo: no personal data.

## Modules

| Module | Status | Notes |
|--------|--------|-------|
| `ble.js` (`Sticky` class) | implemented, untested on device | Shared Web Bluetooth client for the file protocol. See [modules/ble.md](modules/ble.md). |
| `index.html` (BLE test page) | implemented | Ping / test transfer / reconnect tests for the original BLE spike frames. |
| `flash/` (browser flasher) | implemented | ESP Web Tools flasher; `tools/update_flasher.sh` refreshes the firmware in `flash/fw`. |
| `files/` (file explorer) | implemented, untested on device | Browse the SD card, upload, new folder, rename/move, delete, download, Wi-Fi hand-off. Design: `../os/dev-notes/plans/ble-file-explorer.md`. |
| `notes/` (notes + sync) | implemented, untested on device; editor choice open | Note list, Markdown editor, Sync of `/Notes/*.md` with a three-way merge. See [modules/notes.md](modules/notes.md). Design: `../sdk/dev-notes/plans/notes-md.md`. |

## Key decisions

- One BLE file protocol for everything (file explorer and notes sync); no per-app channel.
- Editors are vendored in `vendor/` (offline / home-screen use, no CDN) and lazy-loaded.
