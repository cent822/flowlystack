// The Gallery's one call: the snapshot of the Library that the server builds in the background, and how far it is. Fields as the released
// app reads them (../frontend/js/gallery/state.js); only the ones steps 1 and 2 use are typed.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Row = {
  /** Row number: good for this snapshot only. */
  i: number; id: string; t: number; a: string; c: number; h: number; d: string; m: string; s: string; title: string; star: boolean;
  /** Place on the map, 0 to 1; missing when the prompt is not on it. */
  x: number | null; y: number | null;
};
/** A topic group: its three strongest words as the label, its eight strongest words (`terms`) with how many of its prompts use each (`termn`). */
export type Cluster = { id: number; label: string; terms: string[]; termn: number[]; n: number };
/** A word: `ids` are row numbers of this snapshot, `df` the prompts that use it, `cluster` its topic group. */
export type Term = { w: string; ids: number[]; df: number; score: number; cluster: number };
/** The topic tree: a group at each leaf, `value` its prompts. */
export type TreeNode = { name: string; value: number; cluster: number; children?: TreeNode[] };
export type Snapshot = {
  n: number; rows: Row[]; agents: string[]; months: string[]; clusters: Cluster[]; terms: Term[];
  network: { nodes: { w: string; df: number; cluster: number }[]; edges: { a: string; b: string; j: number; n: number }[] };
  bigrams: { a: string; b: string; n: number; ids: number[] }[]; tree: TreeNode | null;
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
