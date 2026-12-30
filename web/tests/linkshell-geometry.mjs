// Node-only checks of the Linkshell canvas's plain arithmetic (src/pages/linkshell/canvas/geometry.ts): anchors and curves of the links (all four sides), bounds, fit,
// the minimap's mapping, what is under a point, the run order and the status of a step. Plain asserts, no server and no browser:  node tests/linkshell-geometry.mjs
// (Node 22.18 or later runs the .ts file as it is)
import assert from "node:assert/strict";
import { anchor, attachedOf, blocksIn, bounds, centredOn, curve, derive, fitView, frameUnder, gridStep, indexOf, linkPath, miniMap, miniToWorld, onScreen, orderEdges, route, runOrder, statuses, stepFrom, usedSides } from "../src/pages/linkshell/canvas/geometry.ts";
const step = (m) => console.log("ok  ", m);
const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: "todo", ...more });
const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });

// anchors: the middle of each side; a block hidden in a collapsed frame meets the frame's edge, 17px down
const b = blk("b", "prompt", 100, 200);
assert.deepEqual([anchor(b, "r"), anchor(b, "l"), anchor(b, "t"), anchor(b, "b")], [[290, 244], [100, 244], [195, 200], [195, 288]]);
const shut = { id: "f", title: "F", x: 50, y: 60, w: 400, h: 200, collapsed: true };
assert.deepEqual([anchor(b, "r", shut), anchor(b, "b", shut), anchor(b, "l", shut), anchor(b, "t", shut)], [[450, 77], [450, 77], [50, 77], [50, 77]]);
step("anchors: four sides, and the edge of a collapsed frame");

// curves: right to left is an S (the horizontal pull is half the gap, 20 to 160); other sides leave along their own direction (the pull is half the distance, 40 to 160)
assert.equal(curve(290, 244, "r", 500, 244, "l", b), "M290,244C395,244 395,244 500,244");
assert.equal(curve(290, 0, "r", 1000, 100, "l", b), "M290,0C450,0 840,100 1000,100");
assert.equal(curve(0, 0, "b", 0, 300, "t", null), "M0,0C0,150 0,150 0,300");
assert.equal(curve(0, 0, "b", 30, 40, "t", null), "M0,0C0,40 30,0 30,40");
assert.equal(curve(0, 0, "r", 300, 0, "r", null), "M0,0C150,0 450,0 300,0");
assert.equal(route(500, 300, 100, 10, null), "M500,300C610,300 -10,10 100,10", "behind on another row: a wide S");
const loop = route(400, 100, 100, 100, b, { id: "f", x: 80, y: 300, w: 100, h: 100 });
assert.ok(loop.startsWith("M400,100L") && loop.includes("260"), "behind on the same row: round the top of the target's frame (40 above it)");
assert.ok(route(400, 100, 100, 100, b).includes("160"), "no frame: 60 below the lower end");
step("curves: the S, the four sides, behind a block, round a frame");

