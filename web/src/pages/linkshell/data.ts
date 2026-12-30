// The Linkshell list: what the server answers, and the search, Show, tags, sorting and page, which live only in the address.
import type { Column, Order } from "@/shared/sort-row";

export type Thumb = { frames: { x: number; y: number; w: number; h: number }[]; blocks: { x: number; y: number; w: number; h: number; type: string; status: "done" | "skipped" | "ready" | "todo" }[] };
export type Project = {
  id: string; name: string; tags: string[]; star: boolean; updated_at: number; brief: string; default_agent: string;
  blocks: number; frames: number; /** The Prompt blocks: the steps. */ steps: number; done: number; /** The title of the first Ready step. */ next: string; agents: string[]; thumb: Thumb;
  /** While searching: the same words with a marker character before and after each match (shared/marked.tsx). */
  hl?: { title?: string; snippet?: string };
};
export type List = { items: Project[]; total: number; page: number; page_size: number; /** What each tag would give if it were added to the filters. */ tags: Record<string, number> };

export const SHOWS = { all: "All", progress: "In progress", todo: "Not started", done: "Done", starred: "Starred" } as const;
export type Show = keyof typeof SHOWS;
export type Sort = "name" | "progress" | "edited";
export const COLUMNS: Column<Sort>[] = [
  { sort: "name", label: "Name", first: "asc" },
  { sort: "progress", label: "Progress", first: "desc" },
  { sort: "edited", label: "Edited", first: "desc", end: true },
];
export const PAGE_SIZE = 30;

export type Filters = Order<Sort> & { q: string; show: Show; tags: string[]; page: number; /** A column was chosen. */ chosen: boolean };

export function readFilters(p: URLSearchParams): Filters {
  const show = p.get("show") ?? "", sort = p.get("sort") as Sort;
  return {
    q: p.get("q") || "", show: Object.hasOwn(SHOWS, show) ? (show as Show) : "all", tags: [...new Set(p.getAll("tag").filter(Boolean))],
    sort: COLUMNS.some((c) => c.sort === sort) ? sort : "edited", dir: p.get("dir") === "asc" ? "asc" : "desc", chosen: p.has("sort"),
    page: Math.max(1, Math.floor(+(p.get("page") ?? 1)) || 1),
  };
}
/** The address of the list with these filters; the same names as the released app, so old bookmarks work. */
export function listAddress(f: Filters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.show !== "all") p.set("show", f.show);
  f.tags.forEach((t) => p.append("tag", t));
  if (f.chosen && (f.sort !== "edited" || f.dir !== "desc" || f.q)) { p.set("sort", f.sort); p.set("dir", f.dir); }
  if (f.page > 1) p.set("page", String(f.page));
  const query = p.toString();
  return "#/linkshell" + (query ? "?" + query : "");
}
/** While searching, until a column is chosen: by relevance, and no column is marked. */
const unmarked = (f: Filters) => !!f.q.trim() && !f.chosen;
export const sortedBy = (f: Filters): Sort | null => (unmarked(f) ? null : f.sort);
export function listPath(f: Filters) {
  const p = new URLSearchParams({ q: f.q, show: f.show, sort: unmarked(f) ? "relevance" : f.sort, desc: String(f.dir === "desc"), page: String(f.page), page_size: String(PAGE_SIZE) });
  f.tags.forEach((t) => p.append("tag", t));
  return "linkshell?" + p;
}

export const hrefOf = (id: string) => "#/linkshell/" + encodeURIComponent(id);
export const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
/** The projects of the list as it was last loaded, so ⌘K can name them. */
export let listed: Project[] = [];
export const remember = (items: Project[]) => { listed = items; };

/** A download from the server: it names the file itself. */
export function download(id: string, format: "md" | "json" | "zip") {
  const a = document.createElement("a");
  a.href = `/api/linkshell/${encodeURIComponent(id)}/export?format=${format}`;
  a.download = "";
  document.body.append(a);
  a.click();
  a.remove();
}

/** The three downloads, as the list's rows and a project's header offer them. */
export const EXPORTS = [
  ["md", "Export Markdown", "A spec pack to read or give to your own agent. Reference files are listed with their full paths on this computer."],
  ["json", "Export JSON", "The whole plan. Includes your reference files, and can be imported back as a new project."],
  ["zip", "Export to share (zip)", "To share: one zip with plan.md and an assets folder holding your reference files, with relative paths that work on any computer."],
] as const;
