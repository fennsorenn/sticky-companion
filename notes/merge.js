// Three-way merge of a note between the phone and the Sticky (see sdk dev-notes/plans/notes-md.md).
// The Sticky only ticks and unticks task items, so its changes against the last synced version
// (the base) are taken as tick changes. A task item is matched by its text (what follows the box)
// and, for repeated texts, by which repetition it is. The same rule the device uses
// (app-notes/src/md.c: md_find_task / md_task_occurrence).
"use strict";

const FENCE = /^ {0,3}(```|~~~)/;
const TASK = /^([ \t]*[-*+][ \t]+\[)([ xX])(\](?:[ \t]+|$))(.*?)[ \t\r]*$/;

// [{line, content, checked, nth}] for every task item outside code fences.
export function tasks(text) {
  const out = [];
  const seen = new Map();
  let fence = false;
  text.split("\n").forEach((raw, line) => {
    if (FENCE.test(raw)) { fence = !fence; return; }
    if (fence) return;
    const m = TASK.exec(raw);
    if (!m) return;
    const content = m[4];
    const nth = seen.get(content) || 0;
    seen.set(content, nth + 1);
    out.push({ line, content, checked: m[2] !== " ", nth });
  });
  return out;
}

const key = (t) => t.nth + "\u0000" + t.content;

// Items whose tick state differs between base and device: [{content, nth, checked}]
export function tickChanges(base, device) {
  const before = new Map(tasks(base).map((t) => [key(t), t.checked]));
  return tasks(device).filter((t) => before.has(key(t)) && before.get(key(t)) !== t.checked)
    .map(({ content, nth, checked }) => ({ content, nth, checked }));
}

// text with the given tick states applied; items it no longer has are skipped.
export function applyTicks(text, changes) {
  if (!changes.length) return text;
  const want = new Map(changes.map((c) => [key(c), c.checked]));
  const lines = text.split("\n");
  for (const t of tasks(text)) {
    if (!want.has(key(t)) || want.get(key(t)) === t.checked) continue;
    lines[t.line] = lines[t.line].replace(TASK, (_, a, box, b, rest) =>
      a + (want.get(key(t)) ? (box === " " ? "x" : box) : " ") + b + rest);
  }
  return lines.join("\n");
}

// One note. base/phone/device are texts, or null when absent (phone null + base set = deleted on
// the phone). Returns {result, upload, removeDevice}: result is the new text on both sides
// (null = the note is gone), upload says whether the device copy must be written.
export function mergeNote(base, phone, device) {
  if (phone === null && base !== null) return { result: null, upload: false, removeDevice: device !== null };
  if (device === null) {
    if (phone === null) return { result: null, upload: false, removeDevice: false };
    if (base !== null && phone === base) return { result: null, upload: false, removeDevice: false }; // deleted on the Sticky
    return { result: phone, upload: true, removeDevice: false };
  }
  if (phone === null) return { result: device, upload: false, removeDevice: false }; // new on the Sticky / restore
  if (phone === device) return { result: phone, upload: false, removeDevice: false };
  if (base === null) return { result: phone, upload: true, removeDevice: false }; // both new: phone wins
  if (device === base) return { result: phone, upload: true, removeDevice: false };
  if (phone === base) return { result: device, upload: false, removeDevice: false };
  const merged = applyTicks(phone, tickChanges(base, device));
  return { result: merged, upload: merged !== device, removeDevice: false };
}