// bounds and fit
const plan = { blocks: [blk("a", "start", 100, 100), blk("c", "prompt", 900, 400, { frame: "f" })], frames: [{ id: "f", title: "F", x: 800, y: 350, w: 300, h: 200 }], links: [] };
const ix = indexOf(plan);
assert.deepEqual(bounds(plan, ix), { x: 100, y: 100, w: 1000, h: 450 });
assert.deepEqual(bounds({ blocks: [], frames: [], links: [] }, indexOf({ blocks: [], frames: [], links: [] })), null);
const shutPlan = { ...plan, frames: [{ ...plan.frames[0], collapsed: true }] };
assert.deepEqual(bounds(shutPlan, indexOf(shutPlan)), { x: 100, y: 100, w: 1000, h: 284 }, "a collapsed frame is 34px high and hides its blocks");
assert.deepEqual(bounds(plan, ix, { t: { x: 0, y: 0, k: 1 }, w: 2000, h: 100 }), { x: 0, y: 0, w: 2000, h: 550 }, "with the view");
const f1 = fitView({ x: 100, y: 100, w: 1000, h: 450 }, 1000, 700);
assert.ok(Math.abs(f1.k - 0.872) < 1e-9 && Math.abs(f1.x - (500 - f1.k * 600)) < 1e-9 && Math.abs(f1.y - (350 - f1.k * 325)) < 1e-9, "fit: padded by 64, centred");
assert.equal(fitView({ x: 0, y: 0, w: 50, h: 20 }, 1000, 700).k, 1.25, "a small plan is not blown up past 125%");
assert.equal(fitView({ x: 0, y: 0, w: 90000, h: 20 }, 1000, 700).k, 0.2, "nor shrunk under 20%");
assert.deepEqual(fitView(null, 800, 600), { x: 400, y: 300, k: 1 });
assert.deepEqual(centredOn(10, 20, 100, 100, 2), { x: 30, y: 10, k: 2 });
assert.equal(onScreen({ x: 0, y: 0, w: 100, h: 50 }, { x: 10, y: 10, k: 1 }, 200, 100), true);
assert.equal(onScreen({ x: 0, y: 0, w: 100, h: 50 }, { x: 150, y: 10, k: 1 }, 200, 100), false);
step("bounds, fit, centre");

// the grid doubles its step while under 9px
assert.equal(gridStep(1), 18); assert.equal(gridStep(0.5), 9); assert.ok(Math.abs(gridStep(0.2) - 14.4) < 1e-9); assert.equal(gridStep(2), 36);
step("grid step");

// what is under a point: the smallest frame; a collapsed one is its header row
const nest = [{ id: "big", x: 0, y: 0, w: 500, h: 500 }, { id: "small", x: 50, y: 50, w: 100, h: 100 }, { id: "shut", x: 300, y: 300, w: 100, h: 100, collapsed: true }].map((f) => ({ title: f.id, ...f }));
const np = { blocks: [], frames: nest, links: [] };
assert.equal(frameUnder(np, 60, 60).id, "small"); assert.equal(frameUnder(np, 200, 200).id, "big"); assert.equal(frameUnder(np, 600, 600), undefined);
assert.equal(frameUnder(np, 310, 320).id, "shut"); assert.equal(frameUnder(np, 310, 340).id, "big", "below a collapsed frame's row is the frame behind it");
const sel = { blocks: [blk("a", "prompt", 0, 0), blk("b", "prompt", 300, 0), blk("h", "prompt", 0, 0, { frame: "f" })], frames: [{ id: "f", title: "F", x: 0, y: 0, w: 400, h: 400, collapsed: true }], links: [] };
assert.deepEqual(blocksIn(sel, indexOf(sel), 100, 10, 320, 50).map((x) => x.id), ["a", "b"], "a box touches blocks; a hidden one is never found");
step("under a point, and the box");

// the minimap: the box fits with 6px round it; a point maps back
const mm = miniMap({ x: 100, y: 100, w: 1000, h: 450 }, 140, 92, 6), [wx, wy] = miniToWorld(mm, 100 * mm.s + mm.ox, 300 * mm.s + mm.oy);
assert.ok(Math.abs(mm.s - 0.128) < 1e-9 && Math.abs(wx - 100) < 1e-9 && Math.abs(wy - 300) < 1e-9);
step("minimap");

// status: To do becomes Ready when every Prompt or the Brief before it is Done or Skipped; Specs are never steps
const flow = { blocks: [blk("s", "start", 0, 0, { status: "done" }), blk("p1", "prompt", 0, 0, { status: "done" }), blk("p2", "prompt", 0, 0, { status: "skipped" }), blk("p3", "prompt", 0, 0), blk("p4", "prompt", 0, 0), blk("sp", "spec", 0, 0), blk("n", "note", 0, 0)],
  frames: [], links: [lnk("1", "s", "p1"), lnk("2", "p1", "p2"), lnk("3", "p2", "p3"), lnk("4", "p3", "p4"), lnk("5", "sp", "p4", { kind: "context" })] };
