// What editing a plan does, as plain functions: each takes a plan and gives the next one (the old plan is never changed, so the cards that did not change stay as they are),
// no React, no DOM, no network. The words of the refusals are today's. Checked in node on its own (tests/linkshell-edit-pure.mjs). Relative imports of code carry
// the .ts ending so node runs this file as it is; the ones of types are erased.
import { frameHeight, hiddenIn, indexOf, orderEdges } from "./geometry.ts";
import type { Block, BlockType, Frame, Plan, Side } from "./types";

export const snap = (v: number) => Math.round(v / 10) * 10;
/** Ids become file names on the server: letters, digits and a dash. */
export const newId = (p: "b" | "l" | "f") => p + "-" + [...crypto.getRandomValues(new Uint8Array(4))].map((n) => n.toString(16).padStart(2, "0")).join("");

export type AddType = "prompt" | "spec" | "reference" | "note";
/** Title, width and height of a new block. */
export const NEW: Record<AddType, [string, number, number]> = {
  prompt: ["New prompt", 190, 88], spec: ["New spec", 170, 70], reference: ["New reference", 170, 70], note: ["Sticky note. Double-click to edit.", 240, 80],
};
export const NEW_FRAME = { title: "New phase", w: 300, h: 200 };
export const OPPOSITE: Record<Side, Side> = { r: "l", l: "r", t: "b", b: "t" };
export const MIN_FRAME = { w: 160, h: 100 };
export const HISTORY = 100;

type Spot = { x: number; y: number; w: number; h: number };
/** The expanded frame whose area holds the centre of the box ("" for none). A collapsed frame is only its header row and takes nothing in. */
export const frameAt = (frames: Frame[], b: Spot) => frames.find((f) => !f.collapsed && b.x + b.w / 2 > f.x && b.x + b.w / 2 < f.x + f.w && b.y + b.h / 2 > f.y && b.y + b.h / 2 < f.y + f.h)?.id ?? "";

/** The nearest spot (on the 10px grid, in steps of 30) where a new block does not sit on another one, or its own place when that is free. */
export function freeSpot(plan: Plan, b: Spot): { x: number; y: number } {
  const ix = indexOf(plan), seen = plan.blocks.filter((o) => !hiddenIn(ix, o));
  const clash = (x: number, y: number) => seen.some((o) => x < o.x + o.w + 20 && x + b.w + 20 > o.x && y < o.y + o.h + 20 && y + b.h + 20 > o.y);
  if (!clash(b.x, b.y)) return { x: b.x, y: b.y };
  for (let r = 1; r <= 40; r++) {
    const ring: [number, number][] = [];
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([dx, dy]);
    ring.sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]));
    const hit = ring.find(([dx, dy]) => !clash(b.x + dx * 30, b.y + dy * 30));
    if (hit) return { x: snap(b.x + hit[0] * 30), y: snap(b.y + hit[1] * 30) };
  }
  return { x: b.x, y: b.y };
}

