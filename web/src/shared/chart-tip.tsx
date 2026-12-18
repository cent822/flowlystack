// The tooltip of the Dashboard's charts. It gets lines of text, never an HTML string; the first line is the heading. It follows the mouse,
// a tap or a chart's keyboard point, and stays inside the window. A page with charts holds one <ChartTip />; charts call showTip.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

type Point = { x: number; y: number };
/** `at`: where the mouse or finger is, or a function that finds the keyboard point again after a scroll. `owner`: who showed it. */
export type Tip = { owner: object; lines: string[]; at: Point | (() => Point) };

let tip: Tip | null = null;
const listeners = new Set<() => void>();
const set = (next: Tip | null) => { tip = next; listeners.forEach((f) => f()); };
export const showTip = (next: Tip) => set(next);
export const hideTip = (owner: object) => { if (tip?.owner === owner) set(null); };
export const tipOf = (owner: object) => (tip?.owner === owner ? tip : null);

const GAP = 14, EDGE = 8;

export function ChartTip() {
  const now = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => tip);
  const box = useRef<HTMLDivElement>(null), [moved, setMoved] = useState(0);
  useLayoutEffect(() => {
    // a tap outside takes it away (a tap on a chart shows it again, with its click); a scroll too, unless it belongs to a keyboard point
    const away = () => set(null);
    const scrolled = () => { if (typeof tip?.at === "function") setMoved((n) => n + 1); else set(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") set(null); };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", scrolled, true);
    document.addEventListener("keydown", key);
    addEventListener("resize", scrolled);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", scrolled, true);
      document.removeEventListener("keydown", key);
      removeEventListener("resize", scrolled);
      set(null);
    };
  }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !now) return;
    const { x, y } = typeof now.at === "function" ? now.at() : now.at, w = el.offsetWidth, h = el.offsetHeight;
    const right = document.documentElement.clientWidth, bottom = document.documentElement.clientHeight;
    el.style.left = `${Math.max(EDGE, x + GAP + w > right - EDGE ? x - GAP - w : x + GAP)}px`;
    el.style.top = `${Math.max(EDGE, y + GAP + h > bottom - EDGE ? y - GAP - h : y + GAP)}px`;
  }, [now, moved]);
  if (!now) return null;
  return createPortal(
    <div ref={box} data-chart-tip="" aria-hidden="true" className="num pointer-events-none fixed top-0 left-0 z-40 max-w-[min(280px,calc(100vw-16px))] rounded-lg border bg-(--card) px-2.5 py-2 font-medium text-[13px] leading-[1.45] shadow-(--sh-md)">
      {now.lines.map((line, i) => <p key={i} className={i ? "" : "font-semibold"}>{line}</p>)}
    </div>,
    document.body,
  );
}
