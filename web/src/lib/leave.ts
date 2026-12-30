// One question before a page with unsaved edits is left. Every link inside the app comes through here, and so does code that uses go().
// A page says when it has something to lose with useLeave(). The browser's own Back and Forward ask too: the address has already changed when
// the app hears of it, so we go back to where the edits are, ask, and go on only after Discard.
import { useEffect, useRef, useSyncExternalStore } from "react";

type Words = { title: string; message: string; confirm: string; /** The button that keeps the edit; "Cancel" when not given. */ cancel?: string };
/** `dirty(to)`: true when leaving for the address `to` would lose an edit; `to` is "" when the whole app is left (reload, closing the tab).
 *  `ask()`: the page's own words. `discard()`: forget the edit. */
export type Guard = { dirty: (to: string) => boolean; ask?: () => Partial<Words>; discard?: () => void };

const guards = new Set<Guard>();
const blocking = (to: string, from = location.hash) => (to === from ? undefined : [...guards].find((g) => g.dirty(to)));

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

// ---- the browser's own Back and Forward
// Each history entry gets a number, so that we know how far a step went. These two listeners are added before all others (route.ts imports
// this file), so while we are on the way back nobody else hears of the other address, and the page with the edits stays as it is.
let at = { n: (history.state as { n?: number } | null)?.n ?? 0, hash: location.hash };
history.replaceState({ n: at.n }, "");
const entries = new Map([[at.n, at.hash]]);
const rejected = new Set<string>();   // the addresses of steps that were taken back: nobody else is told of them
let held: { hash: string; to: string; steps: number } | undefined;   // on the way back from `to`

/** The address the app is showing, while the browser's is another one for a moment. */
export const heldHash = () => held?.hash;
/** The address of the entry before this one, if this visit has seen it. */
export const previousAddress = () => entries.get(at.n - 1);
/** The address was rewritten in place (replaceAddress), which the browser does not report. */
export function addressReplaced() { at.hash = location.hash; entries.set(at.n, at.hash); }

addEventListener("popstate", (e) => {
  let n = (history.state as { n?: number } | null)?.n;
  if (n === undefined) {   // a new entry: a link, or an address typed by hand
    const next = (n = at.n + 1), hash = location.hash;
    // Written a moment later: written at once, Chrome can bring back the address before this one when the page is reloaded right away
    setTimeout(() => { if (location.hash === hash && history.state === null) history.replaceState({ n: next }, ""); });
  }
  if (held) {
    e.stopImmediatePropagation();
    if (n !== at.n) { rejected.add(location.hash); history.go(at.n - n); return; }   // Back was pressed again meanwhile
    const { to, steps } = held;
    held = undefined;
    mayLeave(to).then((ok) => { if (ok) history.go(steps); });   // false at once when the question is already open
    return;
  }
  const to = location.hash, steps = n - at.n;
  rejected.clear();
  if (steps && blocking(to, at.hash)) {
    e.stopImmediatePropagation();
    held = { hash: at.hash, to, steps };
    rejected.add(to);
    history.go(-steps);
    return;
  }
  at = { n, hash: to };
  entries.set(n, to);
});
addEventListener("hashchange", (e) => {
  const from = new URL(e.oldURL).hash, to = new URL(e.newURL).hash;
  if (rejected.has(to)) e.stopImmediatePropagation();   // a step we are taking back
  else if (rejected.delete(from)) e.stopImmediatePropagation();   // the way back itself
});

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
