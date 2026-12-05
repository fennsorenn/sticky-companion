# Vendored editors

Bundled so the notes page works offline (home-screen use) and needs no CDN. All MIT licensed;
their dependencies inside the bundles (ProseMirror, CodeMirror 5/6, marked, Lezer) are MIT too.

| Folder | Package | Version | Built how |
|---|---|---|---|
| `toastui/` | `@toast-ui/editor` | 3.2.2 | esbuild ESM bundle of the package entry; CSS from `dist/` |
| `easymde/` | `easymde` | 2.21.0 | `dist/easymde.min.js/.css` as published (UMD, sets `window.EasyMDE`) |
| `ink-mde/` | `ink-mde` | 0.34.0 | esbuild ESM bundle exporting `ink`, `defineOptions` |

Rebuild: `npm install --ignore-scripts` the packages in an empty folder, then
`esbuild entry.js --bundle --format=esm --minify --outfile=...`.
