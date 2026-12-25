// The canvas's plain arithmetic: no React, no DOM, no network. Anchors and curves of the links, bounds, fit, the minimap's mapping, what is under a point,
// the run order and the status of a step. Checked in node on its own (tests/linkshell-geometry.mjs). Relative imports are types only, so node runs this file as it is.
import { curveBasis, line } from "d3";
import type { Block, Box, Frame, Link, Plan, Side, Status, View } from "./types";

export const GRID = 18, MIN_K = 0.2, MAX_K = 2, FIT_MAX = 1.25, FIT_PAD = 64, COLLAPSED = 34;
export type Pt = [number, number];

export const frameHeight = (f: Frame) => (f.collapsed ? COLLAPSED : f.h);
export const frameBox = (f: Frame): Box => ({ x: f.x, y: f.y, w: f.w, h: frameHeight(f) });
export const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

/** Lookups by id, made once for a plan. */
export type Index = { blocks: Map<string, Block>; frames: Map<string, Frame> };
export const indexOf = (p: Plan): Index => ({ blocks: new Map(p.blocks.map((b) => [b.id, b])), frames: new Map(p.frames.map((f) => [f.id, f])) });
/** The frame a block sits in, when it is collapsed: the block is hidden then. */
export const hiddenIn = (ix: Index, b: Block) => { const f = b.frame ? ix.frames.get(b.frame) : undefined; return f?.collapsed ? f : undefined; };

// ---------- order and status (the same rules as backend/linkshell.py: `order_edges`, `status_of`, `_parts`) ----------
/** The order links as [from, to] block pairs. A link may start or end at a frame: from a frame means "after every block in it", into a frame "before every block in it". */
export function orderEdges(p: Plan): [string, string][] {
  const m = new Map(p.frames.map((f) => [f.id, p.blocks.filter((b) => b.frame === f.id).map((b) => b.id)]));
  return p.links.flatMap((l) => (m.get(l.from) ?? [l.from]).flatMap((a) => (m.get(l.to) ?? [l.to]).filter((b) => b !== a).map((b): [string, string] => [a, b])));
}
/** done | skipped | ready | todo. Ready is never stored: a To do step is Ready when every block before it (a Prompt or the Brief) is Done or Skipped. */
export function statuses(p: Plan): Map<string, Status> {
  const by = new Map(p.blocks.map((b) => [b.id, b])), edges = orderEdges(p), out = new Map<string, Status>();
  for (const b of p.blocks) {
    if (b.status === "done" || b.status === "skipped") out.set(b.id, b.status);
    else out.set(b.id, b.type === "prompt" && ready(by, edges, b.id) ? "ready" : "todo");
  }
  return out;
}
function ready(by: Map<string, Block>, edges: [string, string][], id: string) {
  return edges.filter(([a, t]) => t === id && ["prompt", "start"].includes(by.get(a)?.type ?? "")).every(([a]) => ["done", "skipped"].includes(by.get(a)?.status ?? ""));
}
/** The Specs and References linked to a Prompt, in either direction (the canvas draws no arrows), each once. */
export function attachedOf(p: Plan, id: string): Block[] {
  const by = new Map(p.blocks.map((b) => [b.id, b])), seen = new Set<string>(), out: Block[] = [];
  for (const l of p.links) {
    const o = l.to === id ? l.from : l.from === id ? l.to : null, s = o ? by.get(o) : undefined;
    if (s && (s.type === "spec" || s.type === "reference") && !seen.has(s.id)) { seen.add(s.id); out.push(s); }
  }
  return out;
}
/** Block id -> position in the run order (order links, ties by where the block is). Blocks that are on no path come last. */
export function runIndex(p: Plan): Map<string, number> {
  const indeg = new Map(p.blocks.map((b) => [b.id, 0])), out = new Map<string, string[]>(p.blocks.map((b) => [b.id, []])), by = new Map(p.blocks.map((b) => [b.id, b]));
  for (const [a, t] of orderEdges(p)) { if (!indeg.has(a) || !indeg.has(t)) continue; indeg.set(t, indeg.get(t)! + 1); out.get(a)!.push(t); }
  const key = (id: string) => by.get(id)!.y * 1e4 + by.get(id)!.x, queue = [...indeg].filter(([, n]) => !n).map(([id]) => id).sort((a, b) => key(a) - key(b)), idx = new Map<string, number>();
  while (queue.length) {
    const i = queue.shift()!;
    idx.set(i, idx.size);
    for (const j of out.get(i)!) { indeg.set(j, indeg.get(j)! - 1); if (!indeg.get(j)) queue.push(j); }
    queue.sort((a, b) => key(a) - key(b));
  }
  for (const b of p.blocks) if (!idx.has(b.id)) idx.set(b.id, 1e6);
  return idx;
}
/** The Prompt blocks in the order to run them (the order Tab walks through). */
export function runOrder(p: Plan): Block[] {
  const idx = runIndex(p);
  return p.blocks.filter((b) => b.type === "prompt").sort((a, b) => idx.get(a.id)! - idx.get(b.id)!);
}
/** The next (dir 1) or previous (dir -1) visible step from the selection, wrapping round; null without steps. */
export function stepFrom(steps: Block[], selected: ReadonlySet<string>, dir: 1 | -1): Block | null {
  if (!steps.length) return null;
  const cur = steps.findIndex((b) => selected.has(b.id));
  return steps[cur < 0 ? (dir > 0 ? 0 : steps.length - 1) : (cur + dir + steps.length) % steps.length];
}

