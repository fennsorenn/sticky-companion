// Files tab: browse the Sticky's SD card over Bluetooth; upload, download, new folder, rename, move, delete.
"use strict";
import { $, sticky, conn, connect, registerView, ui, describe, icon, fmtSize, deviceName } from "../app.js";

let cwd = "/";
let busy = false;
let shown = false;

const join = (dir, name) => (dir === "/" ? "" : dir) + "/" + name;
const parent = (p) => p.lastIndexOf("/") <= 0 ? "/" : p.slice(0, p.lastIndexOf("/"));
const byName = (a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
const kind = (it) => it.dir ? "folder" : /\.(epub|xtc|txt)$/i.test(it.name) ? "book" : "file";

function renderState() {
  const on = conn.state === "on";
  $("fOffline").hidden = on;
  $("fOnline").hidden = !on;
  $("fNewFolder").disabled = $("fUpload").disabled = !on || busy;
  $("fConnect").disabled = conn.state === "connecting" || conn.state === "unsupported";
  $("fConnect").hidden = conn.state === "unsupported";
  $("fOfflineText").textContent = conn.state === "unsupported"
    ? "This browser has no Bluetooth. On iPhone open the app in Bluefy, on Android use Chrome."
    : conn.state === "connecting" ? "Connecting to your Sticky…"
    : "Connect your Sticky to see the files on its SD card.";
}
conn.addEventListener("change", () => { renderState(); if (shown && conn.state === "on") refresh(); });

function crumbs() {
  const el = $("crumbs");
  el.textContent = "";
  const add = (label, path) => {
    const a = document.createElement("a");
    a.textContent = label;
    a.onclick = () => go(path);
    el.append(a);
  };
  add("SD card", "/");
  let p = "";
  for (const part of cwd.split("/").filter(Boolean)) {
    p += "/" + part;
    const s = document.createElement("span");
    s.textContent = "›";
    el.append(s);
    add(part, p);
  }
}

async function go(path) { cwd = path; await refresh(); }

async function refresh() {
  crumbs();
  renderState();
  if (!sticky.connected) return;
  try {
    const items = (await sticky.list(cwd)).sort(byName);
    const ul = $("fList");
    ul.textContent = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.innerHTML = icon(kind(it), "ic") + `<div class="main"><div class="name"></div><div class="sub"></div></div>` +
        (it.dir ? icon("chev", "chev") : `<button class="icon more" title="More">${icon("more")}</button>`);
      li.querySelector(".name").textContent = it.name;
      li.querySelector(".sub").textContent = it.dir ? "" : fmtSize(it.size);
      if (it.dir) li.querySelector(".sub").remove();
      li.onclick = () => it.dir ? go(join(cwd, it.name)) : itemMenu(it);
      if (it.dir) li.oncontextmenu = (e) => { e.preventDefault(); itemMenu(it); };
      // long press on a folder opens its menu
      let t = null;
      li.addEventListener("touchstart", () => { if (it.dir) t = setTimeout(() => { t = "fired"; itemMenu(it); }, 550); }, { passive: true });
      li.addEventListener("touchend", (e) => { if (t === "fired") e.preventDefault(); clearTimeout(t); t = null; });
      li.addEventListener("touchmove", () => { clearTimeout(t); t = null; }, { passive: true });
      ul.append(li);
    }
    ul.hidden = !items.length;
    $("fEmpty").hidden = items.length > 0;
  } catch (e) {
    ui.toast("Could not read the folder: " + describe(e), true);
    if (cwd !== "/" && e.status === 1) go("/");
  }
}

async function act(done, fn) {
  if (busy) return;
  busy = true; renderState();
  try { await fn(); if (done) ui.toast(done); }
  catch (e) { if (!/cancel/i.test(describe(e))) ui.toast(describe(e), true); else ui.toast("Cancelled"); }
  finally { busy = false; renderState(); await refresh(); }
}

