// Arrow keys in a list: ↑ and ↓ move a highlight through the rows as soon as the page is open, Enter opens the highlighted row, Esc removes
// the highlight. Nothing is highlighted before the first arrow key. A dialog, a menu, ⌘K or a text field keeps its own keys.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { dialogOpen, menuOpen } from "@/lib/hotkeys";

/** `list` holds one child element for each of `ids`, in the same order. `open(id)` is what Enter does. `search` is the page's search field:
 *  the keys work from it too, it keeps the focus, and leaving it removes the highlight.
 *  While `marked` is set the rows must not react to a resting mouse: the highlight is the only lit row. */
export function useListKeys(list: RefObject<HTMLElement | null>, ids: string[], open: (id: string) => void, search?: RefObject<HTMLInputElement | null>) {
  const [at, setAt] = useState(-1), now = useRef({ at, ids, open }), mouse = useRef({ x: -1, y: -1 });
  now.current = { at, ids, open };
  const key = ids.join("\n");
  useEffect(() => setAt(-1), [key]);   // other rows: the old highlight means nothing any more
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || dialogOpen() || menuOpen()) return;
      const { at, ids, open } = now.current, el = document.activeElement, typing = !!el && el === search?.current;
      const free = !el || el === document.body || el === document.documentElement || typing;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!ids.length || !(free || el.matches("button, a, h1"))) return;
        e.preventDefault();
        const rows = [...(list.current?.children ?? [])], from = at < 0 && el ? rows.findIndex((r) => r.contains(el)) : at;   // from the row that has the focus
        if (!typing) (el as HTMLElement | null)?.blur();   // the highlight, not a focus ring, is the one selection
        const to = e.key === "ArrowDown" ? Math.min(from + 1, ids.length - 1) : Math.max(from - 1, -1);
        setAt(to);
        rows[to]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && at >= 0 && free) {
        e.preventDefault();
        open(ids[at]);
      } else if (e.key === "Escape" && at >= 0 && free) setAt(-1);
    };
    const left = (e: FocusEvent) => { if (e.target === search?.current) setAt(-1); };
    document.addEventListener("keydown", down);
    document.addEventListener("focusout", left);
    return () => { document.removeEventListener("keydown", down); document.removeEventListener("focusout", left); };
  }, [list, search]);
  const onPointerMove = (e: PointerEvent) => {   // the browser also reports a move when a row scrolls under a resting mouse: that one does not count
    const { x, y } = mouse.current, moved = e.movementX || e.movementY || (x >= 0 && (e.clientX !== x || e.clientY !== y));
    mouse.current = { x: e.clientX, y: e.clientY };
    if (moved && now.current.at >= 0) setAt(-1);
  };
  return { at, marked: at >= 0, onPointerMove };
}
