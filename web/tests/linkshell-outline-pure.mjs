// Node-only checks of what the Linkshell Outline view works out from a plan and does to it (src/pages/linkshell/outline/outline-edit.ts): the rows and their order, which Spec sits under which Prompt
// (a link in EITHER direction, repair L9-R15), where a new block goes and how the run order is kept, moving into and out of a phase (it is also placed on the canvas), Clear plan, a finished title, and
// choosing rows. Plain asserts, no server, no browser:
//   node tests/linkshell-outline-pure.mjs     (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { addAt, addPhase, afterRemove, anchorOf, clearPlan, fieldIds, indentRow, isEmpty, layoutOf, movePick, outlineRows, pick, pickable, retitle, slot } from "../src/pages/linkshell/outline/outline-edit.ts";
import { runOrder } from "../src/pages/linkshell/canvas/geometry.ts";

const step = (m) => console.log("ok  ", m);
const blk = (id, type, x, y, more = {}) => ({ id, type, title: id.toUpperCase(), x, y, w: 190, h: 88, frame: "", ...(type === "prompt" ? { status: "todo", agent: "claude" } : {}), ...more });
const lnk = (from, to, more = {}) => ({ id: `${from}-${to}`, from, to, kind: "order", fs: "r", ts: "l", ...more });
const at = (p, id) => p.blocks.find((b) => b.id === id);
const names = (rows) => rows.map((r) => (r.kind === "block" ? `${r.depth}${r.b.id}` : r.kind === "phase" ? `F:${r.f.id}` : "none"));
// Brief -> a -> b (phase 1), c in phase 2, d loose; s1 (Spec -> b), s2 (b -> Spec, "the wrong way"), r1 linked to b and c; n1 a note; s3 a Spec linked to nothing
const base = () => ({
  blocks: [blk("s", "start", 0, 0, { status: "todo" }), blk("a", "prompt", 260, 60, { frame: "f1" }), blk("b", "prompt", 260, 200, { frame: "f1" }), blk("c", "prompt", 860, 60, { frame: "f2" }), blk("d", "prompt", 1160, 60),
    blk("s1", "spec", 0, 400), blk("s2", "spec", 0, 500), blk("r1", "reference", 0, 600), blk("n1", "note", 0, 700), blk("s3", "spec", 0, 800)],
  frames: [{ id: "f1", title: "Phase 1", x: 220, y: 10, w: 400, h: 330 }, { id: "f2", title: "Phase 2", x: 840, y: 10, w: 300, h: 220 }],
  links: [lnk("s", "a"), lnk("a", "b"), lnk("b", "c"), lnk("c", "d"), lnk("s1", "b"), lnk("b", "s2"), lnk("r1", "b"), lnk("r1", "c")],
});

// the rows: the Brief, each phase with its steps, a Spec or Reference one level under the first Prompt it feeds, then "No phase"
let p = base(), rows = outlineRows(p);
assert.deepEqual(names(rows), ["0s", "F:f1", "1a", "1b", "2s1", "2s2", "2r1", "F:f2", "1c", "none", "1d", "1n1", "1s3"]);
step("the rows: Brief, phases in order, steps in run order, Specs under their Prompt, loose blocks last under No phase");
assert.deepEqual(layoutOf(p).kids.get("b").map((x) => x.id), ["s1", "s2", "r1"], "under the Prompt, top to bottom on the canvas");
assert.equal(layoutOf(p).feeds.get("s2")[0].id, "b", "L9-R15: a Spec linked from its Prompt (the wrong way) is attached all the same");
assert.deepEqual(rows.find((r) => r.kind === "block" && r.b.id === "r1").also.map((x) => x.id), ["c"], "a Reference linked to two Prompts: under the first, \"+1 more\"");
assert.equal(rows.some((r) => r.kind === "block" && r.b.id === "s2" && r.role === "loose"), false);
step("L9-R15: a Spec or Reference is attached in either link direction, as Copy attaches it");
assert.deepEqual(fieldIds(rows), ["s", "f1", "a", "b", "s1", "s2", "r1", "f2", "c", "d", "n1", "s3"]);
assert.equal(pickable(rows).includes("s"), false);
assert.equal(rows.find((r) => r.kind === "phase" && r.f.id === "f1").total, 2);
assert.equal(isEmpty(p), false);
assert.equal(isEmpty({ blocks: [blk("s", "start", 0, 0)], frames: [], links: [] }), true);
assert.deepEqual(names(outlineRows({ blocks: [blk("s", "start", 0, 0), blk("x", "prompt", 0, 100)], frames: [], links: [lnk("s", "x")] })), ["0s", "0x"], "no phase heading, no indent, when there is no phase");
step("fields, pickable rows, phase counts, the empty plan");

