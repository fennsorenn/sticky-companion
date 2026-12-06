// Notes tab: the note list (#notes), the editor (#note/<title>) and Sync with /Notes on the Sticky.
// Notes are kept in localStorage with the copy last synced (base) for the three-way merge in merge.js.
"use strict";
import { $, sticky, connect, registerView, go, ui, describe, bluetooth, icon } from "../app.js";
import { mergeNote, tasks } from "./merge.js";
import { mountEditor } from "./editor.js";

const DIR = "/Notes";
const KEY = "seedNotes.v1";
const enc = new TextEncoder(), dec = new TextDecoder();

// notes: { [title]: { text: string|null (null = deleted here, not yet synced), base: string|null } }
const store = { notes: {}, lastSync: 0 };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
delete store.editor; // from the editor-comparison build
const save = () => localStorage.setItem(KEY, JSON.stringify(store));

function status(text, err = false) { $("notesStatus").textContent = text; $("notesStatus").className = "status" + (err ? " err" : ""); }
function idleStatus() {
  if (!bluetooth) status("Syncing needs Bluetooth: Bluefy on iPhone, Chrome on Android. Editing works here.");
  else if (store.lastSync) status(`Last synced ${new Date(store.lastSync).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`);
  else status("");
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const visible = () => Object.keys(store.notes).filter((n) => store.notes[n].text !== null).sort(collator.compare);
const route = (name) => "note/" + encodeURIComponent(name);

function renderList() {
  const ul = $("notesList");
  ul.textContent = "";
  const names = visible();
  for (const name of names) {
    const n = store.notes[name];
    const all = tasks(n.text), open = all.filter((t) => !t.checked).length;
    const preview = n.text.split("\n").map((l) => l.replace(/^\s*(#+|[-*+]\s+\[[ xX]\]|[-*+>]|\d+[.)])\s*/, "").trim())
      .find((l) => l && l !== name) || "";
    const li = document.createElement("li");
    li.innerHTML = `<div class="main"><div class="name"></div><div class="sub"></div></div>` +
      (n.text !== n.base ? `<span class="dot" title="Not synced yet"></span>` : "") + icon("chev", "chev");
    li.querySelector(".name").textContent = name;
    li.querySelector(".sub").textContent = all.length ? `${open} of ${all.length} open` + (preview ? ` · ${preview}` : "") : preview || "Empty";
    li.onclick = () => { fromList = true; go(route(name)); };
    ul.append(li);
  }
  ul.hidden = !names.length;
  $("notesEmpty").hidden = names.length > 0;
}

// ---- names ----

function checkName(name, except) {
  if (!name) return "A note needs a title.";
  if (/[\/\\:*?"<>|]/.test(name)) return 'A title cannot contain / \\ : * ? " < > |';
  if (name.startsWith(".")) return "A title cannot start with a dot.";
  if (enc.encode(name).length > 80) return "That title is too long.";
  const clash = Object.keys(store.notes).find((n) => n !== except && store.notes[n].text !== null &&
    n.localeCompare(name, undefined, { sensitivity: "accent" }) === 0);
  return clash ? `There is already a note called "${clash}".` : "";
}

// Removes a note here; a synced one is remembered as deleted until the next sync.
function dropLocal(name) {
  const n = store.notes[name];
  if (!n) return;
  if (n.base === null) delete store.notes[name];
  else n.text = null;
}

// ---- editor ----

let current = null, editor = null, saveTimer = null, fromList = false, opening = 0;

async function openNote(name) {
  if (current === name && editor) return;
  if (!store.notes[name] || store.notes[name].text === null) return go("notes", true);
  closeEditor();
  current = name;
  document.body.classList.add("editing");
  $("noteTitle").value = name;
  $("editor").textContent = "";
  const box = document.createElement("div");
  $("editor").append(box);
  const my = ++opening;
  try {
    const ed = await mountEditor(box, store.notes[name].text, () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, 400);
    });
    if (my !== opening) return ed.destroy(); // left the note while the editor loaded
    editor = ed;
  } catch (e) {
    $("editor").textContent = "The editor could not load: " + describe(e);
  }
}

function flush() {
  clearTimeout(saveTimer);
  if (!editor || current === null || !store.notes[current]) return;
  const text = editor.getText();
  if (text !== store.notes[current].text) { store.notes[current].text = text; save(); }
}

function closeEditor() {
  flush();
  opening++;
  try { editor?.destroy(); } catch {}
  editor = null;
  current = null;
  $("editor").textContent = "";
  document.body.classList.remove("editing");
}

async function rename() {
  if (current === null) return;
  const want = $("noteTitle").value.trim();
  if (want === current) return;
  const problem = checkName(want, current);
  if (problem) { $("noteTitle").value = current; return ui.toast(problem, true); }
  flush();
  const text = store.notes[current].text;
  dropLocal(current);
  // a rename is a new note plus a deleted one; the Sticky follows at the next sync
  store.notes[want] = { text, base: store.notes[want]?.base ?? null };
  current = want;
  save();
  history.replaceState(null, "", "#" + route(want));
}

function leave() {
  if (fromList) history.back();
  else go("notes", true);
}

$("noteBack").onclick = leave;
$("noteTitle").onchange = rename;
$("noteTitle").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };
$("noteDel").onclick = async () => {
  const name = current;
  const synced = store.notes[name]?.base !== null;
  if (!await ui.confirm(`Delete “${name}”?`, synced ? "It is also deleted on the Sticky at the next sync." : "",
    { ok: "Delete", danger: true })) return;
  closeEditor();
  dropLocal(name);
  save();
  leave();
  ui.toast("Note deleted");
};

$("newNote").onclick = () => {
  let name = "New note", i = 2;
  while (checkName(name)) name = `New note ${i++}`;
  store.notes[name] = { text: "- [ ] ", base: null };
  save();
  fromList = true;
  go(route(name));
  setTimeout(() => { $("noteTitle").focus(); $("noteTitle").select(); }, 50);
};

// ---- sync ----

let syncing = false;

async function sync() {
  if (syncing) return;
  syncing = true;
  $("syncBtn").disabled = true;
  $("syncBtn").animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: 900, iterations: Infinity });
  let up = 0, down = 0, removed = 0;
  try {
    if (!sticky.connected) { status("Connecting…"); await connect(); }
    status("Reading the notes on the Sticky…");
    try { await sticky.mkdir(DIR); } catch (e) { if (e.status !== 2) throw e; }
    const files = (await sticky.list(DIR)).filter((f) => !f.dir && /\.md$/i.test(f.name));
    const device = {};
    for (const [i, f] of files.entries()) {
      status(`Reading ${i + 1} of ${files.length}…`);
      device[f.name.slice(0, -3)] = dec.decode(await sticky.download(`${DIR}/${f.name}`));
    }
    const names = new Set([...Object.keys(store.notes), ...Object.keys(device)]);
    for (const name of names) {
      const local = store.notes[name];
      const r = mergeNote(local?.base ?? null, local ? local.text : null, device[name] ?? null);
      const path = `${DIR}/${name}.md`;
      if (r.upload) { status(`Sending “${name}”…`); await sticky.upload(enc.encode(r.result), path); up++; }
      if (r.removeDevice) { await sticky.remove(path, false); removed++; }
      if (r.result === null) delete store.notes[name];
      else {
        if (!local || r.result !== local.text) down++;
        store.notes[name] = { text: r.result, base: r.result };
      }
      save(); // after every note, so a broken connection loses nothing done so far
    }
    store.lastSync = Date.now();
    save();
    const parts = [up && `${up} sent`, down && `${down} updated`, removed && `${removed} deleted`].filter(Boolean);
    idleStatus();
    ui.toast(parts.length ? `Synced: ${parts.join(", ")}` : "Synced, nothing changed");
  } catch (e) {
    const msg = describe(e);
    if (/cancel/i.test(msg)) idleStatus();
    else status("Sync stopped: " + msg + ". Nothing is lost; try again.", true);
  } finally {
    syncing = false;
    $("syncBtn").disabled = false;
    $("syncBtn").getAnimations().forEach((a) => a.cancel());
    renderList();
  }
}
$("syncBtn").onclick = sync;

// ---- views ----

registerView("notes", { el: $("v-notes"), show() { renderList(); if (!syncing) idleStatus(); } });
registerView("note", {
  el: $("v-note"),
  show(name) { if (name === null) return go("notes", true); openNote(name); },
  hide() { rename(); closeEditor(); fromList = false; },
});

window.addEventListener("pagehide", flush);
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
