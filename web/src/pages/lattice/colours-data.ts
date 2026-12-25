// The user's own node colours (step 5b): `kgraph/colours` holds only the changes (display data, never a prompt, a document or a vector). Read on every look; the answer goes into the store
// of colours.ts, where the one resolver, the board and every dot read it. Every change is saved at once through the routes below, and each answer is the whole set of changes.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { type Overrides, setOverrides } from "./colours";

export const COLOURS_KEY = ["kgraph", "colours"] as const;
/** Read on every look; the answer is put into the store. A failed read leaves the table's colours. */
export function useColourData() {
  const q = useQuery({ queryKey: COLOURS_KEY, queryFn: () => api<Overrides>("kgraph/colours"), refetchOnMount: "always" });
  useEffect(() => { if (q.data) setOverrides(q.data); }, [q.data]);
  return q;
}
const path = (kind: "type" | "collection", key: string) => `kgraph/colours/${kind === "collection" ? "collections" : "types"}/${encodeURIComponent(key)}`;
export const colourCalls = {
  set: (kind: "type" | "collection", key: string, body: { light?: string; dark?: string }) => api<Overrides>(path(kind, key), { method: "PATCH", body }),
  clear: (kind: "type" | "collection", key: string) => api<Overrides>(path(kind, key), { method: "DELETE" }),
  reset: () => api<Overrides>("kgraph/colours/reset", { method: "POST" }),
};
export const useColourReload = () => { const qc = useQueryClient(); return () => qc.fetchQuery({ queryKey: COLOURS_KEY, queryFn: () => api<Overrides>("kgraph/colours"), staleTime: 0 }).then(setOverrides, () => {}); };