/** A frame that opens again needs its full area: blocks outside every frame that overlap it move out, each by the shortest way, to 30px beside it. `f` is the frame as it opens. */
export function pushOut(blocks: Block[], ix: ReturnType<typeof indexOf>, f: Frame): Block[] {
  const m = 30;
  return blocks.map((o) => {
    if (o.frame || hiddenIn(ix, o) || !(o.x < f.x + f.w && o.x + o.w > f.x && o.y < f.y + f.h && o.y + o.h > f.y)) return o;
    const way = [[f.x - m - (o.x + o.w), 0], [f.x + f.w + m - o.x, 0], [0, f.y - m - (o.y + o.h)], [0, f.y + f.h + m - o.y]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
    return { ...o, x: snap(o.x + way[0]), y: snap(o.y + way[1]) };
  });
}
/** The chevron of a frame: collapse it, or open it and push out what overlaps. */
export function toggleFrame(plan: Plan, id: string): Plan {
  const f = plan.frames.find((x) => x.id === id);
  if (!f) return plan;
  const next = { ...f, collapsed: !f.collapsed }, frames = plan.frames.map((x) => (x === f ? next : x));
  if (next.collapsed) return { ...plan, frames };
  return { ...plan, frames, blocks: pushOut(plan.blocks, indexOf({ ...plan, frames }), next) };
}

// ---------- links ----------
type End = { id: string; x: number; y: number; w: number; h: number; type?: BlockType; frame?: string };
/** A link end: a block, or a frame (as a box with no `type`; a collapsed one is its header row). */
export function endOf(plan: Plan, id: string): End | undefined {
  const b = plan.blocks.find((x) => x.id === id);
  if (b) return b;
  const f = plan.frames.find((x) => x.id === id);
  return f && { id: f.id, x: f.x, y: f.y, w: f.w, h: frameHeight(f) };
}
/** Would a link from `from` to `to` make the order go round in a circle? (A frame stands for every block in it.) */
function makesLoop(plan: Plan, from: string, to: string) {
  const edges = orderEdges({ ...plan, links: [...plan.links, { id: "", from, to }] }), indeg = new Map(plan.blocks.map((b) => [b.id, 0])), out = new Map<string, string[]>(plan.blocks.map((b) => [b.id, []]));
  for (const [a, t] of edges) if (indeg.has(a) && indeg.has(t)) { indeg.set(t, indeg.get(t)! + 1); out.get(a)!.push(t); }
  const stack = [...indeg].filter(([, n]) => !n).map(([id]) => id);
  let seen = 0;
  while (stack.length) { const i = stack.pop()!; seen++; for (const t of out.get(i)!) { indeg.set(t, indeg.get(t)! - 1); if (!indeg.get(t)) stack.push(t); } }
  return seen !== plan.blocks.length;
}
/** Why a link from `fromId` to `toId` is refused, in today's words; "" when it is fine. The server refuses the same things with a 400. */
export function refusal(plan: Plan, fromId: string, toId: string): string {
  const from = endOf(plan, fromId), to = endOf(plan, toId);
  if (!from || !to) return "That block no longer exists.";
  if (from.id === to.id) return "A block cannot link to itself.";
  if (to.type === "start") return "Nothing links into the Brief block.";
  if (to.type === "note" || from.type === "note") return "Sticky notes are not linked.";
  if ((!from.type && to.frame === from.id) || (!to.type && from.frame === to.id)) return "A frame cannot link to a block inside it.";
  if (plan.links.some((l) => l.from === from.id && l.to === to.id)) return "Those are already linked.";
  return makesLoop(plan, from.id, to.id) ? "That link would make a loop." : "";
}
/** The side of a box a point is nearest to (the way out of the middle). */
export function nearestSide(b: { x: number; y: number; w: number; h: number }, x: number, y: number): Side {
  const dx = (x - (b.x + b.w / 2)) / b.w, dy = (y - (b.y + b.h / 2)) / b.h;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "l" : "r") : (dy < 0 ? "t" : "b");
}
export const addLink = (plan: Plan, from: string, to: string, fs: Side, ts: Side): Plan => ({ ...plan, links: [...plan.links, { id: newId("l"), from, to, kind: "order", fs, ts }] });

// ---------- adding ----------
/** A new block of `type` at the world point (x, y), snapped, moved to a free place, in the frame its centre falls in. With `after` (the block or frame a dropped link came from) it is linked to it:
 *  to the right of it when the link leaves its right side, else centred on the point. */
export function addBlock(plan: Plan, type: AddType, x: number, y: number, after?: { id: string; x: number; w: number }, fs: Side = "r", title?: string): { plan: Plan; id: string } {
  const [t0, w, h] = NEW[type], at = { x: snap(after && fs === "r" ? Math.max(x, after.x + after.w + 60) : x - w / 2), y: snap(y - h / 2), w, h };
  const spot = freeSpot(plan, at);
  const b: Block = { id: newId("b"), type, title: title || t0, x: spot.x, y: spot.y, w, h, frame: frameAt(plan.frames, { ...spot, w, h }), ...(type === "prompt" ? { agent: "claude", status: "todo" } : {}) };
  const next = { ...plan, blocks: [...plan.blocks, b] };
  return { plan: after ? addLink(next, after.id, b.id, fs, OPPOSITE[fs]) : next, id: b.id };
}
export function addFrame(plan: Plan, x: number, y: number): { plan: Plan; id: string } {
  const f: Frame = { id: newId("f"), title: NEW_FRAME.title, x: snap(x - NEW_FRAME.w / 2), y: snap(y - NEW_FRAME.h / 2), w: NEW_FRAME.w, h: NEW_FRAME.h };
  return { plan: { ...plan, frames: [...plan.frames, f] }, id: f.id };
}
/** "<title> copy", 30px down and right, To do, in a free place. The Brief is never copied. */
export function duplicate(plan: Plan, id: string): { plan: Plan; id: string } | null {
  const o = plan.blocks.find((b) => b.id === id);
  if (!o || o.type === "start") return null;
  const b: Block = { ...JSON.parse(JSON.stringify(o)), id: newId("b"), title: o.title + " copy", x: snap(o.x + 30), y: snap(o.y + 30) };
  if (b.type === "prompt") b.status = "todo"; else delete b.status;
  delete b.status_at;
  const spot = freeSpot(plan, b);
  b.x = spot.x; b.y = spot.y; b.frame = frameAt(plan.frames, b);
  return { plan: { ...plan, blocks: [...plan.blocks, b] }, id: b.id };
}

