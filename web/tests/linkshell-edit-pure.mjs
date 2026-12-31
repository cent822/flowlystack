// Node-only checks of what editing a Linkshell plan does (src/pages/linkshell/canvas/edit.ts and layout.ts): snapping, new ids, where a new block lands, the frame a block belongs to,
// the refusals of a link (today's words), moving, resizing, collapsing a frame, duplicating, removing, and Tidy up. Plain asserts, no server, no browser:  node tests/linkshell-edit-pure.mjs
// (Node 22.18 or later runs the .ts files as they are). Tidy up is also compared with what the released app's layout gave for the four test projects (tests/linkshell-tidy-today.json).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MIN_FRAME, NEW, addBlock, addFrame, addLink, adoptFree, duplicate, frameAt, freeSpot, moveBlocks, moveFrame, nearestSide, newId, nudge, refusal, removeBlocks, removeFrame, removeLink, resizeFrame, setTitle, settle, snap, toggleDone, toggleFrame } from "../src/pages/linkshell/canvas/edit.ts";
import { tidy } from "../src/pages/linkshell/canvas/layout.ts";
import { orderEdges } from "../src/pages/linkshell/canvas/geometry.ts";

const step = (m) => console.log("ok  ", m);
const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: "todo", ...more });
const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });
const frm = (id, x, y, w, h, more = {}) => ({ id, title: id, x, y, w, h, ...more });
const empty = { blocks: [blk("s", "start", 0, 0, { w: 160, h: 70 })], frames: [], links: [] };

// ids and snapping
assert.deepEqual([snap(14), snap(15), snap(-14), snap(-16), snap(0)], [10, 20, -10, -20, 0]);
for (const p of ["b", "l", "f"]) assert.match(newId(p), new RegExp("^" + p + "-[0-9a-f]{8}$"));
assert.notEqual(newId("b"), newId("b"));
step("snap to 10; ids are the letter, a dash and 8 hex");

// a new block: size and title of each kind, snapped, centred on the point, Prompt claude and To do, the others without a status
let r = addBlock(empty, "prompt", 500, 300);
assert.deepEqual(r.plan.blocks.at(-1), { id: r.id, type: "prompt", title: "New prompt", x: 410, y: 260, w: 190, h: 88, frame: "", agent: "claude", status: "todo" });
assert.deepEqual(Object.entries(NEW).map(([k, [t, w, h]]) => [k, t, w, h]), [["prompt", "New prompt", 190, 88], ["spec", "New spec", 170, 70], ["reference", "New reference", 170, 70], ["note", "Sticky note. Double-click to edit.", 240, 80]]);
for (const t of ["spec", "reference", "note"]) { const b = addBlock(empty, t, 500, 300).plan.blocks.at(-1); assert.equal(b.status, undefined); assert.equal(b.agent, undefined); assert.equal(b.w, NEW[t][1]); }
assert.equal(empty.blocks.length, 1, "the old plan is never changed");
step("a new block: the sizes and titles of each kind, centred and snapped");

// a crowded centre: moved to the nearest free place on the grid, never on another block
let crowd = empty;
const placed = [];
for (let i = 0; i < 6; i++) { const a = addBlock(crowd, "prompt", 500, 300); crowd = a.plan; placed.push(a.plan.blocks.at(-1)); }
for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) { const a = placed[i], b = placed[j]; assert.ok(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), "no two overlap"); }
assert.ok(placed.slice(1).every((b) => b.x % 10 === 0 && b.y % 10 === 0));
assert.deepEqual(freeSpot(empty, { x: 500, y: 500, w: 190, h: 88 }), { x: 500, y: 500 }, "a free place stays");
step("a crowded centre: each new block lands on its own place");

// the frame a block belongs to is the expanded frame its centre is in
const frames = [frm("f1", 0, 0, 400, 300), frm("f2", 100, 100, 100, 100), frm("f3", 600, 0, 300, 200, { collapsed: true })];
assert.equal(frameAt(frames, { x: 100, y: 100, w: 190, h: 88 }), "f1");
assert.equal(frameAt(frames, { x: 110, y: 110, w: 60, h: 60 }), "f1", "the first of two that hold the centre");
assert.equal(frameAt(frames, { x: 650, y: 20, w: 60, h: 60 }), "", "a collapsed frame takes nothing in");
assert.equal(frameAt(frames, { x: 1000, y: 1000, w: 60, h: 60 }), "");
const inFrame = addBlock({ ...empty, frames: [frm("f1", 0, 400, 500, 300)] }, "spec", 200, 550);
assert.equal(inFrame.plan.blocks.at(-1).frame, "f1");
step("membership by the centre; a collapsed frame takes nothing in");

