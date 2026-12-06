# `notes/` — Notes tab and sync

Status: implemented, untested on device. Part of the app shell (see [app.md](app.md)):
routes `#notes` (list) and `#note/<title>` (editor).

## Files

- `notes/notes.js` — list (open-task counts, preview), editor view, rename (= new note +
  tombstone for the old title), delete, Sync. Storage: `localStorage` key `seedNotes.v1`:
  `notes[title] = { text, base }` (`text: null` = deleted on the phone, a tombstone until
  synced; `base` = last synced version). The plan named IndexedDB; localStorage is what was
  built.
- `notes/editor.js` — the editor (see below).
- `notes/merge.js` — three-way merge per note (phone, base = last sync, device).
- `notes/merge.test.mjs` — tests: `node --test notes/merge.test.mjs`.
- `notes/index.html` — only a redirect to `../#notes`.

## Sync and merge

Notes are `/Notes/<title>.md` on the device, transferred with `ble.js` via the shared
`sticky` connection. Rules follow the table in `../sdk/dev-notes/plans/notes-md.md`:

- The device only ticks/unticks, so its changes against the base are taken as tick changes.
  A task is matched by its text (after the box) plus its occurrence index among identical
  texts, outside code fences — the same rule as `../app-notes` `md_find_task`.
- Phone text wins on a clash; a tick on a line the phone deleted is dropped.
- Deletions on the phone are kept as tombstones and propagated to the device.
- If the phone has no notes, Sync restores them from the device.

## Editor (`notes/editor.js`)

Toast UI Editor only (3.2.2, vendored in `vendor/toastui/`, see `vendor/README.md`); the
editor choice is settled (EasyMDE and ink-mde were removed).

- `mountEditor(el, text, onChange) -> { getText(), destroy() }`, loaded lazily.
- Dark mode: loads `vendor/toastui/toastui-editor-dark.css` and follows
  `prefers-color-scheme` live by toggling the class `toastui-editor-dark`.