// where a new block goes
assert.deepEqual(anchorOf(p, "a"), { frame: "f1", after: "a", parent: "a" });
assert.deepEqual(anchorOf(p, "f2"), { frame: "f2", after: "c", parent: "" });
assert.deepEqual(anchorOf(p, "s1"), { frame: "f1", after: "b", parent: "b" }, "a Spec: after and under its Prompt");
assert.deepEqual(anchorOf(p, "n1"), { frame: "", after: "d", parent: "" }, "a loose note: the end of the unphased steps");
assert.deepEqual(anchorOf(p, "nothing"), { frame: "", after: "d", parent: "" });
assert.deepEqual(anchorOf(p, "s"), { frame: "", after: "s", parent: "" }, "the Brief: after it");
step("anchors: after the step, its phase's last step, under the Prompt a Spec feeds");

// adding keeps the run order: the new Prompt takes over the links that left the old one, but not the Spec links
let r = addAt(p, "prompt", anchorOf(p, "a"));
assert.deepEqual(runOrder(r.plan).map((x) => x.id).slice(0, 3), ["a", r.id, "b"], "spliced right behind a");
assert.equal(at(r.plan, r.id).frame, "f1");
assert.equal(r.plan.links.some((l) => l.from === "a" && l.to === "b"), false);
assert.equal(r.plan.links.some((l) => l.from === r.id && l.to === "b"), true);
assert.equal(r.plan.links.some((l) => l.from === "a" && l.to === r.id), true);
r = addAt(p, "prompt", anchorOf(p, "b"));
assert.equal(r.plan.links.some((l) => l.from === "b" && l.to === "s2"), true, "the link from b to its Spec stays on b");
assert.equal(r.plan.links.some((l) => l.from === r.id && l.to === "c"), true);
assert.equal(layoutOf(r.plan).feeds.get("s2")[0].id, "b");
step("a new Prompt is spliced into the run order; Spec links stay with their Prompt");
const t = addAt(p, "prompt", anchorOf(p, "b")), nb = at(t.plan, t.id);
assert.deepEqual([nb.x, nb.y], [260, 320], "under the other blocks of its phase, on the grid");
assert.equal(at(t.plan, "a").y, 60);
assert.ok(t.plan.frames.find((f) => f.id === "f1").h >= 330 + 0 && t.plan.frames.find((f) => f.id === "f1").h >= nb.y + nb.h + 30 - 10, "the phase grows to hold it");
const free = addAt(p, "prompt", { frame: "", after: "d", parent: "" }), fb = at(free.plan, free.id);
assert.deepEqual([fb.frame, fb.x], ["", 30], "no phase: x 30, below everything");
assert.ok(fb.y >= 800 + 88 + 40, "below every block and frame");
const sp = addAt(p, "spec", anchorOf(p, "a"));
assert.equal(sp.plan.links.some((l) => l.from === sp.id && l.to === "a"), true, "a Spec is linked into its Prompt");
assert.equal(layoutOf(sp.plan).kids.get("a")[0].id, sp.id);
const nt = addAt(p, "note", anchorOf(p, "a"));
assert.equal(at(nt.plan, nt.id).title, "New note");
assert.equal(nt.plan.links.length, p.links.length);
assert.equal(at(r.plan, r.id).status, "todo");
assert.equal(at(r.plan, r.id).agent, "claude");
step("a new block is placed on the canvas (in its phase, or below everything), a Spec linked, a Note alone");
assert.equal(p.blocks.length, 10, "the old plan is never changed");
const ph = addPhase(p);
assert.equal(ph.plan.frames.length, 3);
assert.ok(ph.plan.frames[2].y >= 900 + 60 - 100 && ph.plan.frames[2].x === 30);
step("a new phase goes below everything");