assert.deepEqual([...statuses(flow)], [["s", "done"], ["p1", "done"], ["p2", "skipped"], ["p3", "ready"], ["p4", "todo"], ["sp", "todo"], ["n", "todo"]]);
assert.equal(statuses({ ...flow, blocks: flow.blocks.map((x) => (x.id === "p3" ? { ...x, status: "done" } : x)) }).get("p4"), "ready");
assert.equal(statuses({ blocks: [blk("lone", "prompt", 0, 0)], frames: [], links: [] }).get("lone"), "ready", "a step with nothing before it is Ready");
step("status of a step");

// a frame stands for every block in it, from and into
const fr = { blocks: [blk("a", "prompt", 0, 0), blk("b", "prompt", 0, 0, { frame: "f" }), blk("c", "prompt", 0, 0, { frame: "f" })], frames: [{ id: "f", title: "F", x: 0, y: 0, w: 1, h: 1 }], links: [lnk("1", "a", "f"), lnk("2", "f", "a")] };
assert.deepEqual(orderEdges(fr), [["a", "b"], ["a", "c"], ["b", "a"], ["c", "a"]]);
step("order edges through a frame");

// run order: the order links, ties by place (rows first); the cycle's members and unlinked blocks come last
const ord = { blocks: [blk("c", "prompt", 0, 300), blk("a", "prompt", 0, 0), blk("b", "prompt", 0, 100), blk("z", "prompt", 500, 0)], frames: [], links: [lnk("1", "a", "b"), lnk("2", "b", "c")] };
assert.deepEqual(runOrder(ord).map((x) => x.id), ["a", "z", "b", "c"]);
assert.equal(stepFrom(runOrder(ord), new Set(), 1).id, "a"); assert.equal(stepFrom(runOrder(ord), new Set(), -1).id, "c");
assert.equal(stepFrom(runOrder(ord), new Set(["c"]), 1).id, "a", "Tab wraps round"); assert.equal(stepFrom(runOrder(ord), new Set(["a"]), -1).id, "c");
assert.equal(stepFrom([], new Set(), 1), null);
step("run order, and Tab through it");

// attached: a Spec or Reference linked either way, each once
const att = { blocks: [blk("p", "prompt", 0, 0), blk("s", "spec", 0, 0), blk("r", "reference", 0, 0), blk("n", "note", 0, 0)], frames: [], links: [lnk("1", "s", "p"), lnk("2", "p", "s"), lnk("3", "p", "r"), lnk("4", "n", "p")] };
assert.deepEqual(attachedOf(att, "p").map((x) => x.id), ["s", "r"]);
step("attached blocks");

// links through a collapsed frame: both ends hidden in it draw nothing; one end hidden meets the frame's edge; the sides used include the hidden ones
const col = { blocks: [blk("a", "prompt", 100, 100, { frame: "f" }), blk("b", "prompt", 300, 100, { frame: "f" }), blk("o", "prompt", 700, 100)], frames: [{ id: "f", title: "F", x: 50, y: 50, w: 400, h: 200, collapsed: true }],
  links: [lnk("in", "a", "b"), lnk("out", "b", "o"), lnk("lost", "b", "zzz")] };
const cx = indexOf(col);
assert.equal(linkPath(col.links[0], cx), "", "both ends in the same collapsed frame"); assert.equal(linkPath(col.links[2], cx), "", "an end that is not there");
assert.equal(linkPath(col.links[1], cx), "M450,67C575,67 575,144 700,144", "leaves from the frame's right edge, 17px down");
assert.deepEqual([...usedSides(col, cx).get("f")], ["r"], "the collapsed frame shows the side its hidden blocks link from");
step("links and ports with a collapsed frame");

// everything at once
const d = derive(col);
assert.deepEqual([d.paths.map((x) => x.id), d.steps.map((x) => x.id), d.counts.get("f"), d.status.get("o")], [["out"], ["o"], "0/2", "todo"]);
step("derive");
console.log("\nlinkshell-geometry: all ok");