// a frame: 300 x 200 "New phase", centred and snapped
const fr = addFrame(empty, 500, 300);
assert.deepEqual(fr.plan.frames[0], { id: fr.id, title: "New phase", x: 350, y: 200, w: 300, h: 200 });
step("a new frame");

// links: the words of every refusal
const base = { blocks: [blk("s", "start", 0, 0), blk("a", "prompt", 300, 0), blk("b", "prompt", 600, 0), blk("c", "prompt", 900, 0), blk("n", "note", 0, 300), blk("x", "spec", 0, 500), blk("in", "prompt", 330, 130, { frame: "f" })],
  frames: [frm("f", 300, 100, 400, 300)], links: [lnk("l1", "s", "a"), lnk("l2", "a", "b"), lnk("l3", "b", "c")] };
assert.equal(refusal(base, "a", "a"), "A block cannot link to itself.");
assert.equal(refusal(base, "a", "s"), "Nothing links into the Brief block.");
assert.equal(refusal(base, "a", "n"), "Sticky notes are not linked.");
assert.equal(refusal(base, "n", "a"), "Sticky notes are not linked.");
assert.equal(refusal(base, "f", "in"), "A frame cannot link to a block inside it.");
assert.equal(refusal(base, "in", "f"), "A frame cannot link to a block inside it.");
assert.equal(refusal(base, "a", "b"), "Those are already linked.");
assert.equal(refusal(base, "c", "a"), "That link would make a loop.");
assert.equal(refusal(base, "c", "b"), "That link would make a loop.");
assert.equal(refusal(base, "a", "c"), "", "a second way to the same place is fine");
assert.equal(refusal(base, "x", "a"), "", "a Spec links into a Prompt");
assert.equal(refusal(base, "c", "f"), "", "a link into a frame is fine when the frame holds nothing before it");
assert.equal(refusal({ ...base, links: [...base.links, lnk("l9", "b", "f")] }, "in", "a"), "That link would make a loop.", "a frame stands for every block in it: b -> frame means b before in, so in -> a, a -> b is a loop");
assert.equal(refusal(base, "zz", "a"), "That block no longer exists.");
step("every refusal, in today's words; a frame stands for the blocks in it");

// a link: kind order, the sides; the side the pointer is nearest to
const l2 = addLink(base, "a", "c", "b", "t").links.at(-1);
assert.deepEqual([l2.from, l2.to, l2.kind, l2.fs, l2.ts], ["a", "c", "order", "b", "t"]);
assert.match(l2.id, /^l-[0-9a-f]{8}$/);
const box = { x: 100, y: 100, w: 200, h: 100 };
assert.deepEqual([nearestSide(box, 90, 150), nearestSide(box, 310, 150), nearestSide(box, 200, 90), nearestSide(box, 200, 210), nearestSide(box, 105, 105)], ["l", "r", "t", "b", "l"]);
step("a link is an order link with its sides; the nearest side");

// a block added after a dropped link: right of the source when the link leaves its right side, else centred; linked with the opposite side
let after = addBlock(base, "prompt", 100, 700, { id: "c", x: 900, w: 190 }, "r");
let nb = after.plan.blocks.at(-1), nl = after.plan.links.at(-1);
assert.ok(nb.x >= 900 + 190 + 60 && nb.x % 10 === 0);
assert.deepEqual([nl.from, nl.to, nl.fs, nl.ts], ["c", nb.id, "r", "l"]);
after = addBlock(base, "spec", 500, 700, { id: "c", x: 900, w: 190 }, "b");
nb = after.plan.blocks.at(-1); nl = after.plan.links.at(-1);
assert.equal(nb.x, snap(500 - nb.w / 2));
assert.deepEqual([nl.fs, nl.ts], ["b", "t"]);
step("add after a dropped link: the place and the sides");

// moving: only the blocks asked for, only their positions; membership by the centre afterwards
const moved = moveBlocks(base, new Set(["a", "b"]), 20, -10);
assert.deepEqual([moved.blocks[1].x, moved.blocks[1].y, moved.blocks[2].x, moved.blocks[3].x], [320, -10, 620, 900]);
assert.equal(moved.blocks[3], base.blocks[3], "blocks that did not move stay the very same objects");
assert.equal(moveBlocks(base, new Set(["a"]), 0, 0), base);
const into = settle(moveBlocks(base, new Set(["c"]), -500, 150), new Set(["c"]));
assert.equal(into.blocks[3].frame, "f", "dropped into a frame by its centre");
const out = settle(moveBlocks(base, new Set(["in"]), 800, 0), new Set(["in"]));
assert.equal(out.blocks[6].frame, "");
assert.equal(settle(base, new Set(["a"])), base, "nothing changed, nothing new");
step("moving blocks; membership by the centre afterwards");

