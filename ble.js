// Connection to the Sticky over Web Bluetooth, and the file protocol on top of it.
// Device side: os/src/seed/SeedBle.cpp (link) and os/src/seed/BleFiles.cpp (file protocol).
"use strict";

export const SVC = "440c0001-2ed4-473d-a590-53555a93e889";
const RX = "440c0002-2ed4-473d-a590-53555a93e889";
const TX = "440c0003-2ed4-473d-a590-53555a93e889";

export const STATUS = ["ok", "not found", "already exists", "not allowed (protected or open book)",
  "storage error", "busy", "cancelled", "bad request"];
const CHUNK = 180;          // write payload; fits the MTU iPhones and Chrome negotiate
const WINDOW = 16 * 1024;   // unconfirmed bytes in flight, both directions
const ACK_STEP = 8 * 1024;

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes, c = 0xFFFFFFFF) {
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return c;  // finish with (c ^ 0xFFFFFFFF) >>> 0
}
const crcDone = (c) => (c ^ 0xFFFFFFFF) >>> 0;

// Bluefy sometimes rejects with a bare number instead of an Error.
export function describe(e) {
  if (e instanceof Error) return e.message || e.name;
  try { return JSON.stringify(e); } catch { return String(e); }
}

export class DeviceError extends Error {
  constructor(what, status) { super(`${what}: ${STATUS[status] || "error " + status}`); this.status = status; }
}

const enc = new TextEncoder(), dec = new TextDecoder();
const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };
const u16 = (v) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

export class Sticky extends EventTarget {
  device = null; rx = null; tx = null;
  #nextId = 0;
  #waiters = new Map();  // reply type -> [{id, resolve, reject, timer}]
  #listeners = new Set(); // raw frame listeners (transfers)
  #userDisconnect = false;
  #queue = Promise.resolve();  // one request at a time

  get connected() { return !!(this.device && this.device.gatt.connected && this.rx); }