// moving into and out of a phase
let m = indentRow(p, "d", false);
assert.equal(at(m.plan, "d").frame, "f2", "into the last phase of the list");
assert.ok(at(m.plan, "d").y > at(p, "c").y, "and placed under its blocks");
assert.deepEqual(indentRow(p, "a", false), { why: "Already in a phase. Shift+Tab takes it out." });
assert.deepEqual(indentRow(p, "s1", false), { why: "Specs and References sit under the prompt they feed." });
assert.deepEqual(indentRow(p, "s", false), { why: "" });
assert.deepEqual(indentRow({ ...p, frames: [] , blocks: p.blocks.map((b) => ({ ...b, frame: "" }))}, "d", false), { why: "Add a phase first (the Phase button)." });
m = indentRow(p, "a", true);
assert.equal(at(m.plan, "a").frame, "", "out of its phase");
assert.equal(at(m.plan, "a").x, 30);
assert.deepEqual(indentRow(p, "d", true), { why: "" });
step("Tab into the last phase, Shift+Tab out, with today's refusals; the block is placed too");
const slotted = slot(p, "d", "f2");
assert.equal(slotted.frames.find((f) => f.id === "f2").collapsed, false);
const col = { ...p, frames: p.frames.map((f) => (f.id === "f2" ? { ...f, collapsed: true } : f)) };
assert.equal(slot(col, "d", "f2").frames.find((f) => f.id === "f2").collapsed, false, "a closed phase opens to take a block");
step("a phase that is closed opens to take a block");

// a finished title
assert.equal(retitle(p, "block", "a", "A"), p, "no change gives the same plan");
assert.equal(retitle(p, "block", "a", "   "), p, "an empty title is never stored");
assert.equal(at(retitle(p, "block", "a", "  New  "), "a").title, "New");
assert.equal(retitle(p, "frame", "f1", "Plan").frames[0].title, "Plan");
const ta = retitle(p, "block", "a", "New");
assert.deepEqual({ ...at(ta, "a"), title: "A" }, at(p, "a"), "only the title changes");
assert.equal(ta.blocks.filter((b, i) => b !== p.blocks[i]).length, 1);
step("a finished title changes title only; empty or equal gives the same plan");

// Clear plan
const c = clearPlan(p);
assert.deepEqual([c.blocks, c.frames, c.plan.blocks.map((b) => b.id), c.plan.links.length, c.plan.frames.length], [9, 2, ["s"], 0, 0]);
assert.equal(c.ids.includes("s"), false);
step("Clear plan keeps only the Brief; the counts are told");

// choosing rows
const order = pickable(rows);
let ch = pick(order, { picked: [], anchor: "", cursor: "" }, "b", "one");
assert.deepEqual(ch.picked, ["b"]);
ch = pick(order, ch, "c", "range");
assert.deepEqual(ch.picked, ["b", "s1", "s2", "r1", "c"]);
ch = pick(order, ch, "b", "one");
assert.equal(ch.picked.includes("b"), false, "a second Ctrl+click picks it off");
let mv = movePick(order, { picked: ["a"], anchor: "a", cursor: "a" }, true, false);
assert.deepEqual(mv.picked, [order[order.indexOf("a") + 1]]);
mv = movePick(order, { picked: ["a"], anchor: "a", cursor: "a" }, true, true);
mv = movePick(order, mv, true, true);
assert.equal(mv.picked.length, 3);
mv = movePick(order, { picked: [order[0]], anchor: order[0], cursor: order[0] }, false, false);
assert.deepEqual(mv.picked, [order[0]], "stops at the first row");
assert.equal(afterRemove(["x", "y", "z"], "y"), "x");
assert.equal(afterRemove(["x", "y", "z"], "x"), "y");
assert.equal(afterRemove(["x"], "x"), "");
step("choosing rows: one, a range, off again, ↑ ↓ and Shift, where the focus goes after a delete");
console.log("all ok");
