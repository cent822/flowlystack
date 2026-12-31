// The Collections list: what the server answers, and the search, Show and sorting, which live only in the address.
import type { Column, Order } from "@/shared/sort-row";

export type Status = "ready" | "preparing" | "waiting_model" | "keyword" | "empty" | "failed";
export type Collection = {
  id: string; name: string; description: string; tags: string[]; star: boolean;
  /** My prompts: built in, never deleted. */
  builtin?: boolean;
  documents: number; prompts?: number; passages: number; failed: number; status: Status;
  /** The share that is finished, 0 to 1. */
  progress: number; updated_at: number;
};
export type List = { total: number; items: Collection[] };

export type DocStatus = "waiting" | "reading" | "indexing" | "ready" | "failed";
export type Doc = {
  id: string; name: string; type: string; size: number; status: DocStatus; error: string; warnings?: string[]; passages: number;
  /** Every collection that holds it; the file is stored once. */
  collections?: string[];
};
export type Index = {
  state: string; error?: string; model?: string; vector_pending?: number; keyword_pending?: number;
  progress?: { docs_total?: number; docs_done?: number; current?: string; docs?: Record<string, [done: number, total: number]> };
  prompts?: { enabled: boolean; count: number; pending: number };
};
export const documentsHref = (id: string) => hrefOf(id) + "/documents";

export const SHOWS = { all: "All", ready: "Ready", preparing: "Preparing", starred: "Starred" } as const;
export type Show = keyof typeof SHOWS;
export type Sort = "name" | "documents" | "edited";
export const COLUMNS: Column<Sort>[] = [
  { sort: "name", label: "Name", first: "asc" },
  { sort: "documents", label: "Documents", first: "desc" },
  { sort: "edited", label: "Edited", first: "desc", end: true },
];

export type Filters = Order<Sort> & { q: string; show: Show; /** A column was chosen. */ chosen: boolean };

export function readFilters(p: URLSearchParams): Filters {
  const show = p.get("show") ?? "", sort = p.get("sort") as Sort;
  return {
    q: p.get("q") || "", show: Object.hasOwn(SHOWS, show) ? (show as Show) : "all",
    sort: COLUMNS.some((c) => c.sort === sort) ? sort : "edited", dir: p.get("dir") === "asc" ? "asc" : "desc", chosen: p.has("sort"),
  };
}
/** The address of the list with these filters; the same names as the released app, so old bookmarks work. */
export function listAddress(f: Filters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.show !== "all") p.set("show", f.show);
  if (f.chosen || f.sort !== "edited" || f.dir !== "desc") { p.set("sort", f.sort); p.set("dir", f.dir); }
  const query = p.toString();
  return "#/collections" + (query ? "?" + query : "");
}
/** While searching, until a column is chosen: the newest edited first, and no column is marked (S6-R5). */
const unmarked = (f: Filters) => !!f.q.trim() && !f.chosen;
export const sortedBy = (f: Filters): Sort | null => (unmarked(f) ? null : f.sort);
export function listPath(f: Filters) {
  const sort = unmarked(f) ? "edited" : f.sort, desc = unmarked(f) || f.dir === "desc";
  return "collections?" + new URLSearchParams({ q: f.q, show: f.show, sort, desc: String(desc), page_size: "200" });
}

export const hrefOf = (id: string) => "#/collections/" + encodeURIComponent(id);
export const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
export const fileSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const splitTags = (text: string) => [...new Set(text.split(",").map((t) => t.trim()).filter(Boolean))];

/** The collections of the list as it was last loaded, so ⌘K can name them. */
export let listed: Collection[] = [];
export const remember = (items: Collection[]) => { listed = items; };
