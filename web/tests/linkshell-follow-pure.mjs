// Node-only checks of what the Linkshell Follow view works out from a plan (src/pages/linkshell/follow/follow-edit.ts): the step shown, where Mark done moves to, who a step waits for, the
// rail's groups and numbers, Next up, the key that says when the server's text is asked for again, and that a status or note change touches nothing else. Plain asserts, no server, no browser:
//   node tests/linkshell-follow-pure.mjs     (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { briefDone, contextKey, finished, goesWith, nextAfter, nextUp, pickStep, progress, railGroups, setNote, setStatus, waitsFor } from "../src/pages/linkshell/follow/follow-edit.ts";

const step = (m) => console.log("ok  ", m);
const blk = (id, type, x, more = {}) => ({ id, type, title: id.toUpperCase(), x, y: 0, w: 190, h: 88, frame: "", ...(type === "prompt" ? { status: "todo", agent: "claude" } : {}), ...more });
const lnk = (from, to) => ({ id: `${from}-${to}`, from, to, kind: "order" });
const at = (p, id) => p.blocks.find((b) => b.id === id);
// Brief -> a -> b -> c, and a loose d far right; a frame holds a and b
const base = () => ({
  blocks: [blk("s", "start", 0, { status: "todo" }), blk("a", "prompt", 200, { frame: "f1" }), blk("b", "prompt", 400, { frame: "f1" }), blk("c", "prompt", 600), blk("d", "prompt", 1200), blk("sp", "spec", 200), blk("rf", "reference", 300, { assets: ["a-00000001-x.png"], file_notes: { "a-00000001-x.png": "n" } })],
  frames: [{ id: "f1", title: "Phase 1", x: 190, y: -10, w: 500, h: 200 }],
  links: [lnk("s", "a"), lnk("a", "b"), lnk("b", "c"), lnk("sp", "b"), lnk("b", "rf")],
});
const id = (b) => (b && b !== "done" ? b.id : b);

// the step shown: the chosen one, else the first Ready, else the first unfinished, else the complete screen; a plan without Prompts shows nothing
let p = base();
assert.equal(id(pickStep(p, "")), "d", "the Brief is not done: only the loose d is Ready (a waits for the Brief)");
p = briefDone(p);
assert.equal(id(pickStep(p, "")), "a");
assert.equal(id(pickStep(p, "c")), "c", "a chosen step stays, Ready or not");
assert.equal(id(pickStep(p, "gone")), "a", "a step that no longer exists is not shown");
assert.equal(pickStep({ blocks: [blk("s", "start", 0)], frames: [], links: [] }, ""), null);
let all = p;
for (const x of ["a", "b", "c", "d"]) all = setStatus(all, x, x === "c" ? "skipped" : "done");
assert.equal(pickStep(all, ""), "done");
assert.equal(pickStep(all, "done"), "done");
assert.equal(id(pickStep(all, "b")), "b", "after Plan complete, any step can be looked at again");
assert.equal(id(pickStep(setStatus(all, "c", "todo"), "done")), "c", "the complete screen is left when a step is reopened");
step("the step shown: chosen, first Ready, first unfinished, Plan complete, nothing");

// Mark done moves to the next Ready step after it in run order, wrapping round, or to the complete screen
let q = setStatus(p, "a", "done");
assert.equal(nextAfter(q, "a"), "b");
q = setStatus(q, "b", "done");
assert.equal(nextAfter(q, "b"), "c");
assert.equal(nextAfter(setStatus(q, "d", "done"), "b"), "c");
assert.equal(nextAfter(setStatus(setStatus(q, "c", "done"), "d", "done"), "c"), "done");
assert.equal(nextAfter(setStatus(p, "d", "done"), "d"), "a", "wraps round to the first Ready one");
assert.equal(nextAfter(setStatus(p, "b", "skipped"), "b"), "c", "a step finished out of order: c is Ready now (b is skipped)");
assert.equal(nextAfter(setStatus(setStatus(p, "a", "todo"), "d", "todo"), "d"), "a");
step("advance after Mark done or Skip: next Ready, wrapping, or Plan complete");

