# `ble.js` — Web Bluetooth client

Status: implemented, untested on device. Protocol reference: `../os` `src/seed/BleFiles.cpp`
header comment (and `../os/dev-notes/modules/ble-files.md`).
The app uses one shared instance, `sticky` in `app.js` (see [app.md](app.md)); `dev/ble-test.html`
keeps its own connection.

- Exports: `SVC` (service UUID), `STATUS` (status byte texts), `crc32` (zlib), `describe(e)`,
  `DeviceError` (carries `.status`), and `class Sticky extends EventTarget`.
- `Sticky` methods: `pick()` (chooser), `reconnectKnown()` (reconnect a previously granted
  device after reload), `disconnect()`, `list(path)`, `mkdir(path)`,
  `remove(path, recursive)`, `move(from, to)`, `upload(data, path, onProgress)`,
  `download(path, onProgress)`, `wifi()` (Wi-Fi hand-off, returns the IP), `cancel()`.
- Requests are serialised (one at a time); uploads/downloads use the device's flow control
  (16 KB window, acks every 8 KB) and check CRC-32.

## Extending

New device request: add a method that builds the frame and goes through the private
`#serial` / `#request` helpers; add its status texts to `STATUS` if new codes appear.
