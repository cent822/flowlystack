// The Lattice's one call: the snapshot the server builds in the background (no model, no text: ids, titles and numbers), and how far it is. Fields as the released app reads
// them (../frontend/js/lattice/home.js). Not in step 1: the entity layer, kinds and colours (`kgraph/entities`, `kinds`, `colours`, step 5).
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** `t` the type, `n` the title, `d` the number of stored lines; a reference node also has `rk` (file, link or ticket). */
export type GNodeRow = { id: string; t: string; n: string; d: number; rk?: string };
/** `[from, to, kind, score, rank]`: node numbers; an explicit line has score 1 and rank 0. */
export type GEdge = [number, number, string, number, number];
export type Snapshot = {
  n_items: number; capped: number; method: "embeddings" | "tfidf-svd" | "none"; note: string;
  nodes: GNodeRow[]; edges: GEdge[]; counts: Record<string, number>; edge_counts?: Record<string, number>;
};
export type Status = { state: "building" | "ready" | "error"; stale: boolean; error: string; built_at: number; method: string };
export type Answer = { status: Status; snapshot: Snapshot | null };

/** Fewer items than this and the page says so instead of drawing (today's `MIN_ITEMS`). */
export const MIN_ITEMS = 10;
/** One query. Asked again every 1.5 seconds while a build runs, and only while the page is open: leaving it ends the asking. A failed ask keeps what is shown. */
export const useKgraph = () => useQuery({
  queryKey: ["kgraph"], queryFn: () => api<Answer>("kgraph"), refetchOnMount: "always",
  refetchInterval: (q) => (q.state.data?.status.state === "building" ? 1500 : false),
});
export const rebuildKgraph = () => api<unknown>("kgraph/rebuild", { method: "POST" });