// ---------- links ----------
const NORM: Record<Side, Pt> = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };
type End = { x: number; y: number; w: number; h: number; frame?: string };
/** Where a link meets a block (or frame) on side `sd`: its port, or the frame's edge when the block is hidden in a collapsed frame. */
export function anchor(e: End, sd: Side, hiddenFrame?: Frame): Pt {
  if (hiddenFrame) return sd === "r" || sd === "b" ? [hiddenFrame.x + hiddenFrame.w, hiddenFrame.y + 17] : [hiddenFrame.x, hiddenFrame.y + 17];
  return sd === "r" ? [e.x + e.w, e.y + e.h / 2] : sd === "l" ? [e.x, e.y + e.h / 2] : sd === "t" ? [e.x + e.w / 2, e.y] : [e.x + e.w / 2, e.y + e.h];
}
const basis = line().curve(curveBasis);
const r1 = (n: number) => Math.round(n * 10) / 10;
const cubic = (x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number) => `M${r1(x1)},${r1(y1)}C${r1(c1x)},${r1(c1y)} ${r1(c2x)},${r1(c2y)} ${r1(x2)},${r1(y2)}`;
/** A smooth S-curve right to left; when the target sits behind the source on the same row, out, round the gap above the target's frame, and in. `frame` is the target's frame (a box). */
export function route(x1: number, y1: number, x2: number, y2: number, target: End | null, frame?: Frame): string {
  if (x2 - x1 < 12 && target && Math.abs(y2 - y1) <= 60) {
    const ym = frame ? frame.y - 40 : Math.max(y1, y2) + 60;
    return basis([[x1, y1], [x1 + 40, y1], [x1 + 40, ym], [x2 - 40, ym], [x2 - 40, y2], [x2, y2]])!;
  }
  const dx = x2 - x1 < 12 ? 110 : Math.min(160, Math.max(20, (x2 - x1) / 2));   // backwards and on another row: a wide S
  return cubic(x1, y1, x1 + dx, y1, x2 - dx, y2, x2, y2);
}
/** Any side to any side: a cubic curve leaving and entering along each port's outward direction. A plain right-to-left link keeps the S-curve above. */
export function curve(x1: number, y1: number, s1: Side, x2: number, y2: number, s2: Side | null, target: End | null, frame?: Frame): string {
  if (s1 === "r" && s2 === "l") return route(x1, y1, x2, y2, target, frame);
  const d = Math.min(160, Math.max(40, Math.hypot(x2 - x1, y2 - y1) / 2)), n1 = NORM[s1], n2 = s2 ? NORM[s2] : ([0, 0] as Pt);   // no side yet: the loose end of a link being dragged
  return cubic(x1, y1, x1 + n1[0] * d, y1 + n1[1] * d, x2 + n2[0] * d, y2 + n2[1] * d, x2, y2);
}
/** The path of one link, or "" when an end is missing or both ends are hidden in the same collapsed frame. */
export function linkPath(l: Link, ix: Index): string {
  const a = ix.blocks.get(l.from) ?? ix.frames.get(l.from), b = ix.blocks.get(l.to) ?? ix.frames.get(l.to);
  if (!a || !b) return "";
  const ba = ix.blocks.get(l.from), bb = ix.blocks.get(l.to), ha = ba && hiddenIn(ix, ba), hb = bb && hiddenIn(ix, bb);
  if (ha && hb && ba!.frame === bb!.frame) return "";
  const fs = l.fs || "r", ts = l.ts || "l";
  const ea: End = ix.frames.has(l.from) && !ba ? frameBox(ix.frames.get(l.from)!) : a, eb: End = ix.frames.has(l.to) && !bb ? frameBox(ix.frames.get(l.to)!) : b;
  const [x1, y1] = anchor(ea, fs, ha), [x2, y2] = anchor(eb, ts, hb);
  return curve(x1, y1, fs, x2, y2, ts, hb ? null : eb, bb && !hb && bb.frame ? ix.frames.get(bb.frame) : undefined);
}
/** The sides (t, r, b, l) of a block or frame where a link is attached. A collapsed frame also shows the links of the blocks hidden in it, on the side they leave from. */
export function usedSides(p: Plan, ix: Index): Map<string, Set<Side>> {
  const out = new Map<string, Set<Side>>(), add = (id: string, s: Side) => { let v = out.get(id); if (!v) out.set(id, (v = new Set())); v.add(s); };
  for (const l of p.links) {
    const a = ix.blocks.get(l.from), b = ix.blocks.get(l.to);
    if (a && b && hiddenIn(ix, a) && hiddenIn(ix, b) && a.frame === b.frame) continue;
    for (const [end, sd] of [[l.from, l.fs || "r"], [l.to, l.ts || "l"]] as const) {
      add(end, sd);
      const o = ix.blocks.get(end);
      if (o && hiddenIn(ix, o)) add(o.frame, sd === "r" || sd === "b" ? "r" : "l");
    }
  }
  return out;
}

