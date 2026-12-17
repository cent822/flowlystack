// One question before a page with unsaved edits is left. Every link inside the app comes through here, and so does code that uses go().
// A page says when it has something to lose with useLeave(). Not covered, as before: the browser's own Back and Forward.
import { useEffect, useRef, useSyncExternalStore } from "react";

type Words = { title: string; message: string; confirm: string };
/** `dirty(to)`: true when leaving for the address `to` would lose an edit; `to` is "" when the whole app is left (reload, closing the tab).
 *  `ask()`: the page's own words. `discard()`: forget the edit. */
export type Guard = { dirty: (to: string) => boolean; ask?: () => Partial<Words>; discard?: () => void };

const guards = new Set<Guard>();
const blocking = (to: string) => (to === location.hash ? undefined : [...guards].find((g) => g.dirty(to)));

/** A page with something to lose, for as long as it is on screen. */
export function useLeave(guard: Guard) {
  const now = useRef(guard);
  now.current = guard;
  useEffect(() => {
    const g: Guard = { dirty: (to) => now.current.dirty(to), ask: () => now.current.ask?.() ?? {}, discard: () => now.current.discard?.() };
    guards.add(g);
    return () => { guards.delete(g); };
  }, []);
}

// The question itself is drawn by shell/leave-dialog.tsx. Its words stay while it fades out.
let question: Words & { open: boolean } = { open: false, title: "", message: "", confirm: "" };
let settle: (discard: boolean) => void = () => {};
const listeners = new Set<() => void>();
const show = (q: typeof question) => { question = q; listeners.forEach((f) => f()); };
export const useQuestion = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => question);
export function answer(discard: boolean) {
  show({ ...question, open: false });
  settle(discard);
}

/** True when the app may go to `to`: nothing unsaved, or the user chose to discard it. */
export async function mayLeave(to: string) {
  const g = blocking(to);
  if (!g) return true;
  if (question.open) return false;   // one question at a time
  const discard = await new Promise<boolean>((done) => {
    settle = done;
    show({ title: "Unsaved changes", message: "Discard your unsaved changes?", confirm: "Discard", ...g.ask?.(), open: true });
  });
  if (discard) g.discard?.();
  return discard;
}
/** Goes to a page of the app from code. Never set location.hash directly: edits would be lost without a question. */
export async function go(to: string) { if (await mayLeave(to)) location.hash = to; }

let passing = false;   // the click below is our own, after Discard
document.addEventListener("click", (e) => {
  if (passing || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // with a key it opens elsewhere: this page stays
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#/"]');
  const to = a?.getAttribute("href");
  if (!a || !to || a.target === "_blank" || !blocking(to)) return;
  e.preventDefault();   // whoever else listens can see that this click goes nowhere yet
  mayLeave(to).then((ok) => {
    if (!ok) return;
    if (!a.isConnected) { location.hash = to; return; }   // the menu it was in has closed
    passing = true;
    a.click();
    passing = false;
  });
}, true);

addEventListener("beforeunload", (e) => {
  if (![...guards].some((g) => g.dirty(""))) return;
  e.preventDefault();
  e.returnValue = "";   // older browsers
});
