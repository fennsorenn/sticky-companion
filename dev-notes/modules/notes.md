# `notes/` — notes page and sync

Status: implemented, untested on device. The editor to ship is not chosen yet (the user picks
among the three below; the page lets them switch).

## Files

- `notes/index.html` — list, editor, Sync button. Storage: `localStorage` key
  `seedNotes.v1`: `notes[title] = { text, base }` (`text: null` = deleted on the phone, a
  tombstone until synced; `base` = last synced version) plus the chosen editor. The plan
  named IndexedDB; localStorage is what was built.
- `notes/merge.js` — three-way merge per note (phone, base = last sync, device).
- `notes/merge.test.mjs` — tests: `node --test notes/merge.test.mjs`.
- `notes/editors.js` — editor adapters.

## Sync and merge

Notes are `/Notes/<title>.md` on the device, transferred with `ble.js`. Rules follow the
table in `../sdk/dev-notes/plans/notes-md.md`:

- The device only ticks/unticks, so its changes against the base are taken as tick changes.
  A task is matched by its text (after the box) plus its occurrence index among identical
  texts, outside code fences — the same rule as `../app-notes` `md_find_task`.
- Phone text wins on a clash; a tick on a line the phone deleted is dropped.
- Deletions on the phone are kept as tombstones and propagated to the device.
- If the phone has no notes, Sync restores them from the device.

## Editors (`notes/editors.js`)

Adapter: `EDITORS[id] = { label, about, async mount(el, text, onChange) -> { getText(), destroy() } }`.
Each editor's files are loaded only when picked. Vendored in `vendor/` (see `vendor/README.md`
for versions and rebuild steps):

| id | Package | Version |
|----|---------|---------|
| `toastui` | Toast UI Editor (default) | 3.2.2 |
| `easymde` | EasyMDE | 2.21.0 |
| `ink` | ink-mde | 0.34.0 |

To add an editor: vendor it under `vendor/<name>/`, add an entry to `EDITORS` in
`notes/editors.js` implementing the adapter; the page's picker lists it automatically.
