// One question before a page with unsaved edits is left: the sidebar, the breadcrumb, the account menu, any other link inside the app, and the
// command palette all come through here. A page says when it has something to lose with onLeave({dirty, ...}); a page that has its own Back button
// asks the same question there. Not covered: the browser's own Back and Forward (the address has already changed when the app hears of it).
import { confirmDialog } from "./dialog.js";

const guards = [];
/** dirty(to): true while the page is on screen and leaving for the address `to` would lose an edit. discard(): forget the edit. ask: dialog texts. */
export const onLeave = (g) => { guards.push(g); };
const blocking = (to) => (to === location.hash ? undefined : guards.find((g) => g.dirty(to)));

/** True when the app may go to `to`: nothing unsaved, or the user chose to discard it. */
export async function mayLeave(to) {
  const g = blocking(to);
  if (!g) return true;
  const ok = await confirmDialog({ title: "Unsaved changes", message: "Discard your unsaved changes?", confirmLabel: "Discard", danger: true, ...(g.ask?.() || {}) });
  if (ok) { window.onbeforeunload = null; g.discard?.(); }
  return ok;
}
/** Go to a page of the app from code, after the question when there is something unsaved. */
export async function go(to) { if (await mayLeave(to)) location.hash = to; }

document.addEventListener("click", (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // opens elsewhere: this page stays
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || a.target === "_blank" || a.hasAttribute("data-home")) return;   // data-home (breadcrumb): goes through the page's own Back, which asks
  const to = a.getAttribute("href");
  if (!blocking(to)) return;
  e.preventDefault(); e.stopPropagation();
  go(to);
}, true);
