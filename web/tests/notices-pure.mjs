// Node-only checks of the notices' rules (src/lib/notices-rules.ts): when each notice shows, the words, the two command pairs and the order
// (the repair L10-R4). Plain asserts:   node tests/notices-pure.mjs     (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { badge, next, tells, toastDue, toastWords, watching, windowDue, windowTitle } from "../src/lib/notices-rules.ts";

const step = (m) => console.log("ok  ", m);
const u = (more = {}) => ({ enabled: true, current: "0.2.3", latest: "9.9.9", newer: true, url: "x", in_docker: false, dismissed: false, ...more });

// ---- when a notice shows
assert.equal(tells(u()), true);
for (const bad of [undefined, null, u({ enabled: false }), u({ newer: false }), u({ latest: "" }), { enabled: true }]) assert.equal(tells(bad), false, JSON.stringify(bad));
step("the badge needs enabled and newer; anything else is silent");
assert.equal(toastDue(u()), true);
assert.equal(toastDue(u({ dismissed: true })), false);
assert.equal(tells(u({ dismissed: true })), true);
assert.equal(toastDue(u({ newer: false })), false);
step("the toast is once per version; the badge stays after it");
const d = (releases) => ({ enabled: true, version: "0.2.3", releases });
const rel = (version) => ({ version, date: "", intro: "", sections: [] });
assert.equal(windowDue(d([rel("0.2.3")])), true);
assert.equal(windowDue(d([])), false);
assert.equal(windowDue({ ...d([rel("0.2.3")]), enabled: false }), false);
assert.equal(windowDue(undefined), false);
step("the window needs notes and the switch on");

// ---- the words
assert.deepEqual(badge(u()), { text: "v9.9.9 available", title: "FlowlyStack v9.9.9 is available" });
const w = toastWords(u());
assert.deepEqual([w.message, w.hint, w.lines, w.action, w.ms], ["Update available: FlowlyStack 9.9.9 (you have 0.2.3).", "In a terminal, in the FlowlyStack folder, run", ["git pull", "./run.sh"], "What's new", 30000]);
const k = toastWords(u({ in_docker: true }));
assert.deepEqual([k.hint, k.lines], ["In a terminal, in your install folder, run", ["docker compose pull", "docker compose up -d"]]);
assert.equal(windowTitle(d([rel("0.2.3"), rel("0.2.2")])), "What's new in FlowlyStack 0.2.3");
step("the words and the commands are today's (source and Docker)");

// ---- the order
const s = (more = {}) => ({ ready: true, window: false, windowShown: false, windowGone: false, toast: false, toastShown: false, dialogOpen: false, ...more });
assert.equal(next(s({ ready: false, window: true, toast: true })), "wait");
assert.equal(next(s()), "done");
assert.equal(next(s({ toast: true })), "toast");
assert.equal(next(s({ window: true, toast: true })), "window");
assert.equal(next(s({ window: true, toast: true, windowShown: true })), "wait");   // L10-R4: the toast does not start under the window
assert.equal(next(s({ window: true, toast: true, windowShown: true, windowGone: true })), "toast");
assert.equal(next(s({ window: true, toast: true, windowShown: true, windowGone: true, toastShown: true })), "done");
assert.equal(next(s({ window: true, windowShown: true, windowGone: true })), "done");
assert.equal(next(s({ toast: true, dialogOpen: true })), "wait");
assert.equal(next(s({ toast: true, dialogOpen: false })), "toast");
assert.equal(next(s({ window: true, dialogOpen: true })), "window");
step("window first; the toast only after it has gone and while no dialog is open; nothing runs twice");

// ---- the watcher (repair L10-R5): on while something can still wait, off once "done"
for (const a of ["wait", "window", "toast"]) assert.equal(watching(a), true, a);
assert.equal(watching("done"), false);
const bools = [false, true]; let grid = 0;
for (const ready of bools) for (const window of bools) for (const windowShown of bools) for (const windowGone of bools) for (const toast of bools) for (const toastShown of bools) for (const dialogOpen of bools) {
  const st = { ready, window, windowShown, windowGone, toast, toastShown, dialogOpen };
  assert.equal(watching(next(st)), next(st) !== "done", JSON.stringify(st)); grid++;
}
assert.equal(watching(next(s())), false);   // nothing due: never watched
assert.equal(watching(next(s({ toast: true, toastShown: true }))), false);   // told: watched no more
step(`the watcher runs only while something can wait (${grid} stage combinations)`);
console.log("all ok");
