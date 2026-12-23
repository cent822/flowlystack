// The Gallery's one call: the snapshot of the Library that the server builds in the background, and how far it is. Fields as the released
// app reads them (../frontend/js/gallery/state.js); only the ones steps 1 to 4 use are typed.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Row = {
  /** Row number: good for this snapshot only. */
  i: number; id: string; t: number; a: string; c: number; h: number; d: string; m: string; s: string; title: string; star: boolean;
  /** What the prompt contains: characters, lines, questions, variables, code blocks. */
  ch: number; ln: number; q: number; v: number; cd: number; tags: string[];
  /** Place on the map, 0 to 1; missing when the prompt is not on it. */
  x: number | null; y: number | null;
};
/** A topic group: its three strongest words as the label, its eight strongest words (`terms`) with how many of its prompts use each (`termn`). */
export type Cluster = { id: number; label: string; terms: string[]; termn: number[]; n: number };
/** A word: `ids` are row numbers of this snapshot, `df` the prompts that use it, `cluster` its topic group. */
export type Term = { w: string; ids: number[]; df: number; score: number; cluster: number };
/** The topic tree: a group at each leaf, `value` its prompts. */
export type TreeNode = { name: string; value: number; cluster: number; children?: TreeNode[] };
/** A group of near-identical prompts: `ids` are row numbers of this snapshot (oldest first), `first` and `last` seconds (a row's `t` is milliseconds), `cluster` its topic group. */
export type Repeat = { n: number; ids: number[]; first: number; last: number; sample: string; cluster: number };
/** What became of the prompts (the flow): `library` and `studio` count them; a group has `n` prompts, `edited` of them saved two or more times. */
export type LifeGroup = { name: string; n: number; edited: number };
export type Life = { library: number; studio: number; lib_groups: LifeGroup[]; stu_groups: LifeGroup[] };
/** Where prompts live: an agent, then a project folder or model (at most 8 for each, then "others"). */
export type TreemapNode = { name: string; value?: number; children?: TreemapNode[] };
/** A Studio prompt saved more than once, the ones with the most versions first (five at most); a version's `ts` is seconds (a row's `t` is milliseconds). */
export type VTree = { id: string; title: string; status: string; versions: { id: string; msg: string; ts: number }[] };
export type Snapshot = {
  n: number; rows: Row[]; agents: string[]; months: string[]; clusters: Cluster[]; terms: Term[];
  network: { nodes: { w: string; df: number; cluster: number }[]; edges: { a: string; b: string; j: number; n: number }[] };
  bigrams: { a: string; b: string; n: number; ids: number[] }[]; tree: TreeNode | null;
  repeats: Repeat[]; life: Life; treemap: TreemapNode; vtrees: VTree[]; method: string; map?: { kind?: string; shown?: number };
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
