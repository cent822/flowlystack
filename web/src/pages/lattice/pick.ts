// Choosing an item, in one place: a point in the picture, a row in the panel, a hit in the Search box and a result of the Find window all end here (today's `choose()`).
// An item that is not drawn is shown again first, in ONE filters update: its type is ticked, its collection is ticked (a document: every collection it is in), and "Hide items with
// no connection" is unticked when the item is still not drawn after those ticks (an item whose lines are all switched off counts as lone). An item outside the focused picture
// leaves Focus first (Q10), so the pick is never silent. Then it is chosen and brought into view.
import type { Snapshot } from "./data";
import { choose, editFilters, engine, filtersNow, focusNow, setFocus } from "./store";
import { type Filters, collectionsOf, nodeIndex, subset, withCollection, withType } from "./subset";

/** The filters that draw the item at `i`, or the same ones when it is already drawn. */
export function filtersShowing(snap: Snapshot, i: number, f: Filters): Filters {
  const n = snap.nodes[i];
  const drawn = (x: Filters) => subset(snap, x).nodes.some((d) => d.id === n.id);
  if (drawn(f)) return f;
  let next = f;
  if (next.types[n.t] === false) next = withType(next, snap, n.t, true);
  if (n.t === "collection") { if (next.cols[n.id] === false) next = withCollection(next, n.id, true); }
  else if (n.t === "document") for (const c of collectionsOf(snap).get(i) || []) if (next.cols[snap.nodes[c].id] === false) next = withCollection(next, snap.nodes[c].id, true);
  if (!drawn(next) && drawn({ ...next, hideLone: false })) next = { ...next, hideLone: false };
  return next;
}

export function pick(snap: Snapshot, id: string) {
  const i = nodeIndex(snap).get(id);
  if (i === undefined) return;
  const focus = focusNow();
  if (focus && !subset(snap, filtersShowing(snap, i, filtersNow()), focus).nodes.some((n) => n.id === id)) setFocus(null);   // Q10: outside the focused picture: leave Focus
  const was = filtersNow(), next = filtersShowing(snap, i, was);
  choose(id);
  if (next !== was || focus !== focusNow()) { engine.pending = id; if (next !== was) editFilters(() => next); }   // the picture is made again first; the frame chooses it then
  else { engine.select(id); engine.show(id); }
}
