// node --test notes/
import { test } from "node:test";
import assert from "node:assert/strict";
import { tasks, tickChanges, applyTicks, mergeNote } from "./merge.js";

test("tasks: kinds, repeats, fences", () => {
  const t = tasks("- [ ] Milch\n* [x] Brot\n- [ ] Milch\n```\n- [ ] code\n```\n1. [ ] no\n-[ ] no\n  + [X] Käse  ");
  assert.deepEqual(t.map((x) => [x.content, x.checked, x.nth]),
    [["Milch", false, 0], ["Brot", true, 0], ["Milch", false, 1], ["Käse", true, 0]]);
});

test("tick on the Sticky + text edit on the phone keep both", () => {
  const base = "# Einkauf\n- [ ] Milch\n- [ ] Brot\n";
  const device = "# Einkauf\n- [x] Milch\n- [ ] Brot\n";
  const phone = "# Einkauf\n- [ ] Milch\n- [ ] Brot\n- [ ] Eier\n";
  const r = mergeNote(base, phone, device);
  assert.equal(r.result, "# Einkauf\n- [x] Milch\n- [ ] Brot\n- [ ] Eier\n");
  assert.equal(r.upload, true);
});

test("a tick survives the line moving on the phone, a tick on a deleted line is dropped", () => {
  const base = "- [ ] a\n- [ ] b\n- [ ] c";
  const device = "- [x] a\n- [ ] b\n- [x] c";
  const phone = "- [ ] b\n- [ ] a"; // c deleted, a moved
  assert.equal(mergeNote(base, phone, device).result, "- [ ] b\n- [x] a");
});

test("repeated item texts are told apart by position among equals", () => {
  const base = "- [ ] Milch\n- [ ] Milch";
  const device = "- [ ] Milch\n- [x] Milch";
  assert.deepEqual(tickChanges(base, device), [{ content: "Milch", nth: 1, checked: true }]);
  assert.equal(applyTicks("intro\n- [ ] Milch\n- [ ] Milch", tickChanges(base, device)), "intro\n- [ ] Milch\n- [x] Milch");
});

test("phone edit of an item text wins; the old item's tick is lost", () => {
  const base = "- [ ] Milch";
  const device = "- [x] Milch";
  const phone = "- [ ] Hafermilch";
  assert.equal(mergeNote(base, phone, device).result, "- [ ] Hafermilch");
});

test("table cases", () => {
  // unchanged
  assert.deepEqual(mergeNote("a", "a", "a"), { result: "a", upload: false, removeDevice: false });
  // phone changed only
  assert.deepEqual(mergeNote("a", "b", "a"), { result: "b", upload: true, removeDevice: false });
  // device changed only
  assert.deepEqual(mergeNote("a", "a", "c"), { result: "c", upload: false, removeDevice: false });
  // deleted on the phone
  assert.deepEqual(mergeNote("a", null, "x"), { result: null, upload: false, removeDevice: true });
  // new on the device / restore
  assert.deepEqual(mergeNote(null, null, "d"), { result: "d", upload: false, removeDevice: false });
  // new on the phone
  assert.deepEqual(mergeNote(null, "p", null), { result: "p", upload: true, removeDevice: false });
  // deleted on the device, unchanged on the phone
  assert.deepEqual(mergeNote("a", "a", null), { result: null, upload: false, removeDevice: false });
  // deleted on the device, changed on the phone: phone wins
  assert.deepEqual(mergeNote("a", "b", null), { result: "b", upload: true, removeDevice: false });
  // both new and different: phone wins
  assert.deepEqual(mergeNote(null, "p", "d"), { result: "p", upload: true, removeDevice: false });
});

test("applyTicks keeps the box style and the rest of the line", () => {
  assert.equal(applyTicks("  * [X] Käse vom **Hof**", [{ content: "Käse vom **Hof**", nth: 0, checked: false }]),
    "  * [ ] Käse vom **Hof**");
});
