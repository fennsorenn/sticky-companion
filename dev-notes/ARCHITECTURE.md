# Architecture (companion)

One static single-page app (no build step, ES modules) served by GitHub Pages from branch
`feature/app-shell` for now. It talks to the Sticky over Web Bluetooth (Android: Chrome;
iPhone: Bluefy / BLE Link). Device side: `../os` (`src/seed/SeedBle.cpp`,
`src/seed/BleFiles.cpp`). Installable to the home screen as "Sticky"
(`manifest.webmanifest`, `icons/`). Public repo: no personal data.

## Modules

| Module | Status | Notes |
|--------|--------|-------|
| App shell (`index.html`, `app.css`, `app.js`, `main.js`) | implemented | Tabs Notes / Files / Sticky, hash routing, shared connection, UI helpers, light/dark. See [modules/app.md](modules/app.md). |
| `ble.js` (`Sticky` class) | implemented, untested on device | Shared Web Bluetooth client for the file protocol. See [modules/ble.md](modules/ble.md). |
| `notes/` (Notes tab + sync) | implemented, untested on device | Note list, Toast UI editor, Sync of `/Notes/*.md` with a three-way merge. See [modules/notes.md](modules/notes.md). Design: `../sdk/dev-notes/plans/notes-md.md`. |
| `files/` (Files tab) | implemented, untested on device | File explorer: browse the SD card, upload, new folder, rename/move, delete, download. Design: `../os/dev-notes/plans/ble-file-explorer.md`. |
| `device/` (Sticky tab) | implemented, untested on device | Connection status and info, connect/disconnect, Wi-Fi transfer hand-off (opens the Sticky's own `http://<ip>/app#back=<app URL>#sticky` page), Advanced links. |
| `dev/ble-test.html` (BLE test page) | implemented | Ping / test transfer / reconnect tests for the original BLE spike frames; own connection. Linked under Sticky > Advanced. |
| `flash/` (browser flasher) | implemented | ESP Web Tools flasher; `tools/update_flasher.sh` refreshes the firmware in `flash/fw`. Linked under Sticky > Advanced. |

`notes/index.html` and `files/index.html` are only redirects to `../#notes` / `../#files`.

## Key decisions

- One app with tabs instead of separate pages: one shared BLE connection (`sticky` in
  `app.js`), one design system.
- One BLE file protocol for everything (file explorer and notes sync); no per-app channel.
- Everything vendored / inline (Toast UI in `vendor/`, SVG icons inline in `app.js`) so the
  app works offline from the home screen; no CDN.
- Wi-Fi transfer leaves the app for a page the Sticky serves itself (`/app`, embedded in the
  firmware, see `../os/dev-notes/modules/wifi-files-page.md`): this app is https (Web
  Bluetooth needs it) and browsers block https pages from iframing or fetching the Sticky's
  plain-http server (mixed content). That page links back via `#back=<https URL>`.