// who a step waits for
assert.deepEqual(waitsFor(base(), at(base(), "a")).map((b) => b.id), ["s"]);
assert.deepEqual(waitsFor(base(), at(base(), "c")).map((b) => b.id), ["b"]);
assert.deepEqual(waitsFor(p, at(p, "a")), []);
assert.deepEqual(waitsFor(setStatus(p, "b", "skipped"), at(p, "c")), []);
assert.deepEqual(waitsFor(base(), at(base(), "d")), []);
const fr = { ...base(), links: [lnk("f1", "c"), lnk("s", "a")] };   // from a frame: after every block in it
assert.deepEqual(waitsFor(fr, at(fr, "c")).map((b) => b.id).sort(), ["a", "b"]);
step("waits for: unfinished Prompts and the Brief before it, a frame counting as its blocks");

// the rail: the groups by frame, the numbers, Next up
const rg = railGroups(base());
assert.deepEqual(rg.groups.map((g) => [g.key, g.title, g.items.map((b) => b.id)]), [["f1", "Phase 1", ["a", "b"]], ["", "", ["c", "d"]]]);
assert.equal(rg.named, true);
assert.equal(railGroups({ blocks: [blk("a", "prompt", 0), blk("b", "prompt", 300)], frames: [], links: [] }).named, false);
assert.deepEqual(progress(base()), { total: 4, done: 0, skipped: 0, pct: 0 });
assert.deepEqual(progress(setStatus(setStatus(p, "a", "done"), "b", "skipped")), { total: 4, done: 1, skipped: 1, pct: 25 });
assert.deepEqual(progress({ blocks: [], frames: [], links: [] }), { total: 0, done: 0, skipped: 0, pct: 0 });
assert.deepEqual(nextUp(p, "a").map((b) => b.id), ["b", "c", "d"]);
assert.deepEqual(nextUp(setStatus(p, "c", "done"), "a").map((b) => b.id), ["b", "d"]);
assert.deepEqual(nextUp(p, "d"), []);
step("the rail: groups by phase, 'No phase', progress numbers, Next up (three at most, unfinished only)");

// what goes with a step and when its text is asked for again
assert.deepEqual(goesWith(p, at(p, "b")).map((b) => b.id), ["sp", "rf"]);
const k0 = contextKey(p, "b");
assert.equal(contextKey(p, "b"), k0);
assert.notEqual(contextKey({ ...p, blocks: p.blocks.map((b) => (b.id === "b" ? { ...b, context_off: ["sp"] } : b)) }, "b"), k0, "a Context switch");
assert.notEqual(contextKey({ ...p, blocks: p.blocks.map((b) => (b.id === "sp" ? { ...b, title: "Other" } : b)) }, "b"), k0, "an attached Spec's title");
assert.notEqual(contextKey({ ...p, blocks: p.blocks.map((b) => (b.id === "rf" ? { ...b, file_notes: { "a-00000001-x.png": "m" } } : b)) }, "b"), k0, "a file note");
assert.notEqual(contextKey({ ...p, links: p.links.filter((l) => l.id !== "sp-b") }, "b"), k0, "a link");
assert.equal(contextKey(setNote(p, "b", "typed a note"), "b"), k0, "a note never asks again");
assert.equal(contextKey(setStatus(p, "b", "done"), "b"), k0, "a status never asks again");
assert.equal(contextKey(p, "nope"), "");
step("the key for the server's text: Context switches, attached titles, files, notes and links; never a note or a status");

// Q-E: only status and note change; every other block and every other field goes back as it came
const before = JSON.parse(JSON.stringify(base()));
const x = setNote(setStatus(base(), "b", "done"), "b", "hello");
assert.deepEqual(at(x, "b"), { ...at(before, "b"), status: "done", note: "hello" });
for (const b of before.blocks) if (b.id !== "b") assert.deepEqual(at(x, b.id), b);
assert.deepEqual([x.frames, x.links], [before.frames, before.links]);
assert.equal(setStatus(p, "a", "todo"), p, "the same status gives the same plan");
const n1 = setNote(p, "a", "n");
assert.equal(setNote(n1, "a", "n"), n1, "the same note gives the same plan");
const bd = briefDone(base());
assert.equal(at(bd, "s").status, "done");
assert.equal(briefDone(bd), bd, "nothing changes when the Brief is done already");
assert.equal(finished("done") && finished("skipped") && !finished("todo") && !finished("ready") && !finished(undefined), true);
step("only status and note change; every other block and field goes back as it came; the Brief");
console.log("all ok");