// ---------- the picture ----------
/** The box round everything that is drawn (frames, and blocks that are not hidden); with `view`, also the part of the world on screen. Null for an empty plan. */
export function bounds(p: Plan, ix: Index, view?: { t: View; w: number; h: number }): Box | null {
  const xs: number[] = [], ys: number[] = [];
  for (const f of p.frames) { xs.push(f.x, f.x + f.w); ys.push(f.y, f.y + frameHeight(f)); }
  for (const b of p.blocks) if (!hiddenIn(ix, b)) { xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); }
  if (view) { xs.push((0 - view.t.x) / view.t.k, (view.w - view.t.x) / view.t.k); ys.push((0 - view.t.y) / view.t.k, (view.h - view.t.y) / view.t.k); }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
/** The view that shows the box whole, centred: zoom at most 125% and at least 20%, 64px round it. */
export function fitView(bb: Box | null, W: number, H: number): View {
  if (!bb) return { x: W / 2, y: H / 2, k: 1 };
  const k = Math.max(MIN_K, Math.min(FIT_MAX, (W - 2 * FIT_PAD) / Math.max(1, bb.w), (H - 2 * FIT_PAD) / Math.max(1, bb.h)));
  return { x: W / 2 - k * (bb.x + bb.w / 2), y: H / 2 - k * (bb.y + bb.h / 2), k };
}
/** The grid's dot spacing on screen: 18px times the zoom, doubled while under 9px. */
export function gridStep(k: number) { let s = GRID * k; while (s < 9) s *= 2; return s; }
/** The view that puts the world point (wx, wy) in the middle of a W x H stage at zoom k. */
export const centredOn = (wx: number, wy: number, W: number, H: number, k: number): View => ({ x: W / 2 - k * wx, y: H / 2 - k * wy, k });
/** Is the block (all of it) inside the stage? */
export const onScreen = (b: Box, t: View, W: number, H: number) => { const x = b.x * t.k + t.x, y = b.y * t.k + t.y; return x >= 0 && y >= 0 && x + b.w * t.k <= W && y + b.h * t.k <= H; };

