// The Gallery's one call: the snapshot of the Library that the server builds in the background, and how far it is. Fields as the released
// app reads them (../frontend/js/gallery/state.js); only the ones step 1 uses are typed.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Row = {
  /** Row number: good for this snapshot only. */
  i: number; id: string; t: number; a: string; c: number; h: number; d: string; m: string; s: string; title: string; star: boolean;
};
export type Cluster = { label: string; terms: string[]; n: number };
export type Snapshot = {
  n: number; rows: Row[]; agents: string[]; months: string[]; clusters: Cluster[]; terms: { w: string; ids: number[] }[];
  repeats: { n: number }[]; method: string; map?: { kind?: string; shown?: number };
};
export type Status = { state: "building" | "ready" | "error"; stale: boolean; built_at?: number; error?: string; model?: string };
export type Answer = { status: Status; snapshot: Snapshot | null };

export const askGallery = () => api<Answer>("gallery");
/** Asked again every 1.5 seconds while a snapshot is built, and only while the page is open. A failed ask keeps what is shown. */
export const useGallery = () => useQuery({
  queryKey: ["gallery"], queryFn: askGallery, refetchOnMount: "always",
  refetchInterval: (q) => (q.state.data?.status.state === "building" ? 1500 : false),
});
export const rebuildGallery = () => api<unknown>("gallery/rebuild", { method: "POST" });
