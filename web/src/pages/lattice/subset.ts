// What is drawn: the snapshot cut down by the filters (today's `subset()`), and the plain functions the controls use to change the filters (pure: no React, no store, so a node-only
// check can import them). The page opens with every type, every collection, Explicit, Session order, Same text, Shared references and Similar on, the 5 closest above 0.40,
// items with no connection hidden. Entities and their kinds (step 5) join the filter groups below.
import type { GNodeRow, Snapshot } from "./data";
import { LINE, type LineKey, ORDER, lineKey } from "./colours";

/** `types` and `cols`: a missing key is ticked, only `false` hides (so a type or collection that appears in a later snapshot is shown). */
export type Filters = {
  types: Record<string, boolean>; cols: Record<string, boolean>; explicit: boolean; session: boolean; sametext: boolean; refs: boolean; similar: boolean; k: number; floor: number; hideLone: boolean;
};
export const DEFAULT_FILTERS: Filters = { types: {}, cols: {}, explicit: true, session: true, sametext: true, refs: true, similar: true, k: 5, floor: 0.4, hideLone: true };
export const LINE_SWITCHES = ["explicit", "session", "refs", "sametext", "similar"] as const;
export type LineSwitch = (typeof LINE_SWITCHES)[number];

export const ITEM_TYPES = ["prompt", "studio", "document"];
export type DrawNode = { id: string; t: string; n: string; d: number };
export type DrawLink = { s: string; t: string; k: string; w: number; key: LineKey; lab: string };
export type Subset = { nodes: DrawNode[]; links: DrawLink[]; lone: number; items: number };

export const collectionIds = (snap: Snapshot) => snap.nodes.filter((n) => n.t === "collection").map((n) => n.id);
/** Node number of a document -> node numbers of its collections (from the `in_collection` lines), made once for a snapshot. */
const docCols = new WeakMap<Snapshot, Map<number, number[]>>();
function collectionsOf(snap: Snapshot) {
  let m = docCols.get(snap);
  if (!m) {
    m = new Map();
    for (const e of snap.edges) if (e[2] === "in_collection") (m.get(e[0]) || m.set(e[0], []).get(e[0])!).push(e[1]);
    docCols.set(snap, m);
  }
  return m;
}
/** How many documents each collection holds (by node id): the number beside its checkbox. */
export function collectionCounts(snap: Snapshot) {
  const n = new Map<number, number>(), out = new Map<string, number>();
  for (const ids of collectionsOf(snap).values()) for (const c of ids) n.set(c, (n.get(c) || 0) + 1);
  snap.nodes.forEach((x, i) => { if (x.t === "collection") out.set(x.id, n.get(i) || 0); });
  return out;
}

// ---- the filter groups: what "Select all" and "Deselect all" walk (step 5 adds Entities and Entity kinds here and changes no logic)
type Group = { any(f: Filters, snap: Snapshot): boolean; set(f: Filters, snap: Snapshot, on: boolean): Filters };
const GROUPS: Group[] = [
  { any: (f, snap) => ORDER.some((t) => snap.counts[t] && f.types[t] !== false), set: (f, _s, on) => ({ ...f, types: Object.fromEntries(ORDER.map((t) => [t, on])) }) },
  { any: (f, snap) => collectionIds(snap).some((id) => f.cols[id] !== false), set: (f, snap, on) => ({ ...f, cols: on ? {} : Object.fromEntries(collectionIds(snap).map((id) => [id, false])) }) },
  { any: (f) => LINE_SWITCHES.some((k) => f[k]), set: (f, _s, on) => ({ ...f, ...Object.fromEntries(LINE_SWITCHES.map((k) => [k, on])) }) },
];
/** Is any filter ticked? (Decided from the state, not from the boxes on the page: L8-R9. The sliders and "Hide items with no connection" are display options, not filters.) */
export const anyOn = (f: Filters, snap: Snapshot) => GROUPS.some((g) => g.any(f, snap));
/** Select all / Deselect all: every filter at once; the sliders and "Hide items with no connection" stay. */
export const withAll = (f: Filters, snap: Snapshot, on: boolean) => GROUPS.reduce((acc, g) => g.set(acc, snap, on), f);
/** Tick or untick a type. L8-R10: ticking Documents or Collections while no collection is ticked ticks all collections again (a document shows only while one of its collections is ticked). */
export function withType(f: Filters, snap: Snapshot, t: string, on: boolean): Filters {
  const next = { ...f, types: { ...f.types, [t]: on } }, ids = collectionIds(snap);
  if (on && (t === "document" || t === "collection") && ids.length && ids.every((id) => f.cols[id] === false)) next.cols = {};
  return next;
}
export const withCollection = (f: Filters, id: string, on: boolean): Filters => ({ ...f, cols: { ...f.cols, [id]: on } });
/** Only: this collection ticked, the others unticked, and the types Collections and Documents ticked. */
export const withOnly = (f: Filters, snap: Snapshot, id: string): Filters => ({ ...f, cols: Object.fromEntries(collectionIds(snap).map((c) => [c, c === id])), types: { ...f.types, collection: true, document: true } });

export function subset(snap: Snapshot, f: Filters): Subset {
  const nodes: GNodeRow[] = snap.nodes, owners = collectionsOf(snap);
  const docOk = (i: number) => { const c = owners.get(i); return !c || c.some((x) => f.cols[nodes[x].id] !== false); };   // a document in no collection always shows; else one ticked collection is enough
  const visible = (n: GNodeRow, i: number) => f.types[n.t] !== false && (n.t === "collection" ? f.cols[n.id] !== false : n.t !== "document" || docOk(i));
  const links: DrawLink[] = [], deg = new Map<number, number>();
  for (const e of snap.edges) {
    const a = nodes[e[0]], b = nodes[e[1]];
    if (!visible(a, e[0]) || !visible(b, e[1])) continue;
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
    if (!visible(n, i)) return;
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