/** The frame under a world point (the smallest, when frames overlap), or undefined. A collapsed frame is its header row. */
export function frameUnder(p: Plan, x: number, y: number): Frame | undefined {
  return p.frames.filter((f) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + frameHeight(f)).sort((a, b) => a.w * frameHeight(a) - b.w * frameHeight(b))[0];
}
/** The visible blocks that touch a world rectangle. */
export function blocksIn(p: Plan, ix: Index, x0: number, y0: number, x1: number, y1: number): Block[] {
  return p.blocks.filter((b) => !hiddenIn(ix, b) && b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0);
}
/** The minimap: scale and offset that put the box in a W x H picture with `pad` round it. */
export function miniMap(bb: Box, W: number, H: number, pad: number) {
  const s = Math.min((W - 2 * pad) / Math.max(1, bb.w), (H - 2 * pad) / Math.max(1, bb.h));
  return { s, ox: (W - bb.w * s) / 2 - bb.x * s, oy: (H - bb.h * s) / 2 - bb.y * s };
}
export type Mini = ReturnType<typeof miniMap>;
/** A point in the minimap as a world point. */
export const miniToWorld = (m: Mini, px: number, py: number): Pt => [(px - m.ox) / m.s, (py - m.oy) / m.s];

/** What the canvas needs of a plan, worked out once: re-made whenever the plan changes. */
export type Derived = {
  ix: Index; status: Map<string, Status>; attached: Map<string, number>; paths: { id: string; d: string }[]; used: Map<string, Set<Side>>;
  steps: Block[]; counts: Map<string, string>; bounds: Box | null;
};
export function derive(p: Plan): Derived {
  const ix = indexOf(p), status = statuses(p), attached = new Map<string, number>();
  for (const b of p.blocks) if (b.type === "prompt") attached.set(b.id, attachedOf(p, b.id).length);
  const counts = new Map<string, string>();
  for (const f of p.frames) { const steps = p.blocks.filter((b) => b.frame === f.id && b.type === "prompt"); counts.set(f.id, `${steps.filter((b) => b.status === "done").length}/${steps.length}`); }
  return {
    ix, status, attached, used: usedSides(p, ix), counts, bounds: bounds(p, ix),
    paths: p.links.map((l) => ({ id: l.id, d: linkPath(l, ix) })).filter((x) => x.d),
    steps: runOrder(p).filter((b) => !hiddenIn(ix, b)),
  };
}

/** A cheaper `derive` while blocks or frames are being dragged: only positions change, so the status, counts, sides and run order are the earlier ones, and only the links that touch
 *  a moved block or frame are drawn again. The full `derive` follows when the drag ends. */
export function deriveMoving(p: Plan, prev: Derived, moved: ReadonlySet<string>): Derived {
  const ix = indexOf(p), before = new Map(prev.paths.map((x) => [x.id, x.d]));
  const paths = p.links.map((l) => ({ id: l.id, d: moved.has(l.from) || moved.has(l.to) || !before.has(l.id) ? linkPath(l, ix) : before.get(l.id)! })).filter((x) => x.d);
  return { ...prev, ix, paths, bounds: bounds(p, ix) };
}
