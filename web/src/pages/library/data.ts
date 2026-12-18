// The Library list: what the server answers, and the search, filters, tags, sorting and page, which live only in the address.
export type Count = { name: string; n: number };
export type Prompt = {
  id: string; title: string; preview: string; updated: number; project: string; agent: string; model: string; edited: boolean;
  meta: { tags: string[]; note: string; starred: boolean };
  /** While searching: the same words with a marker character before and after each match (shared/marked.tsx). */
  hl?: { title?: string; snippet?: string; note?: string; tags?: string[] };
};
export type List = { total: number; matched: number; page: number; pages: number; tags: Count[]; projects: Count[]; agents: Count[]; items: Prompt[] };

export type Sort = "title" | "updated" | "relevance";
export type Show = "all" | "starred" | "edited";
export type Filters = { q: string; show: Show; project: string; agent: string; tags: string[]; sort: Sort; dir: "asc" | "desc"; page: number; /** A column was chosen. */ chosen: boolean };

export function readFilters(p: URLSearchParams): Filters {
  const sort = (p.get("sort") || "updated") as Sort;
  return {
    q: p.get("q") || "", show: (p.get("show") || "all") as Show, project: p.get("project") || "", agent: p.get("agent") || "",
    tags: [...new Set(p.getAll("tag").filter(Boolean))], sort, dir: (p.get("dir") || (sort === "title" ? "asc" : "desc")) as Filters["dir"],
    page: Math.max(1, Math.floor(+(p.get("page") ?? 1)) || 1), chosen: p.has("sort"),
  };
}
/** The address of the list with these filters; the same names as the released app, so old bookmarks work. */
export function listAddress(f: Filters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.show !== "all") p.set("show", f.show);
  if (f.project) p.set("project", f.project);
  if (f.agent) p.set("agent", f.agent);
  f.tags.forEach((t) => p.append("tag", t));
  if (f.chosen && (f.sort !== "updated" || f.dir !== "desc" || f.q)) { p.set("sort", f.sort); p.set("dir", f.dir); }
  if (f.page > 1) p.set("page", String(f.page));
  const query = p.toString();
  return "#/prompts" + (query ? "?" + query : "");
}
/** While searching, the order is by relevance until a column is chosen. */
export const sortedBy = (f: Filters): Sort => (f.q && !f.chosen ? "relevance" : f.sort === "relevance" && !f.q ? "updated" : f.sort);

export function listPath(f: Filters) {
  const p = new URLSearchParams({ q: f.q, project: f.project, agent: f.agent, sort: sortedBy(f), desc: String(f.dir === "desc"), page: String(f.page), page_size: "30" });
  f.tags.forEach((t) => p.append("tag", t));
  if (f.show === "starred") p.set("starred", "true");
  if (f.show === "edited") p.set("edited", "true");
  return "prompts?" + p;
}
