// The passage map (Documents mode, the map card's "Passages" view; today's code: ../frontend/js/gallery/home.js `loadPassages` and charts/map.js). One small dot for each passage of the
// documents (the newest 3,000 that have a stored vector), coloured by its document's group or file type; the points come from the server, built on request, and the rows say the rest
// (colour, filters, selection and the box all work through the document). This file holds what is not drawing: the query, the sentences of each state, the join of points to rows.
import { useAddress } from "@/lib/route";
import type { DocRow, PassageAnswer, PassagePoint } from "../data";
import { usePassages } from "../data";
import { useMapView } from "../store";
import { useView } from "../view";

export type PassageDot = DocRow & { x: number; y: number; passage: number; s: string };
/** A point is a passage of the document whose id it carries. A passage of a document that is no longer in the snapshot is left out. */
export function passageDots(rows: DocRow[], pts: PassagePoint[]): PassageDot[] {
  const by = new Map(rows.map((r) => [r.id, r]));
  return pts.flatMap((p) => { const r = by.get(p.d); return r ? [{ ...r, x: p.x, y: p.y, s: p.s, passage: p.n + 1 }] : []; });
}

const REASON = {
  no_model: "The passage map needs stored embeddings: choose an embedding model in Settings > Knowledge.",
  no_vectors: "Not enough of your passages have stored embeddings yet; indexing may still be running.",
};
/** What the card says instead of dots: the passage map is being built, cannot be made, or failed (S7-R24: what failed, then the server's reason). */
export function passageNote(a: PassageAnswer | undefined, failed: boolean): string | null {
  if (failed) return "The passage map could not be loaded. Is the server running?";
  if (!a || a.status.state === "building") return "Placing your passages on the map… this takes a moment the first time.";
  if (a.status.state === "error") return `The passage map could not be built. The server said: ${a.status.error || "no reason given"}`;
  if (a.status.state === "none" || !a.part) return REASON[a.status.reason as keyof typeof REASON] ?? "There is no passage map to show.";
  return null;
}

/** Whether the card shows passages now (the view is chosen, the groups come from embeddings) and the query for them: asked only then, and only while the Structure slide is shown. */
export function usePassageMap() {
  const { snap, status } = useView(), view = useMapView(), at = useAddress().parts[0];
  const on = snap.mode === "documents" && snap.method === "embeddings" && view === "passages";
  const q = usePassages(on && at === "structure", status.built_at ?? 0);
  return { on, answer: q.data, failed: q.isError && !q.data };
}
