// App core: the one Bluetooth connection all tabs share, tab routing, icons and small UI helpers
// (dialogs, progress sheet, toast). Views live in notes/, files/ and device/ and are wired up in main.js.
"use strict";
import { Sticky, describe } from "./ble.js";

export { describe };
export const $ = (id) => document.getElementById(id);
export const sticky = new Sticky();

// ---- icons (inline, so the app works offline) ----

const P = {
  notes: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2h8.4A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
  file: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
  sticky: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8.5 6.5h7M8.5 10h7M8.5 13.5h4"/><circle cx="12" cy="18" r=".6"/>',
  sync: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  newfolder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2h8.4A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><path d="M12 10v6M9 13h6"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.3a9.5 9.5 0 0 1 13 0M8.6 15.5a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19" r=".8"/>',
  bolt: '<path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z"/>',
  flask: '<path d="M9.5 3h5M10 3v6l-5.5 9.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3M7.5 15h9"/>',
  bt: '<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9"/>',
};
export function icon(name, cls = "") {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;
}
export function fillIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) {
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon, el.dataset.iconClass || ""));
    el.removeAttribute("data-icon");
  }
}

// ---- connection ----

export const bluetooth = !!navigator.bluetooth?.requestDevice;
export const conn = new EventTarget();
conn.state = bluetooth ? "off" : "unsupported"; // unsupported | off | connecting | on
const setState = (s) => { if (conn.state !== s) { conn.state = s; conn.dispatchEvent(new Event("change")); } };
sticky.addEventListener("change", () => setState(sticky.connected ? "on" : "off"));

// Silent: a device this site was allowed before, where the browser supports that (Chrome).
export async function reconnectQuietly() {
  if (!bluetooth || sticky.connected) return sticky.connected;
  setState("connecting");
  try { await sticky.reconnectKnown(); } catch {}
  setState(sticky.connected ? "on" : "off");
  return sticky.connected;
}

// Needs a tap: opens the browser's device picker straight away (the tap only counts for a few seconds).
export async function connect() {
  if (!bluetooth) throw new Error("this browser has no Bluetooth – on iPhone use Bluefy, on Android Chrome");
  if (sticky.connected) return;
  setState("connecting");
  try { await sticky.pick(); }
  finally { setState(sticky.connected ? "on" : "off"); }
}

export const deviceName = () => sticky.device?.name || "Sticky";

// ---- routing ----
// #notes, #notes/<title> (editor), #files, #sticky. Back on the phone closes the editor.

const views = {};
let active = null;
export function registerView(name, view) { views[name] = view; }
export function go(hash, replace = false) {
  if (replace) history.replaceState(null, "", "#" + hash);
  else if (location.hash.slice(1) !== hash) history.pushState(null, "", "#" + hash);
  route();
}
export function route() {
  const raw = location.hash.slice(1) || "notes";
  const slash = raw.indexOf("/");
  const name = views[slash < 0 ? raw : raw.slice(0, slash)] ? (slash < 0 ? raw : raw.slice(0, slash)) : "notes";
  const param = slash < 0 ? null : decodeURIComponent(raw.slice(slash + 1));
  if (active && active !== name) views[active].hide?.();
  for (const [n, v] of Object.entries(views)) v.el.hidden = n !== name;
  for (const a of document.querySelectorAll(".tabbar a")) a.classList.toggle("on", a.dataset.tab === name);
  active = name;
  views[name].show?.(param);
  if (!param) window.scrollTo(0, 0);
}
window.addEventListener("popstate", route);

// ---- dialogs ----

function dialog(build) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    let value = null;
    const done = (v) => { value = v; d.close(); };
    build(d, done);
    d.addEventListener("close", () => { d.remove(); resolve(value); });
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // tap outside
    document.body.append(d);
    d.showModal();
  });
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const ui = {
  confirm(title, text, { ok = "OK", danger = false } = {}) {
    return dialog((d, done) => {
      d.innerHTML = `<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}<div class="actions">` +
        `<button data-v="0">Cancel</button><button data-v="1" class="${danger ? "primary danger-fill" : "primary"}">${esc(ok)}</button></div>`;
      if (danger) d.querySelector('[data-v="1"]').style.background = "var(--danger)";
      d.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => done(b.dataset.v === "1")));
    }).then((v) => v === true);
  },
  prompt(title, value = "", { ok = "OK", select = "name" } = {}) {
    return dialog((d, done) => {
      d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><input type="text" autocomplete="off">` +
        `<div class="actions"><button type="button" data-v="0">Cancel</button><button class="primary">${esc(ok)}</button></div></form>`;
      const input = d.querySelector("input");
      input.value = value;
      d.querySelector("form").onsubmit = (e) => { e.preventDefault(); done(input.value.trim()); };
      d.querySelector('[data-v="0"]').onclick = () => done(null);
      setTimeout(() => {
        input.focus();
        const dot = value.lastIndexOf(".");
        input.setSelectionRange(0, select === "name" && dot > 0 ? dot : value.length);
      }, 50);
    });
  },
  // items: [{label, value, icon?, danger?}] -> value or null
  menu(title, items) {
    return dialog((d, done) => {
      d.innerHTML = `<h3>${esc(title)}</h3><div class="menu"></div>`;
      for (const it of items) {
        const b = document.createElement("button");
        b.innerHTML = (it.icon ? icon(it.icon) : "") + esc(it.label);
        if (it.danger) b.className = "danger";
        b.onclick = () => done(it.value);
        d.querySelector(".menu").append(b);
      }
      const c = document.createElement("button");
      c.textContent = "Cancel";
      c.style.marginTop = ".4rem";
      c.onclick = () => done(null);
      d.querySelector(".menu").append(c);
    });
  },
  dialog,
  toast(text, err = false) {
    document.querySelectorAll(".toast").forEach((x) => x.remove());
    const t = document.createElement("div");
    t.className = "toast" + (err ? " err" : "");
    t.textContent = text;
    document.body.append(t);
    setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 300); }, err ? 4500 : 2500);
  },
  // A sheet above the tab bar: {update(done, total, label?), close()}. Cancel stops the running transfer.
  progress(label, { cancel = true } = {}) {
    const s = document.createElement("div");
    s.className = "sheet";
    s.innerHTML = `<div class="label"></div><div class="bar"><div></div></div>` +
      (cancel ? `<div class="row"><button>Cancel</button></div>` : "");
    s.querySelector(".label").textContent = label;
    if (cancel) s.querySelector("button").onclick = () => sticky.cancel();
    document.body.append(s);
    const fmt = (n) => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
    return {
      update(done, total, l = label) {
        label = l;
        s.querySelector(".label").textContent = total ? `${l} – ${fmt(done)} of ${fmt(total)}` : l;
        s.querySelector(".bar div").style.width = total ? (100 * done / total).toFixed(1) + "%" : "0";
      },
      close() { s.remove(); },
    };
  },
};

export const fmtSize = (n) => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
