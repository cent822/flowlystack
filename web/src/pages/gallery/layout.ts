// The two layouts of the Vocabulary slide, as plain functions. They run once for a snapshot and a width (the callers keep the result), so a
// change of filter only changes opacity and nothing moves. Today's rules: ../frontend/js/gallery/charts/cloud.js and network.js.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, max, min, scaleSqrt, type SimulationNodeDatum } from "d3";
import type { Snapshot, Term } from "./data";
import { textWidth } from "./measure";

export type Word = { t: Term; fs: number; x: number; y: number };
/** Words by score, 13 to 46px by the square root, each at the first place on an elliptical spiral where it touches no other. A word that fits nowhere is left out. */
export function cloudLayout(terms: Term[], w: number, h: number): Word[] {
  const size = scaleSqrt([min(terms, (t) => t.score)!, max(terms, (t) => t.score)!], [13, 46]), placed: { x0: number; x1: number; y0: number; y1: number }[] = [], out: Word[] = [];
  for (const t of [...terms].sort((a, b) => b.score - a.score)) {
    const fs = size(t.score), tw = textWidth(t.w, fs) + 8, th = fs * 1.02;
    for (let a = 0; a < 3000; a++) {
      const r = a * 0.55, ang = a * 0.33, cx = w / 2 + Math.cos(ang) * r * 1.7, cy = h / 2 + Math.sin(ang) * r;
      const b = { x0: cx - tw / 2, x1: cx + tw / 2, y0: cy - th / 2, y1: cy + th / 2 };
      if (b.x0 < 4 || b.x1 > w - 4 || b.y0 < 4 || b.y1 > h - 4) continue;
      if (placed.some((p) => !(b.x1 < p.x0 || b.x0 > p.x1 || b.y1 < p.y0 || b.y0 > p.y1))) continue;
      placed.push(b);
      out.push({ t, fs, x: cx, y: cy });
      break;
    }
  }
  return out;
}

export type Node = SimulationNodeDatum & { w: string; df: number; cluster: number; r: number; x: number; y: number };   // x and y are made by the layout
export type Link = { source: Node; target: Node; j: number; n: number };
/** Words as nodes (size = prompts), a link for two words that share prompts; 400 ticks of a force layout, once, drawn still. `bigger`: the 24 biggest words, which get a label. */
export function networkLayout(net: Snapshot["network"], w: number, h: number) {
  const nodes = net.nodes.map((n) => ({ ...n, r: 4 + Math.sqrt(n.df) * 0.5 })) as Node[],   // no place yet: the simulation starts them on a spiral, as today's chart does
     by = new Map(nodes.map((n) => [n.w, n]));
  const links: Link[] = net.edges.flatMap((e) => { const source = by.get(e.a), target = by.get(e.b); return source && target ? [{ source, target, j: e.j, n: e.n }] : []; });
  const sim = forceSimulation<Node>(nodes).force("link", forceLink<Node, Link>(links).distance((l) => Math.max(30, 110 - l.j * 200)).strength((l) => 0.05 + l.j * 0.6)).force("charge", forceManyBody().strength(-320))
    .force("x", forceX(w / 2).strength(0.06)).force("y", forceY(h / 2).strength(0.12)).force("collide", forceCollide<Node>((n) => n.r + 24)).stop();
  for (let i = 0; i < 400; i++) sim.tick();
  for (const n of nodes) { n.x = Math.max(n.r + 8, Math.min(w - n.r - 56, n.x)); n.y = Math.max(n.r + 8, Math.min(h - n.r - 8, n.y)); }
  const bigger = new Set([...nodes].sort((a, b) => b.df - a.df).slice(0, 24).map((n) => n.w));
  return { nodes, links, bigger };
}