async function itemMenu(it) {
  const path = join(cwd, it.name);
  const choice = await ui.menu(it.name, [
    ...(it.dir ? [] : [{ label: "Download", value: "download", icon: "download" }]),
    { label: "Rename", value: "rename", icon: "edit" },
    { label: "Move to folder…", value: "move", icon: "folder" },
    { label: "Delete", value: "delete", icon: "trash", danger: true },
  ]);
  if (choice === "rename") {
    const name = await ui.prompt("Rename", it.name, { ok: "Rename" });
    if (!name || name === it.name) return;
    if (name.includes("/")) return ui.toast("A name cannot contain /", true);
    act(`Renamed to ${name}`, () => sticky.move(path, join(cwd, name)));
  } else if (choice === "move") {
    const dest = await pickFolder(cwd, path);
    if (dest === null || dest === cwd) return;
    act(`Moved to ${dest === "/" ? "SD card" : dest}`, () => sticky.move(path, join(dest, it.name)));
  } else if (choice === "delete") {
    const ok = await ui.confirm(`Delete “${it.name}”?`,
      it.dir ? "The folder and everything in it is deleted from the Sticky." : "The file is deleted from the Sticky.",
      { ok: "Delete", danger: true });
    if (ok) act(`Deleted ${it.name}`, () => sticky.remove(path, it.dir));
  } else if (choice === "download") {
    act(`Downloaded ${it.name}`, async () => {
      const p = ui.progress(`Downloading ${it.name}`);
      try {
        const data = await sticky.download(path, (d, t) => p.update(d, t));
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([data]));
        a.download = it.name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      } finally { p.close(); }
    });
  }
}

// Folder chooser for "Move": resolves to a folder path, or null.
function pickFolder(start, moving) {
  return ui.dialog((d, done) => {
    let at = start;
    d.innerHTML = `<h3>Move to <span class="where"></span></h3><ul class="list"></ul>` +
      `<div class="actions"><button data-a="up">Up</button><span style="flex:1"></span>` +
      `<button data-a="cancel">Cancel</button><button data-a="ok" class="primary">Move here</button></div>`;
    const ul = d.querySelector("ul");
    const show = async () => {
      d.querySelector(".where").textContent = at === "/" ? "SD card" : at;
      d.querySelector('[data-a="up"]').disabled = at === "/";
      ul.innerHTML = `<li class="muted">…</li>`;
      try {
        const dirs = (await sticky.list(at)).filter((i) => i.dir && join(at, i.name) !== moving).sort(byName);
        ul.textContent = "";
        for (const f of dirs) {
          const li = document.createElement("li");
          li.innerHTML = icon("folder", "ic") + `<div class="main"><div class="name"></div></div>` + icon("chev", "chev");
          li.querySelector(".name").textContent = f.name;
          li.onclick = () => { at = join(at, f.name); show(); };
          ul.append(li);
        }
        if (!dirs.length) ul.innerHTML = `<li class="muted">No folders here</li>`;
      } catch (e) { ul.textContent = describe(e); }
    };
    d.querySelector('[data-a="up"]').onclick = () => { at = parent(at); show(); };
    d.querySelector('[data-a="cancel"]').onclick = () => done(null);
    d.querySelector('[data-a="ok"]').onclick = () => done(at);
    show();
  });
}

$("fConnect").onclick = async () => {
  try { await connect(); ui.toast(`Connected to ${deviceName()}`); }
  catch (e) { if (!/cancel/i.test(describe(e))) ui.toast("Could not connect: " + describe(e), true); }
};
$("fNewFolder").onclick = async () => {
  const name = await ui.prompt("New folder", "", { ok: "Create" });
  if (!name) return;
  if (name.includes("/")) return ui.toast("A name cannot contain /", true);
  act(`Created ${name}`, () => sticky.mkdir(join(cwd, name)));
};
$("fUpload").onclick = () => $("fInput").click();
$("fInput").onchange = () => {
  const files = [...$("fInput").files];
  $("fInput").value = "";
  if (!files.length) return;
  act(files.length === 1 ? `Uploaded ${files[0].name}` : `Uploaded ${files.length} files`, async () => {
    const p = ui.progress("Uploading…");
    try {
      for (const [i, f] of files.entries()) {
        const data = new Uint8Array(await f.arrayBuffer());
        const label = files.length > 1 ? `${f.name} (${i + 1} of ${files.length})` : f.name;
        await sticky.upload(data, join(cwd, f.name), (d, t) => p.update(d, t, label));
      }
    } finally { p.close(); }
  });
};

registerView("files", {
  el: $("v-files"),
  show() { shown = true; refresh(); },
  hide() { shown = false; },
});
renderState();
crumbs();
