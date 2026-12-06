# Vendored code

Bundled so the app works offline (home-screen use) and needs no CDN.

| Folder | Package | Version | License | Built how |
|---|---|---|---|---|
| `toastui/` | `@toast-ui/editor` | 3.2.2 | MIT | esbuild ESM bundle of the package entry; `toastui-editor.css` and `theme/toastui-editor-dark.css` from `dist/` |

Its dependencies inside the bundle (ProseMirror, etc.) are MIT too.

Rebuild: `npm install --ignore-scripts @toast-ui/editor@3.2.2` in an empty folder, then
`esbuild entry.js --bundle --format=esm --minify --outfile=toastui.js` with `entry.js` re-exporting the default export.
