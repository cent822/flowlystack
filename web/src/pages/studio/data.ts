// The Studio list: what the server answers, and the search, status, Starred, tags, sorting and page, which live only in the address.
import type { Order, Sort } from "@/shared/sort-row";

export const STATUS = { draft: "Draft", refined: "Refined", final: "Final" } as const;
export type Status = keyof typeof STATUS;

export type Prompt = {
  id: string; title: string; preview: string; text: string; updated: number; variables: number; derived_from?: { store: string; id: string } | null;
  meta: { tags: string[]; note: string; starred: boolean; status: Status; purpose: string; target: string };
  /** Picture ids; `cover` is the one shown first. */
  cover: string | null; images: string[];
  link: { url: string; title: string; domain: string };
  /** While searching: the same words with a marker character before and after each match (shared/marked.tsx). */
  hl?: { title?: string; snippet?: string; purpose?: string; note?: string; link?: string; tags?: string[] };
};
export type List = { total: number; matched: number; page: number; pages: number; statuses: { name: Status; n: number }[]; tags: { name: string; n: number }[]; items: Prompt[] };

export type Filters = Order & { q: string; status: string; starred: boolean; tags: string[]; page: number; /** A column was chosen. */ chosen: boolean };

export function readFilters(p: URLSearchParams): Filters {
  const sort = (p.get("sort") || "updated") as Sort;
  return {
    q: p.get("q") || "", status: p.get("status") || "", starred: p.get("show") === "starred", tags: [...new Set(p.getAll("tag").filter(Boolean))],
    sort, dir: (p.get("dir") || (sort === "title" ? "asc" : "desc")) as Order["dir"], page: Math.max(1, Math.floor(+(p.get("page") ?? 1)) || 1), chosen: p.has("sort"),
  };
}
/** The address of the list with these filters; the same names as the released app, so old bookmarks work. */
export function listAddress(f: Filters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.status) p.set("status", f.status);
  if (f.starred) p.set("show", "starred");
  f.tags.forEach((t) => p.append("tag", t));
  if (f.chosen && (f.sort !== "updated" || f.dir !== "desc" || f.q)) { p.set("sort", f.sort); p.set("dir", f.dir); }
  if (f.page > 1) p.set("page", String(f.page));
  const query = p.toString();
  return "#/studio" + (query ? "?" + query : "");
}
/** While searching, the order is by relevance until a column is chosen. */
export const sortedBy = (f: Filters): Sort => (f.q && !f.chosen ? "relevance" : f.sort === "relevance" && !f.q ? "updated" : f.sort);

export function listPath(f: Filters, page: number, size: number) {
  const p = new URLSearchParams({ q: f.q, status: f.status, sort: sortedBy(f), desc: String(f.dir === "desc"), page: String(page), page_size: String(size) });
  f.tags.forEach((t) => p.append("tag", t));
  if (f.starred) p.set("starred", "true");
  return "studio?" + p;
}

export const promptHref = (id: string) => "#/studio/" + encodeURIComponent(id);
/** The text under a title: what the search found, else the purpose, else the first words. */
export const lineOf = (o: Prompt) => o.hl?.snippet || o.hl?.purpose || o.meta.purpose || o.preview;