  async pick() {
    this.device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC] }] });
    this.#watch();
    await this.#setup();
  }

  // A device this site was allowed before: connect without the picker (where supported).
  async reconnectKnown() {
    if (!navigator.bluetooth?.getDevices) return false;
    const list = await navigator.bluetooth.getDevices();
    const dev = list.find(d => (d.name || "").startsWith("Sticky")) || list[0];
    if (!dev) return false;
    this.device = dev;
    this.#watch();
    for (let i = 0; i < 4; i++) {
      try { await this.#setup(); return true; } catch { await new Promise(r => setTimeout(r, 800 * (i + 1))); }
    }
    return false;
  }

  disconnect() { if (this.device) { this.#userDisconnect = true; this.device.gatt.disconnect(); } }

  #watch() {
    if (this.device._stickyWatched) return;
    this.device._stickyWatched = true;
    this.device.addEventListener("gattserverdisconnected", async () => {
      this.rx = null;
      for (const list of this.#waiters.values()) for (const w of list) { clearTimeout(w.timer); w.reject(new Error("disconnected")); }
      this.#waiters.clear();
      for (const l of this.#listeners) l(null);
      this.dispatchEvent(new Event("change"));
      if (this.#userDisconnect) { this.#userDisconnect = false; return; }
      for (let i = 1; i <= 5; i++) {
        await new Promise(r => setTimeout(r, 600 * i));
        try { await this.#setup(); return; } catch {}
      }
    });
  }

  async #setup() {
    const server = await this.device.gatt.connect();
    const svc = await server.getPrimaryService(SVC);
    this.rx = await svc.getCharacteristic(RX);
    this.tx = await svc.getCharacteristic(TX);
    await this.tx.startNotifications();
    this.tx.removeEventListener("characteristicvaluechanged", this.#onNotify);
    this.tx.addEventListener("characteristicvaluechanged", this.#onNotify);
    this.info = dec.decode(await this.tx.readValue());
    this.dispatchEvent(new Event("change"));
  }

  #onNotify = (ev) => {
    const v = new Uint8Array(ev.target.value.buffer.slice(0));
    for (const l of this.#listeners) l(v);
    const list = this.#waiters.get(v[0]);
    if (!list) return;
    const i = list.findIndex(w => w.id === undefined || w.id === v[1]);
    if (i < 0) return;
    const [w] = list.splice(i, 1);
    clearTimeout(w.timer);
    w.resolve(v);
  };

  #wait(type, id, ms = 15000) {
    return new Promise((resolve, reject) => {
      const w = { id, resolve, reject };
      w.timer = setTimeout(() => {
        const list = this.#waiters.get(type) || [];
        const i = list.indexOf(w); if (i >= 0) list.splice(i, 1);
        reject(new Error("the Sticky did not answer"));
      }, ms);
      if (!this.#waiters.has(type)) this.#waiters.set(type, []);
      this.#waiters.get(type).push(w);
    });
  }

  #serial(fn) {
    const run = this.#queue.then(fn, fn);
    this.#queue = run.catch(() => {});
    return run;
  }

  // The reply is type | 0x80, except where the device protocol says otherwise (replyType).
  async #request(type, body, ms, replyType = type | 0x80) {
    if (!this.connected) throw new Error("not connected");
    const id = this.#nextId = (this.#nextId % 255) + 1;
    const reply = this.#wait(replyType, id, ms);
    await this.rx.writeValueWithResponse(cat(new Uint8Array([type, id]), body));
    return reply;
  }

  async #simple(what, type, body) {
    const r = await this.#request(type, body);
    if (r[2] !== 0) throw new DeviceError(what, r[2]);
  }

  // [{name, dir, size}] of a folder
  list(path) {
    return this.#serial(async () => {
      const out = [];
      for (let first = 0; ;) {
        const r = await this.#request(0x10, cat(u16(first), enc.encode(path)));
        if (r[2] !== 0) throw new DeviceError("list", r[2]);
        const dv = new DataView(r.buffer);
        const total = dv.getUint16(3, true), n = r[7];
        let pos = 8;
        for (let k = 0; k < n; k++) {
          const dir = r[pos] === 1, size = dv.getUint32(pos + 1, true), len = r[pos + 5];
          out.push({ name: dec.decode(r.subarray(pos + 6, pos + 6 + len)), dir, size });
          pos += 6 + len;
        }
        first += n;
        if (first >= total || n === 0) return out;
      }
    });
  }

  mkdir(path) { return this.#serial(() => this.#simple("new folder", 0x11, enc.encode(path))); }
  remove(path, recursive) { return this.#serial(() => this.#simple("delete", 0x12, cat(new Uint8Array([recursive ? 1 : 0]), enc.encode(path)))); }
  move(from, to) { return this.#serial(() => this.#simple("move", 0x13, cat(enc.encode(from), new Uint8Array([0]), enc.encode(to)))); }

  // Joins the Sticky's saved Wi-Fi and starts its web file manager; returns its address.
  wifi() {
    return this.#serial(async () => {
      const r = await this.#request(0x18, new Uint8Array(0), 60000);
      if (r[2] !== 0) throw new DeviceError("Wi-Fi", r[2]);
      return dec.decode(r.subarray(3));
    });
  }

  cancel() { if (this.connected) this.rx.writeValueWithoutResponse(new Uint8Array([0x17])).catch(() => {}); }

  // data: Uint8Array. onProgress(doneBytes, totalBytes)
  upload(data, path, onProgress) {
    return this.#serial(async () => {
      const r = await this.#request(0x14, cat(u32(data.length), enc.encode(path)));
      if (r[2] !== 0) throw new DeviceError("upload", r[2]);
      let confirmed = 0, failed = null, wake = null;
      const listener = (v) => {
        if (v === null) failed = new Error("disconnected");
        else if (v[0] === 0x95) confirmed = new DataView(v.buffer).getUint32(1, true);
        else if (v[0] === 0x96 && v[2] !== 0) failed = new DeviceError("upload", v[2]);
        else return;
        if (wake) { const w = wake; wake = null; w(); }
      };
      this.#listeners.add(listener);
      try {
        const done = this.#wait(0x96, undefined, 60000 + data.length / 50);
        done.catch(() => {});
        let crc = 0xFFFFFFFF;
        for (let sent = 0; sent < data.length;) {
          if (failed) throw failed;
          if (sent - confirmed >= WINDOW) {
            await new Promise((res) => { wake = res; setTimeout(res, 3000); });
            continue;
          }
          const part = data.subarray(sent, sent + CHUNK);
          crc = crc32(part, crc);
          await this.rx.writeValueWithoutResponse(cat(new Uint8Array([0x1A]), part));
          sent += part.length;
          onProgress?.(sent, data.length);
        }
        await this.rx.writeValueWithResponse(cat(new Uint8Array([0x1B]), u32(crcDone(crc))));
        const end = await done;
        if (end[2] !== 0) throw new DeviceError("upload", end[2]);
      } finally {
        this.#listeners.delete(listener);
      }
    });
  }

  // Returns a Uint8Array. onProgress(doneBytes, totalBytes)
  download(path, onProgress) {
    return this.#serial(async () => {
      let buf = null, got = 0, lastAck = 0, crc = 0xFFFFFFFF, result = null, fail = null, wake = null;
      const listener = (v) => {
        if (v === null) fail = new Error("disconnected");
        else if (v[0] === 0x97 && buf) {
          const off = new DataView(v.buffer).getUint32(1, true);
          const part = v.subarray(5);
          if (off !== got) { fail = new Error("lost data"); }
          else {
            buf.set(part, got); got += part.length; crc = crc32(part, crc);
            onProgress?.(got, buf.length);
            if (got - lastAck >= ACK_STEP) {
              lastAck = got;
              this.rx.writeValueWithoutResponse(cat(new Uint8Array([0x16]), u32(got))).catch(() => {});
            }
          }
        } else if (v[0] === 0x98) result = v;
        else return;
        if (wake) { const w = wake; wake = null; w(); }
      };
      this.#listeners.add(listener);
      try {
        // GET answers with 0x9B: 0x95 is the upload progress report
        const r = await this.#request(0x15, enc.encode(path), undefined, 0x9B);
        if (r[2] !== 0) throw new DeviceError("download", r[2]);
        buf = new Uint8Array(new DataView(r.buffer).getUint32(3, true));
        while (!result) {
          if (fail) throw fail;
          const before = got;
          await new Promise((res) => { wake = res; setTimeout(res, 20000); });
          if (!result && !fail && got === before) throw new Error("the Sticky stopped sending");
        }
        if (result[2] !== 0) throw new DeviceError("download", result[2]);
        if (got !== buf.length || new DataView(result.buffer).getUint32(3, true) !== crcDone(crc)) {
          throw new Error("download damaged, please try again");
        }
        return buf;
      } finally {
        this.#listeners.delete(listener);
      }
    });
  }
}
