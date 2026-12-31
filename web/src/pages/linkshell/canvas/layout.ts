// Tidy up: each frame (phase) is laid out left to right on its own from the links between its own blocks (dagre), the frames are stacked top to bottom in run order (the earliest
// step each one holds), and blocks outside every frame go in a row at the top. Every link goes back to right-to-left. The same rules as the released app's layout.js;
// the dagre build is newer, so a block can land a few pixels differently. A plain function: the plan in, the next plan out.
import dagre from "@dagrejs/dagre";
import { runIndex } from "./geometry.ts";
import { snap } from "./edit.ts";
import type { Block, Frame, Plan } from "./types";

const PAD = { l: 30, r: 30, t: 40, b: 30 }, FRAME_GAP = 60, START = { x: 30, y: 40 };

/** Positions the blocks (relative to 0, 0) left to right by the links between them; returns them with the size used. */
function layer(blocks: Block[], links: Plan["links"]): { blocks: Block[]; w: number; h: number } {
  const g = new dagre.graphlib.Graph(), ids = new Set(blocks.map((b) => b.id));
  g.setGraph({ rankdir: "LR", nodesep: 40, ranksep: 80, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const b of blocks) g.setNode(b.id, { width: b.w, height: b.h });
  for (const l of links) if (ids.has(l.from) && ids.has(l.to) && !g.hasEdge(l.from, l.to)) g.setEdge(l.from, l.to, { weight: 3 });   // every link is an order link
  dagre.layout(g);
  const at = blocks.map((b) => { const n = g.node(b.id); return { ...b, x: snap(n.x - b.w / 2), y: snap(n.y - b.h / 2) }; });
  const x0 = Math.min(...at.map((b) => b.x)), y0 = Math.min(...at.map((b) => b.y)), moved = at.map((b) => ({ ...b, x: b.x - x0, y: b.y - y0 }));
  return { blocks: moved, w: Math.max(...moved.map((b) => b.x + b.w)), h: Math.max(...moved.map((b) => b.y + b.h)) };
}

export function tidy(plan: Plan): Plan {
  let y = START.y;
  const idx = runIndex(plan), known = new Set(plan.frames.map((f) => f.id)), placed = new Map<string, Block>(), frames = new Map<string, Frame>();
  const first = (f: Frame) => Math.min(...plan.blocks.filter((b) => b.frame === f.id && (b.type === "prompt" || b.type === "start")).map((b) => idx.get(b.id)!), 1e7);   // the steps decide; notes and specs have no order links
  const place = (blocks: Block[], frame?: Frame) => {
    if (!blocks.length) return;
    const size = layer(blocks, plan.links), ox = START.x + (frame ? PAD.l : 0), oy = y + (frame ? PAD.t : 0);
    for (const b of size.blocks) placed.set(b.id, { ...b, x: b.x + ox, y: b.y + oy });
    if (frame) frames.set(frame.id, { ...frame, x: START.x, y, w: size.w + PAD.l + PAD.r, h: size.h + PAD.t + PAD.b });
    y = oy + size.h + (frame ? PAD.b : 0) + FRAME_GAP;
  };
  place(plan.blocks.filter((b) => !b.frame || !known.has(b.frame)));
  for (const f of [...plan.frames].sort((a, b) => first(a) - first(b) || a.y - b.y || a.x - b.x)) place(plan.blocks.filter((b) => b.frame === f.id), f);
  return {
    blocks: plan.blocks.map((b) => placed.get(b.id) ?? b), frames: plan.frames.map((f) => frames.get(f.id) ?? f),
    links: plan.links.map(({ fs: _a, ts: _b, ...l }) => l),   // Tidy up lays out left to right, so every link goes back to right-to-left
  };
}
