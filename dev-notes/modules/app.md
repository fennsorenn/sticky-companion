# App shell — `index.html`, `app.css`, `app.js`, `main.js`

Status: implemented. One single-page app with a bottom tab bar (Notes, Files, Sticky).

## Files

- `index.html` — shell: one `<section class="view">` per view (`v-notes`, `v-note`, `v-files`,
  `v-sticky`) and the bottom tab bar.
- `app.css` — shared design tokens, light/dark via `prefers-color-scheme`, lists, cards,
  dialogs, progress sheet, toast.
- `app.js` — core, imported by every view:
  - `sticky` — the single shared `new Sticky()` from `ble.js` (see [ble.md](ble.md)).
  - `conn` — `EventTarget` with state `unsupported | off | connecting | on`.
  - `reconnectQuietly()` — at startup, reconnects a previously granted device
    (`getDevices`, via `sticky.reconnectKnown()`).
  - `connect()` — opens the device picker immediately: the user tap only counts as a user
    gesture for a few seconds, so nothing may be awaited before it.
  - Routing: `registerView(name, { el, show(param), hide() })` and `go(hash)`.
  - Icons: inline SVG via `icon()` / `fillIcons()` (works offline).
  - UI helpers: `ui.confirm`, `ui.prompt`, `ui.menu`, `ui.dialog`, `ui.toast` (a new toast replaces the current one), `ui.progress`.
- `main.js` — imports the views, fills icons, starts routing, quiet reconnect, connection dot
  on the Sticky tab.
- `manifest.webmanifest`, `icons/` (`icon.svg`, 180/192/512 PNG) — home-screen install as
  "Sticky".

## Routes

| Hash | View |
|------|------|
| `#notes` | note list (`notes/notes.js`) |
| `#note/<title>` | note editor; Back closes it (`notes/notes.js`) |
| `#files` | file explorer (`files/files.js`) |
| `#sticky` | device tab (`device/device.js`) |

Pages outside the shell (`dev/ble-test.html`, `flash/index.html`) are linked under
Sticky > Advanced and carry a "‹ Sticky" back link.

## Adding a tab

1. Add a `<section class="view">` in `index.html`.
2. Add a module that calls `registerView(...)`.
3. Import it in `main.js`.
4. Add a link in the tab bar.
