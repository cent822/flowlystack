// Hands a text from one page to an editor as an unsaved draft (Collections "Use as prompt" and "Open with this text"). The text travels
// through sessionStorage, under the released app's own key, and is read once, by the page that opens: the new-prompt page ("new") or the
// page of that prompt (its ID). Nothing is saved by this; the person reviews the draft and presses Save.
import { previousAddress } from "./leave";

const KEY = "flowlystack-draft";

export type Draft = { text: string; title: string; message: string; from: string };

/** Leaves a draft for `target` ("new" or a prompt ID). False when the browser keeps nothing, and then nothing should be opened. */
export function sendDraft(target: string, draft: Partial<Draft> & { text: string }) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ target, title: "", message: "", from: "Collections", ...draft })); return true; } catch { return false; }
}

let returns: { page: string; to: string } | null = null;
/** Where Back goes from a page that was opened with a handed-over text: the page that sent it (the chat), else nowhere special. */
export function handedFrom(here: string) {
  return returns && returns.to && returns.page === here.split("?")[0] ? returns.to : null;
}

/** The waiting draft when it is meant for `target`. It is removed, so a reload does not apply it twice. */
export function takeDraft(target: string): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!d || d.target !== target || typeof d.text !== "string") return null;
    sessionStorage.removeItem(KEY);
    returns = { page: location.hash.split("?")[0], to: previousAddress() ?? "" };
    return { text: d.text, title: String(d.title ?? ""), message: String(d.message ?? ""), from: String(d.from || "Collections") };
  } catch { return null; }
}
