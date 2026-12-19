// Arrow keys in a list: ↑ and ↓ move a highlight through the rows as soon as the page is open, Enter opens the highlighted row, Esc removes
// the highlight. Nothing is highlighted before the first arrow key. A dialog, a menu, ⌘K or a text field keeps its own keys.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { dialogOpen, menuOpen } from "@/lib/hotkeys";

/** The rows are cards side by side: ← and → move too, ↑ and ↓ go a whole row, and `more` is asked for at the last loaded row. */
export type Grid = { more: () => void };

/** `list` holds one child element for each of `ids`, in the same order. `open(id)` is what Enter does. `search` is the page's search field:
 *  the keys work from it too, it keeps the focus, and leaving it removes the highlight.
 *  While `marked` is set the rows must not react to a resting mouse: the highlight is the only lit row. */
export function useListKeys(list: RefObject<HTMLElement | null>, ids: string[], open: (id: string) => void, search?: RefObject<HTMLInputElement | null>, grid?: Grid) {
  const [at, setAt] = useState(-1), now = useRef({ at, ids, open, grid }), mouse = useRef({ x: -1, y: -1 });
  now.current = { at, ids, open, grid };
  const key = ids.join("\n"), before = useRef(key);
  useEffect(() => {   // other rows: the old highlight means nothing any more. In a grid, more cards under the same ones keep it
    if (!(now.current.grid && key.startsWith(before.current + "\n"))) setAt(-1);
    before.current = key;
  }, [key]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || dialogOpen() || menuOpen()) return;
      const { at, ids, open, grid } = now.current, el = document.activeElement, typing = !!el && el === search?.current;
      const free = !el || el === document.body || el === document.documentElement || typing;
      const side = !!grid && !typing && (e.key === "ArrowLeft" || e.key === "ArrowRight");   // ← → in the search field move its cursor
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || side) {
        if (!ids.length || !(free || el.matches("button, a, h1"))) return;
        e.preventDefault();
        const rows = [...(list.current?.children ?? [])], from = at < 0 && el ? rows.findIndex((r) => r.contains(el)) : at;   // from the row that has the focus
        if (!typing) (el as HTMLElement | null)?.blur();   // the highlight, not a focus ring, is the one selection
        const forward = e.key === "ArrowDown" || e.key === "ArrowRight", last = ids.length - 1;
        let to = forward ? Math.min(from + 1, last) : Math.max(from - 1, -1);
        if (grid) {
          const columns = Math.max(1, rows.filter((r) => (r as HTMLElement).offsetTop === (rows[0] as HTMLElement).offsetTop).length);
          const lastRow = Math.floor(last / columns) * columns;
          if (from < 0) to = forward ? 0 : -1;
          else if (e.key === "ArrowLeft") to = Math.max(from - 1, 0);
          else if (e.key === "ArrowUp") to = from - columns < 0 ? -1 : from - columns;
          else if (e.key === "ArrowDown") to = from >= lastRow ? from : Math.min(from + columns, last);
          if (forward && Math.max(from, to) >= Math.min(lastRow, last - 1)) grid.more();
        }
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
