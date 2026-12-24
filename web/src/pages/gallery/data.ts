// The Gallery's one call: the snapshot of the Library that the server builds in the background, and how far it is. Fields as the released
// app reads them (../frontend/js/gallery/state.js); only the ones steps 1 to 4 use are typed.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** What a prompt and a document row have in common. `t` is milliseconds (a prompt's time; a document's IMPORT time); `a` is the agent, or the file type. */
export type BaseRow = {
  /** Row number: good for this snapshot only. */
  i: number; id: string; t: number; a: string; c: number; m: string; s: string; title: string; w: number;
  /** Place on the map, 0 to 1; missing when it is not on it. */
  x: number | null; y: number | null;
};
export type Row = BaseRow & {
  h: number; d: string; star: boolean;
  /** What the prompt contains: characters, lines, questions, variables, code blocks. */
  ch: number; ln: number; q: number; v: number; cd: number; tags: string[];
};
/** An imported document: `cols` are the ids of its collections (the first by name is where Open goes); `cited` is the number of answers that cited it, or null when no chat is saved
 *  (null is not zero); `np hd cd nm ls` are the Craft measurements (passages, headings, code blocks, numbers %, list lines %). */
export type DocRow = BaseRow & { np: number; hd: number; cd: number; nm: number; ls: number; junk?: boolean; cols: string[]; cited: number | null };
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
/** What the two snapshots share. */
type Common<R extends BaseRow> = {
  n: number; rows: R[]; agents: string[]; months: string[]; clusters: Cluster[]; terms: Term[];
  network: { nodes: { w: string; df: number; cluster: number }[]; edges: { a: string; b: string; j: number; n: number }[] };
  bigrams: { a: string; b: string; n: number; ids: number[] }[]; tree: TreeNode | null;
  repeats: Repeat[]; method: string; map?: { kind?: string; shown?: number };
};
/** The Library's snapshot (no `mode` field). */
export type PromptSnapshot = Common<Row> & { mode?: "prompts"; life: Life; treemap: TreemapNode; vtrees: VTree[] };
/** One measurement of the Craft slide as the server lists it: `tr` names the scale (log, sqrt, lin), `unit` prints after the numbers, `cap` fixes the top of the axis. */
export type SnapFeature = { k: string; name: string; tr: "log" | "sqrt" | "lin"; unit?: string; cap?: number };
export type Collection = { id: string; name: string; n: number };
/** What the saved chats say (Use): `history` is false when no chat is saved, so there is nothing to count; a row's `cited` is then null. */
export type Use = { history: boolean; chats: number; exchanges: number };
/** For each row number, the five Library prompts closest in meaning (`s` is the cosine); only with embeddings. */
export type Nearest = Record<string, { id: string; t: string; s: number }[]>;
/** The documents' snapshot (`mode: "documents"`). `min_structure` and `min_card` are the numbers of documents the page and the cards that need a crowd ask for. */
export type DocSnapshot = Common<DocRow> & {
  mode: "documents"; collections: Collection[]; features: SnapFeature[]; corr: string[]; min_card: number; min_structure: number; junk: number; treemap: TreemapNode;
  use: Use; nearest?: Nearest;
};
export type Snapshot = PromptSnapshot | DocSnapshot;
export const isDocs = (s: Snapshot): s is DocSnapshot => s.mode === "documents";
export type Status = { state: "building" | "ready" | "error"; stale: boolean; built_at?: number; error?: string; model?: string };
export type Answer = { status: Status; snapshot: Snapshot | null };
export type Source = "prompts" | "documents";

/** `?source=documents` is the second mode; no `source` is the Library, as it always was. Never anything else: the page sends only these two. */
const asked = (source: Source) => (source === "documents" ? "?source=documents" : "");
export const askGallery = (source: Source) => api<Answer>("gallery" + asked(source));
/** Asked again every 1.5 seconds while a snapshot is built, and only while the page is open. A failed ask keeps what is shown. One answer for each mode, so a response that
 *  arrives after a second switch lands in its own mode's query and is never shown in the other. */
export const useGallery = (source: Source) => useQuery({
  queryKey: ["gallery", source], queryFn: () => askGallery(source), refetchOnMount: "always",
  refetchInterval: (q) => (q.state.data?.status.state === "building" ? 1500 : false),
});
export const rebuildGallery = (source: Source = "prompts") => api<unknown>("gallery/rebuild" + asked(source), { method: "POST" });

/** What each mode would show, for the switch: documents that have text (no build), and the size of the last prompts snapshot (null until one exists). */
export type Counts = { prompts: number | null; documents: number };
export const useCounts = () => useQuery({ queryKey: ["gallery", "counts"], queryFn: () => api<Counts>("gallery/counts"), refetchOnMount: "always" });

/** The passage map of the Structure card (Documents mode, `part=passages`): the newest 3,000 passages that have a stored vector. `d` is a document id (match it to a row by `id`), `n` the
 *  passage number (from 0), `x` and `y` 0 to 1, `s` its first 100 characters. `state` none says why in `reason`: no_model or no_vectors. */
export type PassagePoint = { d: string; n: number; x: number; y: number; s: string };
export type PassageStatus = { state: "building" | "ready" | "none" | "error"; stale: boolean; built_at: number; error: string; reason: "no_model" | "no_vectors" | ""; model: string };
export type PassageAnswer = { status: PassageStatus; part: { kind: string; total: number; shown: number; cap: number; pts: PassagePoint[] } | null };
/** Asked only while the Passages view of the map is shown, again every 1.5 seconds while it builds, and again when a new documents snapshot arrives (`snap` is its `built_at`). */
export const usePassages = (on: boolean, snap: number) => useQuery({
  queryKey: ["gallery", "passages", snap], queryFn: () => api<PassageAnswer>("gallery?source=documents&part=passages"), enabled: on, refetchOnMount: "always",
  refetchInterval: (q) => (q.state.data?.status.state === "building" ? 1500 : false),
});
