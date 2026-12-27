// The breadcrumb as data: which parts each kind of page has and where each part goes. shell/breadcrumb.tsx draws it.
import { useEffect, useSyncExternalStore } from "react";
import { isCurrent } from "./crumbs-rules";
import { useAddress } from "./route";

export type Crumb = { label: string; href?: string };
const enc = encodeURIComponent;

/** The page, then what is open in it. The last part is where you are and never has an address; a part without a name is left out. */
export const trailOf = (page: Crumb, tail: Crumb[] = []): Crumb[] =>
  [page, ...tail.filter((t) => t.label)].map((p, i, all) => (i < all.length - 1 ? p : { label: p.label }));

type Named = { id: string; name: string };
/** A collection, its Chat or Documents tab: the collection's name. */
export const collectionTail = (c: Named): Crumb[] => [{ label: c.name }];
/** A document: the collection (its Documents tab), then the file. */
export const documentTail = (c: Named, name: string): Crumb[] => [{ label: c.name, href: `#/collections/${enc(c.id)}/documents` }, { label: name }];
/** A Linkshell project: its canvas; Follow and Outline come after it. */
export const projectTail = (p: Named, view?: string): Crumb[] => (view === "follow" || view === "outline"
  ? [{ label: p.name, href: `#/linkshell/${enc(p.id)}` }, { label: view === "follow" ? "Follow" : "Outline" }]
  : [{ label: p.name }]);

/** Long names are cut in the bar; the bar itself also shortens what does not fit. */
export const short = (text: string, max = 48) => (text.length > max ? text.slice(0, max) + "…" : text);

const NONE: Crumb[] = [];
let shown = { path: "", tail: NONE };
const listeners = new Set<() => void>();
/** Names what is open at `path` (an address without its query). Ignored when the user has moved on, so a late answer never names another page. */
export function setTail(path: string, tail: Crumb[]) {
  if (!isCurrent(path, location.hash)) return;
  shown = { path, tail };
  listeners.forEach((f) => f());
}
/** For pages: names what is open here, again whenever the name changes. */
export function useTail(tail: Crumb[]) {
  const { path } = useAddress(), key = JSON.stringify(tail);
  useEffect(() => setTail(path, JSON.parse(key)), [path, key]);
}
export function useShownTail() {
  const { path } = useAddress(), now = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => shown);
  return now.path === path ? now.tail : NONE;
}
