// Which page is open. The address after # decides: "#/studio/ps-1a2b?x=1" opens Prompt Studio, the rest belongs to the page itself.
// An empty or unknown address opens the Dashboard and is left as it is.
import { useMemo, useSyncExternalStore } from "react";
import { addressReplaced, heldHash } from "./leave";

export const PAGES = {
  dashboard: "Dashboard",
  prompts: "Prompt Library",
  studio: "Prompt Studio",
  linkshell: "Linkshell",
  trash: "Trash",
  collections: "Collections",
  gallery: "Gallery",
  lattice: "Lattice",
  settings: "Settings",
  whatsnew: "What's new",
};
export type PageId = keyof typeof PAGES;

export function pageOf(hash: string): PageId {
  const first = hash.replace(/^#\//, "").split(/[/?]/)[0];
  return Object.hasOwn(PAGES, first) ? (first as PageId) : "dashboard";
}

/** `path` is the address without its query, `parts` what follows the page in it: "#/studio/ps-1a2b?x=1" has the part "ps-1a2b" and x = 1. */
export type Address = { page: PageId; path: string; parts: string[]; query: URLSearchParams };
const decode = (text: string) => { try { return decodeURIComponent(text); } catch { return text; } };   // a broken "%" stays as it was typed

export function readAddress(hash: string): Address {
  const page = pageOf(hash), cut = hash.indexOf("?"), path = cut < 0 ? hash : hash.slice(0, cut);
  const [first, ...rest] = path.replace(/^#\//, "").split("/");
  if (first !== page) return { page, path, parts: [], query: new URLSearchParams() };   // empty or unknown: nothing in it is meant for the Dashboard
  return { page, path, parts: rest.filter(Boolean).map(decode), query: new URLSearchParams(cut < 0 ? "" : hash.slice(cut + 1)) };
}

const replaced = new Set<() => void>();
const subscribe = (f: () => void) => {
  addEventListener("hashchange", f);
  replaced.add(f);
  return () => { removeEventListener("hashchange", f); replaced.delete(f); };
};
export const useHash = () => useSyncExternalStore(subscribe, () => heldHash() ?? location.hash);
export function useAddress() {
  const hash = useHash();
  return useMemo(() => readAddress(hash), [hash]);
}

/** Changes the address of the page you are on, for the search, filters and sort of a list: no extra Back step, no page change, no jump to the top. */
export function replaceAddress(to: string) {
  history.replaceState(history.state, "", to);   // the browser reports no hashchange for this
  addressReplaced();
  replaced.forEach((f) => f());
}
