// What the step 3 charts share: one point at a time is marked and has the chart's tooltip, chosen with the keys, the mouse or a tap.
// The chart says what a point's lines are, where it is on the screen and which point a key leads to.
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { hideTip, showTip, tipOf } from "@/shared/chart-tip";

type Spot = { x: number; y: number };
export type Chart = {
  count: number;
  lines: (i: number) => string[];
  anchor: (i: number) => Spot;
  /** The point a key leads to from `i`; undefined: not a key of this chart. */
  step: (key: string, i: number) => number | undefined;
  /** Where the keyboard starts. */
  first: number;
};

export function usePoint(chart: Chart) {
  const me = useRef({}).current;
  const [mark, setMark] = useState<number | null>(null), [said, setSaid] = useState("");
  const now = useRef(chart);
  now.current = chart;
  const held = useRef<{ i: number; at?: Spot } | null>(null), chosen = useRef<number | null>(null);

  const show = (i: number, at?: Spot) => {   // `at`: the mouse or finger; without it the point was chosen with the keys
    held.current = { i, at };
    setMark(i);
    const lines = now.current.lines(i);
    if (!at) setSaid(lines.join(", "));
    showTip({ owner: me, lines, at: at ?? (() => now.current.anchor(i)) });
  };
  const off = () => { held.current = null; setMark(null); hideTip(me); };

  // new numbers: the same point says them, only while its tooltip is still there
  const text = held.current && held.current.i < chart.count ? chart.lines(held.current.i).join("\n") : "";
  useLayoutEffect(() => {
    if (tipOf(me) && held.current && held.current.i < now.current.count) show(held.current.i, held.current.at);
  }, [text]);

  // the mark leaves with the tooltip, also when a scroll or a tap elsewhere took that away
  useEffect(() => {
    const gone = () => requestAnimationFrame(() => { if (!tipOf(me)) setMark(null); });
    document.addEventListener("scroll", gone, true);
    document.addEventListener("pointerdown", gone, true);
    return () => { document.removeEventListener("scroll", gone, true); document.removeEventListener("pointerdown", gone, true); hideTip(me); };
  }, [me]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const { count, first, step } = now.current;
    const from = Math.min(count - 1, chosen.current ?? first), n = step(e.key, from);
    if (n === undefined) return;
    e.preventDefault();
    chosen.current = tipOf(me) || e.key === "Home" || e.key === "End" ? Math.max(0, Math.min(count - 1, n)) : from;   // the first arrow shows where one is
    show(chosen.current);
  };
  const onFocus = (e: React.FocusEvent) => { if (e.currentTarget.matches(":focus-visible")) show(Math.min(now.current.count - 1, chosen.current ?? now.current.first)); };

  return {
    mark, said, show,
    /** The mouse left the chart. */
    leave: (e: React.PointerEvent | PointerEvent) => { if (e.pointerType === "mouse") off(); },
    keys: { tabIndex: 0, onKeyDown, onFocus, onBlur: off },
  };
}
