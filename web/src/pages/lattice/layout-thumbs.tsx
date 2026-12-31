// The five small pictures of the Layout picker (step 4): each drawn from the REAL layout (`place()` of the engine, and a short deterministic force run for Organic) on a made-up graph:
// three projects of 12, 8 and 5 prompts chained in sessions of three, and three references that link some of them. Nothing here reads the user's data and no user text is drawn. Dots take
// the user's colours or the Lattice's Theme 02 table (colours.ts), lines `muted`, so day and night both read; in the Tree the lines that are not a branch are faint, as on the board. Made once and reused.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3";
import { memo } from "react";
import { useDark } from "@/lib/theme";
import { nodeColour, useOverrides } from "./colours";
import { type LLink, type LNode, type LayoutName, type Pt, place } from "./engine/layouts";

const W = 132, H = 88, PAD = 9;
type DNode = LNode & { r: number };

function demo() {
  const nodes: DNode[] = [], links: LLink[] = [];
  const add = (id: string, t: string, d: number) => nodes.push({ id, t, d, r: t === "project" ? 4 : 2.4 });
  for (const [p, n] of [["a", 12], ["b", 8], ["c", 5]] as const) {
    add("project:" + p, "project", n);
    for (let i = 0; i < n; i++) {
      const id = `${p}-${String(i).padStart(2, "0")}`;
      add(id, "prompt", 2);
      links.push({ s: id, t: "project:" + p, k: "in_project" });
      if (i % 3) links.push({ s: `${p}-${String(i - 1).padStart(2, "0")}`, t: id, k: "followed_by" });
    }
  }
  for (const [r, x, y] of [["ref:1", "a-01", "b-01"], ["ref:2", "a-05", "c-01"], ["ref:3", "b-04", "c-03"]] as const) {
    add(r, "reference", 2);
    links.push({ s: x, t: r, k: "refers_to" }, { s: y, t: r, k: "refers_to" });
  }
  return { nodes, links };
}

/** Where each node of the demo sits for one layout. Organic: a short, deterministic force run with the board's forces in spirit. */
function positions(kind: LayoutName, g: ReturnType<typeof demo>): { pos: Map<string, Pt>; parent?: Map<string, string> } {
  if (kind === "organic") {
    const ns = g.nodes.map((n) => ({ id: n.id, r: n.r })) as (DNode & { x?: number; y?: number })[], ls = g.links.map((l) => ({ source: l.s, target: l.t }));
    const sim = forceSimulation(ns).stop().force("link", forceLink(ls).id((d) => (d as DNode).id).distance(14).strength(0.5)).force("charge", forceManyBody().strength(-30))
      .force("x", forceX(0).strength(0.05)).force("y", forceY(0).strength(0.05)).force("collide", forceCollide((d) => (d as DNode).r + 1));
    for (let i = 0; i < 220; i++) sim.tick();
    return { pos: new Map(ns.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }])) };
  }
  const pos = place(kind, { nodes: g.nodes, links: g.links, root: "project:a" });
  return { pos, parent: pos.parent };
}

type Dot = { x: string; y: string; r: number; t: string };
type Pic = { lines: { x1: string; y1: string; x2: string; y2: string; o: number }[]; dots: Dot[] };
function picture(kind: LayoutName, g: ReturnType<typeof demo>): Pic {
  const { pos, parent } = positions(kind, g);
  const pts = g.nodes.map((n) => pos.get(n.id)).filter((p): p is Pt => !!p);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const s = Math.min((W - 2 * PAD) / Math.max(1, Math.max(...xs) - x0), (H - 2 * PAD) / Math.max(1, Math.max(...ys) - y0));
  const cx = (W - s * (Math.max(...xs) - x0)) / 2, cy = (H - s * (Math.max(...ys) - y0)) / 2;
  const X = (p: Pt) => (cx + (p.x - x0) * s).toFixed(1), Y = (p: Pt) => (cy + (p.y - y0) * s).toFixed(1);
  const lines = g.links.filter((l) => pos.get(l.s) && pos.get(l.t)).map((l) => {
    const a = pos.get(l.s)!, b = pos.get(l.t)!, off = !!parent && parent.get(l.t) !== l.s && parent.get(l.s) !== l.t;   // in the Tree a cross line is faint, as on the board
    return { x1: X(a), y1: Y(a), x2: X(b), y2: Y(b), o: off ? 0.12 : 0.45 };
  });
  const dots = g.nodes.filter((n) => pos.get(n.id)).map((n) => ({ x: X(pos.get(n.id)!), y: Y(pos.get(n.id)!), r: n.t === "project" ? 3.6 : n.t === "reference" ? 2.6 : 2, t: n.t }));
  return { lines, dots };
}

const made = new Map<LayoutName, Pic>();
let graph: ReturnType<typeof demo> | undefined;
const pictureOf = (kind: LayoutName) => {
  let p = made.get(kind);
  if (!p) { p = picture(kind, (graph ??= demo())); made.set(kind, p); }
  return p;
};

export const Thumb = memo(function Thumb({ kind }: { kind: LayoutName }) {
  const { lines, dots } = pictureOf(kind), dark = useDark(), o = useOverrides();   // the dots follow the user's own colours (L8-R15, step 5b)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" data-thumb={kind} className="block size-full text-(--soft)">
      {lines.map((l, i) => <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="currentColor" strokeWidth={0.7} opacity={l.o} />)}
      {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={nodeColour(d.t, undefined, dark, o)} />)}
    </svg>
  );
});