// ---------- moving and sizing ----------
const same = (ids: ReadonlySet<string>) => (b: Block) => ids.has(b.id);
/** Blocks moved by (dx, dy). Their frames are not worked out here (see `settle`). */
export function moveBlocks(plan: Plan, ids: ReadonlySet<string>, dx: number, dy: number): Plan {
  if (!dx && !dy) return plan;
  const is = same(ids);
  return { ...plan, blocks: plan.blocks.map((b) => (is(b) ? { ...b, x: b.x + dx, y: b.y + dy } : b)) };
}
/** A frame moved with the blocks that sit in it. */
export function moveFrame(plan: Plan, id: string, dx: number, dy: number): Plan {
  if (!dx && !dy) return plan;
  return { ...plan, frames: plan.frames.map((f) => (f.id === id ? { ...f, x: f.x + dx, y: f.y + dy } : f)), blocks: plan.blocks.map((b) => (b.frame === id ? { ...b, x: b.x + dx, y: b.y + dy } : b)) };
}
export function resizeFrame(plan: Plan, id: string, w: number, h: number): Plan {
  const f = plan.frames.find((x) => x.id === id);
  if (!f || (f.w === w && f.h === h)) return plan;
  return { ...plan, frames: plan.frames.map((x) => (x === f ? { ...f, w, h } : x)) };
}
/** After a move: each of these blocks belongs to the frame its centre is in. */
export function settle(plan: Plan, ids: ReadonlySet<string>): Plan {
  const is = same(ids);
  let changed = false;
  const blocks = plan.blocks.map((b) => { if (!is(b)) return b; const frame = frameAt(plan.frames, b); if (frame === b.frame) return b; changed = true; return { ...b, frame }; });
  return changed ? { ...plan, blocks } : plan;
}
/** After a frame was resized: a block with no frame joins the one its centre is now in. */
export function adoptFree(plan: Plan): Plan {
  let changed = false;
  const blocks = plan.blocks.map((b) => { if (b.frame) return b; const frame = frameAt(plan.frames, b); if (!frame) return b; changed = true; return { ...b, frame }; });
  return changed ? { ...plan, blocks } : plan;
}
/** The arrow keys: the chosen blocks, or the chosen frame with its blocks, move; membership is worked out again for the blocks. */
export function nudge(plan: Plan, ids: ReadonlySet<string>, frame: string, dx: number, dy: number): Plan {
  if (ids.size) return settle(moveBlocks(plan, ids, dx, dy), ids);
  return frame ? moveFrame(plan, frame, dx, dy) : plan;
}

// ---------- changing and removing ----------
export const setTitle = (plan: Plan, kind: "block" | "frame", id: string, title: string): Plan =>
  kind === "block" ? { ...plan, blocks: plan.blocks.map((b) => (b.id === id && b.title !== title ? { ...b, title } : b)) } : { ...plan, frames: plan.frames.map((f) => (f.id === id && f.title !== title ? { ...f, title } : f)) };
/** The badge: Done from anything else, To do from Done. */
export const toggleDone = (plan: Plan, id: string): Plan => ({ ...plan, blocks: plan.blocks.map((b) => (b.id === id ? { ...b, status: b.status === "done" ? "todo" : "done" } : b)) });
export const removeLink = (plan: Plan, id: string): Plan => ({ ...plan, links: plan.links.filter((l) => l.id !== id) });
/** A frame goes; its blocks stay (outside any frame) and its links go. */
export const removeFrame = (plan: Plan, id: string): Plan => ({
  ...plan, frames: plan.frames.filter((f) => f.id !== id), links: plan.links.filter((l) => l.from !== id && l.to !== id), blocks: plan.blocks.map((b) => (b.frame === id ? { ...b, frame: "" } : b)),
});
/** Blocks and their links go. The Brief is never removed: the ids that can go are told back. */
export function removeBlocks(plan: Plan, ids: ReadonlySet<string>): { plan: Plan; removed: number } {
  const go = new Set([...ids].filter((id) => plan.blocks.find((b) => b.id === id)?.type !== "start"));
  if (!go.size) return { plan, removed: 0 };
  return { plan: { ...plan, blocks: plan.blocks.filter((b) => !go.has(b.id)), links: plan.links.filter((l) => !go.has(l.from) && !go.has(l.to)) }, removed: go.size };
}
