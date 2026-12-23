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
  const sum = (xs: { w: number }[]) => xs.reduce((a, l) => a + l.w, 0), wide = live.map((l) => ({ ...l, w: Math.max(MIN, l.v * k) }));
  const nodes: FlowNode[] = raw.map((n) => {
    const out = wide.filter((l) => l.s === n.id), into = wide.filter((l) => l.t === n.id), prompts = out.length ? out : into;
    return { ...n, x: columns[n.col], y: 0, h: Math.max(sum(out), sum(into), MIN), total: prompts.reduce((a, l) => a + l.v, 0) };
  });
  let bottom = 0;
  for (const c of [0, 1, 2]) { let y = TOP; for (const n of nodes.filter((x) => x.col === c)) { n.y = y; y += n.h + GAP; } bottom = Math.max(bottom, y - GAP); }
  const byId = new Map(nodes.map((n) => [n.id, n])), out = new Map<string, number>(), into = new Map<string, number>();
  const links = wide.map((l): FlowLink => {
    const from = byId.get(l.s)!, to = byId.get(l.t)!, a = out.get(l.s) ?? 0, b = into.get(l.t) ?? 0;
    out.set(l.s, a + l.w); into.set(l.t, b + l.w);
    return { from, to, v: l.v, w: l.w, y0: from.y + a + l.w / 2, y1: to.y + b + l.w / 2, branch: l.branch };
  });
  return { nodes, links, height: Math.max(h, bottom + TOP), room, columns };
}
