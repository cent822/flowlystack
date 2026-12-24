// Lifecycle 1, the layout of the flow (today's chart, ../frontend/js/gallery/charts/sankey.js: own layout, no plugin). Plain functions, no drawing: two sources (prompts
// captured in the Library, prompts written in Studio) flow into what became of them (kept as captured, titled or tagged, starred; Studio by status) and then into
// "edited later" or "never edited". A flow thinner than MIN pixels is drawn MIN thick so that it stays visible; a group with nothing in it has no flow.
import type { Life, Row } from "../data";

export const MIN = 4, NODE = 12, PAD = 14, GAP = 14, TOP = 16;
/** Library, Studio and the last column. S7-R16: colours no agent has (the agents are orange, blue and green on the next card). */
export type Branch = "L" | "S" | "X";
export type FlowNode = { id: string; name: string; col: 0 | 1 | 2; branch: Branch; /** a Library group (0 kept, 1 titled or tagged, 2 starred): the only nodes that can be clicked */ group?: 0 | 1 | 2;
  x: number; y: number; h: number; /** the prompts that go through it */ total: number };
export type FlowLink = { from: FlowNode; to: FlowNode; v: number; w: number; y0: number; y1: number; branch: Branch };
export type Flow = { nodes: FlowNode[]; links: FlowLink[]; height: number; room: number; columns: [number, number, number] };

/** The arithmetic that both flows share (this one and the Use flow of Documents mode): a link is `v * k` thick but at least `min`; a node is as tall as the thicker of what leaves
 *  and what enters it (at least `min`); the nodes of a column are stacked from `top` with `gap` between them; a link enters and leaves a node one after the other. `order`:
 *  how the nodes of a column are sorted (the order they were given in, by default); `byPosition`: links take their place on a node in the order of where the other end is,
 *  which keeps them from crossing more than they must. */
export type StackNode = { id: string; col: number };
export type StackPair = { s: string; t: string; v: number };
export type StackOptions<N> = { k: number; min: number; gap: number; top: number; columns: number[]; order?: (a: N & StackBox, b: N & StackBox) => number; byPosition?: boolean };
export type StackBox = { x: number; y: number; h: number; /** the items that go through it */ total: number };
export function stackFlow<N extends StackNode, P extends StackPair>(raw: N[], pairs: P[], o: StackOptions<N>) {
  const sum = (xs: { w: number }[]) => xs.reduce((a, l) => a + l.w, 0), wide = pairs.map((l) => ({ ...l, w: Math.max(o.min, l.v * o.k) }));
  const nodes = raw.map((n): N & StackBox => {
    const out = wide.filter((l) => l.s === n.id), into = wide.filter((l) => l.t === n.id), items = out.length ? out : into;
    return { ...n, x: o.columns[n.col], y: 0, h: Math.max(sum(out), sum(into), o.min), total: items.reduce((a, l) => a + l.v, 0) };
  });
  let bottom = 0;
  for (const c of new Set(raw.map((n) => n.col))) {
    let y = o.top;
    for (const n of nodes.filter((x) => x.col === c).sort(o.order ?? (() => 0))) { n.y = y; y += n.h + o.gap; }
    bottom = Math.max(bottom, y - o.gap);
  }
  const byId = new Map(nodes.map((n) => [n.id, n])), out = new Map<string, number>(), into = new Map<string, number>();
  type Link = (typeof wide)[number] & { y0: number; y1: number };
  const links = wide.map((l): Link => ({ ...l, y0: 0, y1: 0 }));
  const first = o.byPosition ? [...links].sort((p, q) => byId.get(p.s)!.y - byId.get(q.s)!.y || byId.get(p.t)!.y - byId.get(q.t)!.y) : links;
  const second = o.byPosition ? [...links].sort((p, q) => byId.get(p.t)!.y - byId.get(q.t)!.y || byId.get(p.s)!.y - byId.get(q.s)!.y) : links;
  for (const l of first) { const a = out.get(l.s) ?? 0; l.y0 = byId.get(l.s)!.y + a + l.w / 2; out.set(l.s, a + l.w); }
  for (const l of second) { const b = into.get(l.t) ?? 0; l.y1 = byId.get(l.t)!.y + b + l.w / 2; into.set(l.t, b + l.w); }
  return { nodes, links, bottom };
}

/** Which Library group a prompt is in: kept as captured, titled or tagged (not starred), or starred. */
export const libraryGroup = (r: Pick<Row, "title" | "tags" | "star">): 0 | 1 | 2 => (r.star ? 2 : r.title || r.tags.length ? 1 : 0);

/** `w`, `h`: the card's width and the least height. The height grows only if the nodes need more than it. */
export function layoutFlow(life: Life, w: number, h: number): Flow {
  const room = Math.min(150, Math.max(70, w * 0.3)), columns: [number, number, number] = [PAD, (PAD + w - NODE - room) / 2, w - NODE - room];
  type Raw = Omit<FlowNode, "x" | "y" | "h" | "total">;
  const raw: Raw[] = [{ id: "L", name: "Captured in Library", col: 0, branch: "L" }, { id: "S", name: "Written in Studio", col: 0, branch: "S" }];
  const pairs: { s: string; t: string; v: number; branch: Branch }[] = [];
  life.lib_groups.forEach((g, i) => {
    const id = "lg" + i;
    raw.push({ id, name: g.name, col: 1, branch: "L", group: i as 0 | 1 | 2 });
    pairs.push({ s: "L", t: id, v: g.n, branch: "L" }, { s: id, t: "E", v: g.edited, branch: "L" }, { s: id, t: "N", v: g.n - g.edited, branch: "L" });
  });
  life.stu_groups.forEach((g, i) => {
    const id = "sg" + i;
    raw.push({ id, name: `Studio: ${g.name}`, col: 1, branch: "S" });
    pairs.push({ s: "S", t: id, v: g.n, branch: "S" }, { s: id, t: "E", v: g.edited, branch: "S" }, { s: id, t: "N", v: g.n - g.edited, branch: "S" });
  });
  raw.push({ id: "E", name: "Edited later", col: 2, branch: "X" }, { id: "N", name: "Never edited", col: 2, branch: "X" });
  const live = pairs.filter((l) => l.v > 0), k = ((h - 60) / Math.max(1, life.library + life.studio)) * 0.8;
  const stacked = stackFlow(raw, live, { k, min: MIN, gap: GAP, top: TOP, columns });
  const nodes: FlowNode[] = stacked.nodes, byId = new Map(nodes.map((n) => [n.id, n]));
  const links = stacked.links.map((l): FlowLink => ({ from: byId.get(l.s)!, to: byId.get(l.t)!, v: l.v, w: l.w, y0: l.y0, y1: l.y1, branch: l.branch }));
  const bottom = stacked.bottom;
  return { nodes, links, height: Math.max(h, bottom + TOP), room, columns };
}