// a frame moves with its blocks; resizing; then free blocks join it
const fm = moveFrame(base, "f", 50, 20);
assert.deepEqual([fm.frames[0].x, fm.frames[0].y, fm.blocks[6].x, fm.blocks[6].y, fm.blocks[1].x], [350, 120, 380, 150, 300]);
assert.deepEqual([resizeFrame(base, "f", 500, 400).frames[0].w, resizeFrame(base, "f", 500, 400).frames[0].h], [500, 400]);
assert.equal(resizeFrame(base, "f", 400, 300), base);
assert.deepEqual(MIN_FRAME, { w: 160, h: 100 });
const adopt = adoptFree({ ...base, frames: [frm("f", 800, -100, 400, 300)] });
assert.equal(adopt.blocks[3].frame, "f", "c sits in the resized frame now");
assert.equal(adoptFree(base), base);
step("a frame moves with its blocks; resize; blocks without a frame join");

// the arrow keys
assert.deepEqual(nudge(base, new Set(["a"]), "", 10, 0).blocks[1].x, 310);
assert.deepEqual([nudge(base, new Set(), "f", 0, 50).frames[0].y, nudge(base, new Set(), "f", 0, 50).blocks[6].y], [150, 180]);
assert.equal(nudge(base, new Set(), "", 10, 0), base);
step("the arrows move the chosen blocks, or the chosen frame with its blocks");

// collapsing and opening a frame: opening pushes out what overlaps by the shortest way, 30px beside it
const shut = { blocks: [blk("p", "prompt", 1000, 20, { w: 190 }), blk("q", "prompt", 120, 20, { frame: "f" }), blk("o", "prompt", 290, 120)], frames: [frm("f", 100, 0, 200, 150, { collapsed: true })], links: [] };
const open = toggleFrame(shut, "f");
assert.equal(open.frames[0].collapsed, false);
assert.equal(open.blocks[0], shut.blocks[0], "far away: untouched");
assert.equal(open.blocks[1], shut.blocks[1], "a member: untouched");
const pushed = open.blocks[2];
assert.ok(pushed.x >= 300 + 30 || pushed.y >= 150 + 30 || pushed.x + pushed.w <= 100 - 30 || pushed.y + pushed.h <= -30, "out by the shortest way, 30px beside the frame");
assert.deepEqual([pushed.x, pushed.y], [330, 120]);
assert.equal(toggleFrame(open, "f").frames[0].collapsed, true);
assert.equal(toggleFrame(open, "f").blocks[2], open.blocks[2], "collapsing moves nothing");
step("a frame opens and pushes out what overlaps it");

// duplicate: "<title> copy", 30 down and right, To do, own id, the text fields kept, the Brief never
const rich = { ...base, blocks: base.blocks.map((b) => (b.id === "a" ? { ...b, status: "done", status_at: 5, urls: ["https://x.example"], assets: ["a-1.png"], note: "n", derived_from: { store: "studio", id: "p" } } : b)) };
const dup = duplicate(rich, "a");
const copy = dup.plan.blocks.at(-1);
assert.equal(copy.title, "a copy"); assert.equal(copy.status, "todo"); assert.equal(copy.status_at, undefined); assert.notEqual(copy.id, "a");
assert.deepEqual([copy.urls, copy.assets, copy.note, copy.derived_from], [["https://x.example"], ["a-1.png"], "n", { store: "studio", id: "p" }]);
assert.ok(copy.x !== 300 || copy.y !== 0);
assert.notEqual(copy.urls, rich.blocks[1].urls, "a deep copy");
assert.equal(duplicate(base, "s"), null);
assert.equal(duplicate(base, "x").plan.blocks.at(-1).status, undefined, "a Spec has no status");
step("duplicate: a copy with its own id, To do, every field kept; never the Brief");

