// What is drawn: the snapshot cut down by the filters (today's `subset()`). In step 1 the filters are the ones the page opens with (every type, Explicit, Session order,
// Same text, Shared references and Similar on, the 5 closest above 0.40, items with no connection hidden); the controls that change them come in step 2.
import type { GNodeRow, Snapshot } from "./data";
import { LINE, type LineKey, lineKey } from "./colours";

export type Filters = {
  types: Record<string, boolean>; explicit: boolean; session: boolean; sametext: boolean; refs: boolean; similar: boolean; k: number; floor: number; hideLone: boolean;
};
export const DEFAULT_FILTERS: Filters = { types: {}, explicit: true, session: true, sametext: true, refs: true, similar: true, k: 5, floor: 0.4, hideLone: true };

export const ITEM_TYPES = ["prompt", "studio", "document"];
export type DrawNode = { id: string; t: string; n: string; d: number };
export type DrawLink = { s: string; t: string; k: string; w: number; key: LineKey; lab: string };
export type Subset = { nodes: DrawNode[]; links: DrawLink[]; lone: number; items: number };

export function subset(snap: Snapshot, f: Filters): Subset {
  const nodes: GNodeRow[] = snap.nodes;
  const visible = (n: GNodeRow) => f.types[n.t] !== false;
  const links: DrawLink[] = [], deg = new Map<number, number>();
  for (const e of snap.edges) {
    const a = nodes[e[0]], b = nodes[e[1]];
    if (!visible(a) || !visible(b)) continue;
    const kind = e[2];
    if (kind === "similar") { if (!f.similar || e[3] < f.floor || e[4] >= f.k) continue; }
    else if (kind === "followed_by") { if (!f.session) continue; }
    else if (kind === "same_text") { if (!f.sametext) continue; }
    else if (kind === "refers_to" || kind === "refers_doc") { if (!f.refs) continue; }
    else if (!f.explicit) continue;
    links.push({ s: a.id, t: b.id, k: kind, w: e[3], key: lineKey(kind, e[3]), lab: "" });
    deg.set(e[0], (deg.get(e[0]) || 0) + 1); deg.set(e[1], (deg.get(e[1]) || 0) + 1);
  }
  let lone = 0;
  const out: DrawNode[] = [];
  nodes.forEach((n, i) => {
    if (!visible(n)) return;
    const d = deg.get(i) || 0;
    if (!d && ITEM_TYPES.includes(n.t)) lone++;
    if (!d && (f.hideLone || !ITEM_TYPES.includes(n.t))) return;   // a collection or tag with nothing left on it is never drawn
    out.push({ id: n.id, t: n.t, n: n.n, d });
  });
  return { nodes: out, links, lone, items: out.filter((n) => ITEM_TYPES.includes(n.t)).length };
}

/** The legend's line kinds: only those that are drawn (today: explicit and similar always, the facts only when they exist). */
export function lineKinds(sub: Subset): { key: LineKey; label: string }[] {
  const has = (k: LineKey) => sub.links.some((l) => l.key === k || (k === "sim3" && l.key.startsWith("sim")));
  const list: LineKey[] = ["explicit", "session", "same", "refs", "sim3"];
  return list.filter((k) => has(k)).map((key) => ({ key, label: key === "sim3" ? LINE.sim3.label : LINE[key].label }));
}
