// The Gallery's two modes, Prompts (the Library) and Documents (what was imported into Collections): which one is shown, and the words and numbers of each. The two modes never
// share a snapshot, a filter, a selection or a slide. The charts and the page read the words through the view (`useView().words`), so no chart asks "is this Documents mode".
import { readAddress, useAddress } from "@/lib/route";
import { type Snapshot, type Source, isDocs } from "./data";
import { DOC_SLIDE_TITLES, SLIDE_TITLES } from "./names";

const KEY = "gal-source";   // the browser's memory of the choice, a convenience only; the address wins over it

/** The choice remembered in this browser: Documents, else Prompts (also in a private window, where storage may be refused). */
export function remembered(): Source {
  try { return localStorage.getItem(KEY) === "documents" ? "documents" : "prompts"; } catch { return "prompts"; }
}
export function remember(source: Source) {
  try { localStorage.setItem(KEY, source); } catch { /* not remembered */ }
}
/** `?source=documents` or `?source=prompts` in the address wins. Any other value counts as absent: the remembered choice decides, else Prompts. */
export function sourceOf(query: URLSearchParams): Source {
  const q = query.get("source");
  return q === "documents" || q === "prompts" ? q : remembered();
}
export const useSource = () => sourceOf(useAddress().query);
/** For what is outside the page (⌘K): the mode of the address as it is now. */
export const currentSource = () => sourceOf(readAddress(location.hash).query);

export const slideIds = (source: Source) => Object.keys(source === "documents" ? DOC_SLIDE_TITLES : SLIDE_TITLES);
export const slideTitles = (source: Source): Record<string, string> => (source === "documents" ? DOC_SLIDE_TITLES : SLIDE_TITLES);
/** The address of a slide of a mode: Documents says so, Prompts has none (as it always had). */
export const slideHref = (source: Source, id: string) => `#/gallery/${id}${source === "documents" ? "?source=documents" : ""}`;

export type Words = {
  noun: string; label: string; /** the filter bar's label for the first row of chips (agents, or file types) */ type: string; loading: string; /** "from your Library" / "from your documents" */ from: string; panelEmpty: string;
};
export const WORDS: Record<Source, Words> = {
  prompts: {
    noun: "prompt", label: "Prompts", type: "Agent", loading: "Reading your prompts…", from: "Library",
    panelEmpty: "No prompts yet. Prompts you send to Claude, Codex or Open WebUI are captured here once the hook is set up.",
  },
  documents: {
    noun: "document", label: "Documents", type: "Type", loading: "Reading your documents…", from: "documents",
    panelEmpty: "No documents yet. Import documents in Collections and they show up here.",
  },
};
export const wordsOf = (snap: Snapshot) => WORDS[isDocs(snap) ? "documents" : "prompts"];

/** Under this many the page explains itself and shows no charts. Documents say it in their snapshot (`min_structure`). */
export const MIN_STRUCTURE = 10;
export const minStructure = (snap: Snapshot) => (isDocs(snap) ? snap.min_structure : MIN_STRUCTURE);
/** How many a card that needs a crowd asks for: a prompt card says its own number (50), a document card takes the snapshot's `min_card`. */
export const minCard = (snap: Snapshot, min: number | true | undefined) => (!min ? 0 : isDocs(snap) ? snap.min_card : min === true ? 50 : min);
/** The notice "grouped by words, not meaning" shows from this many on; below it the charts themselves say they need more. */
export const noticeFrom = (snap: Snapshot) => minCard(snap, true);
