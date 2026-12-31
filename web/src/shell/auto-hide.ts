// The sidebar rests as a strip of icons. A pointer that stays on it, or the keyboard focus inside it, opens it over the page ("peek");
// leaving closes it. The account menu belongs to the sidebar: React reports the pointer over the menu as still inside it.
import { type FocusEvent, type PointerEvent, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";

const OPEN_MS = 120, CLOSE_MS = 140;   // a pointer sweeping past does not open it, a small slip does not close it
const MENU_MS = 160;                   // how long the account menu stays after the pointer has left

const small = matchMedia("(max-width: 860px)");
const subscribe = (f: () => void) => {
  small.addEventListener("change", f);
  return () => small.removeEventListener("change", f);
};
/** In a narrow window a pinned sidebar lies over the page instead of beside it. */
export const useNarrow = () => useSyncExternalStore(subscribe, () => small.matches);

type Options = { side: RefObject<HTMLElement | null>; pinned: boolean; unpin: () => void; menu: boolean; closeMenu: () => void; close: RefObject<() => void> };

export function useAutoHide(options: Options) {
  const [peek, setPeek] = useState(false);
  const now = useRef({ ...options, peek, hover: false, pressed: false, done: false, opening: 0, closing: 0, menuTimer: 0 }).current;
  Object.assign(now, options, { peek });   // the timers below always see the latest values

  const focusInside = () => !!now.side.current?.matches(":has(:focus-visible)");
  const held = () => now.menu || focusInside() || !!document.querySelector("[role=dialog],[role=alertdialog]");
  const wantOpen = () => {
    if (now.opening || now.peek || !now.hover || now.pressed || now.pinned || now.done) return;
    now.opening = window.setTimeout(() => { now.opening = 0; if (now.hover && !now.pressed && !now.pinned) setPeek(true); }, OPEN_MS);
  };
  const wantClose = () => {
    clearTimeout(now.closing);
    now.closing = window.setTimeout(() => {
      if (now.hover || !now.peek) return;
      if (held()) wantClose(); else setPeek(false);
    }, CLOSE_MS);
  };

  // After a choice in ⌘K the sidebar is done: it closes under the pointer and stays closed until the pointer has left and returned
  options.close.current = () => {
    now.done = true;
    clearTimeout(now.opening);
    now.opening = 0;
    clearTimeout(now.closing);
    if (now.side.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    setPeek(false);
  };

  useEffect(() => setPeek(false), [options.pinned]);
  useEffect(() => {   // narrow and pinned: a tap outside, or on a page, closes it. The tap also reaches what lies under the dimming
    const tap = (e: MouseEvent) => {
      const at = e.target as Element;
      if (!small.matches || !now.pinned || at.closest("[data-pin],[data-slot=menu-popup],[data-slot=command-dialog-popup]")) return;   // a choice in ⌘K is handled in shell.tsx
      if (e.defaultPrevented || at.closest("[data-slot=dialog-viewport]:has([data-leave])")) return;   // the unsaved question: Cancel leaves everything as it was
      if (!now.side.current?.contains(at) || at.closest("a")) now.unpin();
    };
    document.addEventListener("click", tap);
    return () => {
      document.removeEventListener("click", tap);
      [now.opening, now.closing, now.menuTimer].forEach(clearTimeout);
    };
  }, [now]);

  return {
    peek,
    handlers: {
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        clearTimeout(now.closing);
        clearTimeout(now.menuTimer);
        now.hover = true;
        now.pressed = e.buttons !== 0;   // a held button is a drag, not a wish to open
        wantOpen();
      },
      onPointerMove: (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        now.pressed = e.buttons !== 0;
        wantOpen();
      },
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        now.hover = false;
        now.done = false;
        clearTimeout(now.opening);
        now.opening = 0;
        clearTimeout(now.menuTimer);
        if (now.menu) now.menuTimer = window.setTimeout(() => now.closeMenu(), MENU_MS);
        wantClose();
      },
      onFocus: () => {
        if (now.pinned || !focusInside()) return;
        clearTimeout(now.closing);
        setPeek(true);
      },
      onBlur: (e: FocusEvent) => { if (!now.side.current?.contains(e.relatedTarget) && !now.hover) wantClose(); },
    },
  };
}
