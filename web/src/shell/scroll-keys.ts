// The keys that scroll a page work as soon as it is open. The browser itself scrolls only what was clicked or holds the focus, and after a
// sidebar link or a menu the focus is still outside the page. The focus is not moved for this: the first Tab still goes to Search.
import { type RefObject, useEffect } from "react";
import { dialogOpen, menuOpen } from "@/lib/hotkeys";

const LINE = 40, SCREEN = 0.875;   // as browsers do it: an arrow key, and the part of the window that Page Down moves

export function useScrollKeys(page: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let pressed: Node | null = null, goal = 0, last = -1000;
    const mouse = (e: MouseEvent) => { pressed = e.target as Node; };
    const down = (e: KeyboardEvent) => {
      const main = page.current, at = document.activeElement, free = !at || at === document.body || at === document.documentElement, space = e.key === " ";
      if (!main || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || (e.shiftKey && !space) || dialogOpen() || menuOpen()) return;
      // Where the browser does it right: the focus is in the page, or the last click was there (perhaps in a box that scrolls by itself).
      if (free ? pressed?.isConnected && main.contains(pressed) : main.contains(at)) return;
      if (!free && (space || !at.matches("aside :is(a, button), header :is(a, button)"))) return;
      const end = main.scrollHeight - main.clientHeight, screen = main.clientHeight * SCREEN;
      const now = e.timeStamp - last < 250 ? goal : main.scrollTop;   // quick presses add up while the page is still moving
      const to = { ArrowDown: now + LINE, ArrowUp: now - LINE, PageDown: now + screen, PageUp: now - screen, " ": now + (e.shiftKey ? -screen : screen), Home: 0, End: end }[e.key];
      if (to === undefined || end <= 0) return;
      e.preventDefault();
      goal = Math.max(0, Math.min(end, to));
      last = e.timeStamp;
      main.scrollTo({ top: goal, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    };
    addEventListener("mousedown", mouse, true);
    addEventListener("keydown", down);   // on the window, so a list, a button or a menu has had the key first
    return () => { removeEventListener("mousedown", mouse, true); removeEventListener("keydown", down); };
  }, [page]);
}
