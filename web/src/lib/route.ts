// Which page is open. The address after # decides: "#/studio/ps-1a2b?x=1" opens Prompt Studio, the rest belongs to the page itself.
// An empty or unknown address opens the Dashboard and is left as it is.
import { useSyncExternalStore } from "react";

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

const subscribe = (f: () => void) => {
  addEventListener("hashchange", f);
  return () => removeEventListener("hashchange", f);
};
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash);
