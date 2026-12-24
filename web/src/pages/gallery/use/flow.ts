// Use 1, the layout of the flow (today's chart, ../frontend/js/gallery/charts/flow.js): documents of one file type that sit in one collection (the first one a document is in) and were,
// or were never, cited in a saved chat. The last column exists only when conversations are saved. Plain functions, no drawing; the arithmetic is lifecycle/flow.ts's `stackFlow`,
// shared with step 4's flow. A flow thinner than MIN pixels is drawn MIN thick so that it stays visible.
import type { DocRow } from "../data";
import { type StackBox, stackFlow } from "../lifecycle/flow";

export const MIN = 3, NODE = 12, PAD = 14, GAP = 12, TOP = 16;
export type UseNode = { id: string; name: string; col: 0 | 1 | 2; total: number; x: number; y: number; h: number };
export type UseLink = { from: UseNode; to: UseNode; type: string; v: number; w: number; y0: number; y1: number };
export type UseFlow = { nodes: UseNode[]; links: UseLink[]; height: number; room: number; columns: number[] };

export const OUT = { cited: "Cited in a chat", never: "Never cited" };
/** The name of the collection a document is counted under (its first one), or "none". */
export const collectionOf = (r: DocRow, names: Map<string, string>) => (r.cols[0] ? names.get(r.cols[0]) ?? r.cols[0] : "none");
export const outcomeOf = (r: DocRow) => (r.cited ? OUT.cited : OUT.never);
/** The nodes' ids are what a click selects by: the column and the name. */
export const nodeId = (col: number, name: string) => `${col}|${name}`;
/** The documents that go through a node. */
export const through = (id: string, rows: DocRow[], names: Map<string, string>) => rows.filter((r) => { const [c, ...n] = id.split("|"), name = n.join("|"); return c === "0" ? r.a === name : c === "1" ? collectionOf(r, names) === name : outcomeOf(r) === name; });

/** `rows`: the documents to draw (the ones that pass the filters); `history`: whether any chat is saved; `w`, `h`: the card's width and the least height (it grows if the nodes need more). */
export function layoutUse(rows: DocRow[], names: Map<string, string>, history: boolean, w: number, h: number): UseFlow {
  const ncol = history ? 3 : 2, room = Math.min(150, Math.max(70, w * 0.28)), span = (w - 2 * PAD - NODE - room) / Math.max(1, ncol - 1);
  const columns = Array.from({ length: ncol }, (_, c) => PAD + c * span);
  const raw = new Map<string, { id: string; name: string; col: 0 | 1 | 2 }>(), pairs = new Map<string, { s: string; t: string; v: number; type: string }>();
  const node = (col: 0 | 1 | 2, name: string) => { const id = nodeId(col, name); if (!raw.has(id)) raw.set(id, { id, name, col }); return id; };
  for (const r of rows) {
    const steps = [[node(0, r.a), node(1, collectionOf(r, names))]];
    if (history) steps.push([steps[0][1], node(2, outcomeOf(r))]);
    for (const [s, t] of steps) { const k = `${s}>${t}>${r.a}`, p = pairs.get(k) ?? { s, t, v: 0, type: r.a }; p.v++; pairs.set(k, p); }
  }
  const stacked = stackFlow([...raw.values()], [...pairs.values()], { k: ((h - 40) / Math.max(1, rows.length)) * 0.8, min: MIN, gap: GAP, top: TOP, columns, byPosition: true, order: (a, b) => b.h - a.h || a.name.localeCompare(b.name) });
  const nodes = stacked.nodes as (UseNode & StackBox)[], byId = new Map(nodes.map((n) => [n.id, n]));
  const links = stacked.links.map((l): UseLink => ({ from: byId.get(l.s)!, to: byId.get(l.t)!, type: l.type, v: l.v, w: l.w, y0: l.y0, y1: l.y1 }));
  return { nodes, links, height: Math.max(h, stacked.bottom + TOP), room, columns };
}