// naming, the badge, removing
assert.equal(setTitle(base, "block", "a", "Plan it").blocks[1].title, "Plan it");
assert.equal(setTitle(base, "frame", "f", "Phase").frames[0].title, "Phase");
assert.equal(setTitle(base, "block", "a", "a").blocks[1], base.blocks[1], "the same name changes nothing");
assert.deepEqual([toggleDone(base, "a").blocks[1].status, toggleDone(toggleDone(base, "a"), "a").blocks[1].status, toggleDone({ ...base, blocks: base.blocks.map((b) => ({ ...b, status: "skipped" })) }, "a").blocks[1].status], ["done", "todo", "done"]);
assert.deepEqual(removeLink(base, "l2").links.map((l) => l.id), ["l1", "l3"]);
const noFrame = removeFrame({ ...base, links: [...base.links, lnk("lf", "f", "c"), lnk("lg", "s", "f")] }, "f");
assert.deepEqual([noFrame.frames.length, noFrame.blocks[6].frame, noFrame.links.map((l) => l.id)], [0, "", ["l1", "l2", "l3"]]);
const gone = removeBlocks(base, new Set(["a", "s"]));
assert.equal(gone.removed, 1, "the Brief stays");
assert.deepEqual([gone.plan.blocks.map((b) => b.id).includes("a"), gone.plan.links.map((l) => l.id)], [false, ["l3"]]);
assert.equal(removeBlocks(base, new Set(["s"])).plan, base);
step("rename, the badge, removing a link, a frame (its blocks stay) and blocks (their links go, the Brief stays)");

// Tidy up: a row of free blocks at the top, then each frame on its own, in run order; every link goes back to right-to-left
const messy = {
  blocks: [blk("s", "start", 900, 900, { w: 160, h: 70 }), blk("a", "prompt", 5, 700, { frame: "f2" }), blk("b", "prompt", 400, 20, { frame: "f2" }), blk("c", "prompt", 10, 10, { frame: "f1" }), blk("n", "note", 700, 700), blk("d", "prompt", 300, 300, { frame: "f1" })],
  frames: [frm("f1", 0, 0, 300, 300), frm("f2", 0, 600, 300, 300)],
  links: [lnk("l1", "s", "c", { fs: "b", ts: "t" }), lnk("l2", "c", "d"), lnk("l3", "d", "a"), lnk("l4", "a", "b")],
};
const tidy1 = tidy(messy);
assert.ok(tidy1.links.every((l) => !("fs" in l) && !("ts" in l)));
// (as today, only the layout inside a frame is snapped to 10: the frames sit at their own heights)
const at = Object.fromEntries(tidy1.blocks.map((b) => [b.id, b])), fs = Object.fromEntries(tidy1.frames.map((f) => [f.id, f]));
assert.ok(at.s.y < fs.f1.y && at.n.y < fs.f1.y, "free blocks first, on top");
assert.ok(fs.f1.y < fs.f2.y, "f1 holds the earlier steps");
assert.ok(at.c.x < at.d.x, "left to right along the links");
assert.ok(at.a.x < at.b.x, "left to right along the links in the other frame");
for (const b of tidy1.blocks) { const f = b.frame && fs[b.frame]; if (f) assert.ok(b.x >= f.x && b.x + b.w <= f.x + f.w && b.y >= f.y && b.y + b.h <= f.y + f.h, `${b.id} is inside ${f.id}`); }
assert.ok(orderEdges(tidy1).length === orderEdges(messy).length, "the links are the same");
assert.equal(messy.blocks[1].y, 700, "the old plan is never changed");
step("Tidy up: free blocks on top, frames stacked in run order, left to right, links back to right-to-left");

// Tidy up against what the released app's layout gave (made by tests/tools: see the file's `note`); a few pixels may differ with the newer dagre
const FIXTURE = new URL("./linkshell-tidy-today.json", import.meta.url);
if (existsSync(FIXTURE)) {
  const { projects } = JSON.parse(readFileSync(FIXTURE, "utf8"));
  for (const p of projects) {
    if (p.plan.blocks.length < 2) { console.log(`     ${p.name}: fewer than two blocks, nothing to tidy (the canvas says so and changes nothing)`); continue; }
    const out = tidy(p.plan), want = new Map(p.today.blocks.map((b) => [b.id, b])), wantF = new Map(p.today.frames.map((f) => [f.id, f]));
    const off = Math.max(0, ...out.blocks.map((b) => Math.max(Math.abs(b.x - want.get(b.id).x), Math.abs(b.y - want.get(b.id).y))), ...out.frames.map((f) => Math.max(Math.abs(f.x - wantF.get(f.id).x), Math.abs(f.y - wantF.get(f.id).y), Math.abs(f.w - wantF.get(f.id).w), Math.abs(f.h - wantF.get(f.id).h))));
    console.log(`     ${p.name}: the largest difference from today's layout is ${off}px`);
    assert.ok(off <= 20, `${p.name} differs by ${off}px`);   // 0px on all three today; a newer dagre may move a block a few pixels
  }
  step("Tidy up on the four test projects against today's layout");
}
console.log("all ok");
