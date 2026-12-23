// What the Gallery's charts have in common: the width of the card, colours by role, the tooltip, and the brush.
// Charts are React elements with D3 for the scales and shapes. Text is 12px at every width and takes its colour from the style, never a series colour.
import { createContext, type PointerEvent, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { hideTip, showTip } from "@/shared/chart-tip";

export const MIN_WIDTH = 160;   // a card can be about 230px wide; nothing below 160 is drawn
/** The width of the box this ref is on, kept up to date. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null), [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!, read = () => setWidth(Math.max(MIN_WIDTH, Math.floor(el.clientWidth)));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A topic group's colour: the eight chart colours in order (DESIGN-theme-02.md, Q2). They are CSS variables, so a change of theme needs no redraw. */
export const groupColour = (k: number) => `var(--chart-${(k % 8) + 1})`;
/** The agents, and the file types of Documents mode (S7-R21: Theme 02's own slots instead of the released app's table; any other kind of file is amber). */
const AGENTS: Record<string, number> = { claude: 2, codex: 3, ollama: 6, markdown: 1, pdf: 2, text: 3, json: 5, jsonl: 6 };
/** An agent (or a file type) keeps its colour whatever the filters are. */
export const agentColour = (a: string) => `var(--chart-${AGENTS[a] ?? 4})`;

/** The tooltip of the Dashboard's charts (shared/chart-tip.tsx): lines of text, kept inside the window. */
export function useTip() {
  const me = useRef({}).current;
  useEffect(() => () => hideTip(me), [me]);
  return { show: (e: { clientX: number; clientY: number }, lines: string[]) => showTip({ owner: me, lines, at: { x: e.clientX, y: e.clientY } }), hide: () => hideTip(me) };
}

type Brush = {
  /** The area a drag may start in, and the pixels it snaps to (the calendar's whole weeks). */
  left: number; right: number; top: number; bottom: number; snap?: (x0: number, x1: number) => [number, number];
  /** A finished drag, and a click on empty space while a range is set. */
  done: (x0: number, x1: number) => void; clear: () => void; hasRange: boolean; hide: () => void;
};
const THRESHOLD = 4;   // a press that moves less than this is a click, and goes to the mark under it

/** A drag on a chart picks a range, starting anywhere on it, also on a mark. A click is not a drag and reaches the mark. Mouse and touch. */
export function useBrush(b: Brush) {
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const s = useRef({ on: false, moved: false, start: 0, swallow: false, id: -1 }), now = useRef(b);
  now.current = b;
  const at = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const clamp = (x: number) => Math.max(now.current.left, Math.min(now.current.right, x));
  const range = (x: number): [number, number] => { const lo = Math.min(s.current.start, x), hi = Math.max(s.current.start, x); return now.current.snap ? now.current.snap(lo, hi) : [lo, hi]; };
  return {
    drag, dragging: () => s.current.moved,
    props: {
      onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
        const { x, y } = at(e), { left, right, top, bottom } = now.current;
        s.current.swallow = false;
        if (e.button !== 0 || x < left || x > right || y < top || y > bottom) return;
        Object.assign(s.current, { on: true, moved: false, start: x, id: e.pointerId });
      },
      onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const x = clamp(at(e).x);
        if (!s.current.moved) {
          if (Math.abs(x - s.current.start) < THRESHOLD) return;
          s.current.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          now.current.hide();
        }
        setDrag(range(x));
      },
      onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const moved = s.current.moved;
        s.current.on = false;
        if (!moved) return;
        const [lo, hi] = range(clamp(at(e).x));
        s.current.swallow = true;   // the click that ends a drag is not a click on a mark
        s.current.moved = false;
        setDrag(null);
        if (hi - lo >= 1) now.current.done(lo, hi);
      },
      onPointerCancel: () => { Object.assign(s.current, { on: false, moved: false }); setDrag(null); },
      onClickCapture: (e: React.MouseEvent) => { if (s.current.swallow) { s.current.swallow = false; e.stopPropagation(); } },
      onClick: (e: React.MouseEvent) => { if (now.current.hasRange && !(e.target as Element).closest("[data-mark]")) now.current.clear(); },
    },
  };
}

type BoxOptions = {
  /** The area a drag may use: the whole drawing, 0 to `width` and 0 to `height`. */
  width: number; height: number;
  /** A finished drag (pixels), and a click on empty space while a box is set. */
  done: (x0: number, y0: number, x1: number, y1: number) => void; clear: () => void; hasBox: boolean; hide: () => void;
};

/** The map's box: a drag in two directions, starting anywhere (also on a dot). A click is not a drag and reaches the dot under it; a click on empty space clears the
 *  box. The same pointer code as useBrush, in two directions. Mouse, and touch where the page does not scroll. */
export function useBox(b: BoxOptions) {
  const [drag, setDrag] = useState<[number, number, number, number] | null>(null);
  const s = useRef({ on: false, moved: false, x: 0, y: 0, swallow: false, id: -1 }), now = useRef(b);
  now.current = b;
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(now.current.width, e.clientX - r.left)), y: Math.max(0, Math.min(now.current.height, e.clientY - r.top)) };
  };
  const box = (x: number, y: number): [number, number, number, number] => [Math.min(s.current.x, x), Math.min(s.current.y, y), Math.max(s.current.x, x), Math.max(s.current.y, y)];
  return {
    drag, dragging: () => s.current.moved,
    props: {
      onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
        s.current.swallow = false;
        if (e.button !== 0) return;
        Object.assign(s.current, { on: true, moved: false, ...at(e), id: e.pointerId });
      },
      onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const { x, y } = at(e);
        if (!s.current.moved) {
          if (Math.max(Math.abs(x - s.current.x), Math.abs(y - s.current.y)) < THRESHOLD) return;
          s.current.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          now.current.hide();
        }
        setDrag(box(x, y));
      },
      onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const moved = s.current.moved;
        s.current.on = false;
        if (!moved) return;
        const [x0, y0, x1, y1] = box(at(e).x, at(e).y);
        s.current.swallow = true;   // the click that ends a drag is not a click on a dot
        s.current.moved = false;
        setDrag(null);
        if (x1 - x0 >= 1 && y1 - y0 >= 1) now.current.done(x0, y0, x1, y1);
      },
      onPointerCancel: () => { Object.assign(s.current, { on: false, moved: false }); setDrag(null); },
      onClickCapture: (e: React.MouseEvent) => { if (s.current.swallow) { s.current.swallow = false; e.stopPropagation(); } },
      onClick: (e: React.MouseEvent) => { if (now.current.hasBox && !(e.target as Element).closest("[data-mark]")) now.current.clear(); },
    },
  };
}

type AxisBrushOptions = {
  /** The axes: a key and where it stands (pixels from the left). A drag may start within `half` pixels of one, between `top` and `bottom`. */
  axes: { k: string; x: number }[]; top: number; bottom: number; half?: number;
  /** A finished drag on an axis: where it started and ended, as fractions of the axis (0 at the top). A click on an axis that has a brush clears it. */
  done: (k: string, from: number, to: number) => void; clear: (k: string) => void; has: (k: string) => boolean; hide: () => void;
};

/** The style chart's brushes: a drag along an axis keeps the prompts in that range. Our own pointer code, the vertical twin of useBrush (S7-R5: a drag starts where you press).
 *  Mouse, and touch on the axis, which holds still for it (`touch-action: none` on the strips). */
export function useAxisBrush(b: AxisBrushOptions) {
  const [drag, setDrag] = useState<{ k: string; from: number; to: number } | null>(null);
  const s = useRef({ on: false, moved: false, k: "", y: 0, id: -1 }), now = useRef(b);
  now.current = b;
  const at = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const frac = (y: number) => Math.max(0, Math.min(1, (y - now.current.top) / (now.current.bottom - now.current.top)));
  return {
    drag,
    props: {
      onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
        const { x, y } = at(e), { axes, top, bottom, half = 12 } = now.current, hit = axes.find((a) => Math.abs(a.x - x) <= half);
        if (e.button !== 0 || !hit || y < top || y > bottom) return;
        Object.assign(s.current, { on: true, moved: false, k: hit.k, y, id: e.pointerId });
      },
      onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const y = Math.max(now.current.top, Math.min(now.current.bottom, at(e).y));
        if (!s.current.moved) {
          if (Math.abs(y - s.current.y) < THRESHOLD) return;
          s.current.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          now.current.hide();
        }
        setDrag({ k: s.current.k, from: frac(Math.min(s.current.y, y)), to: frac(Math.max(s.current.y, y)) });
      },
      onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
        if (!s.current.on || e.pointerId !== s.current.id) return;
        const { k, y, moved } = s.current, end = Math.max(now.current.top, Math.min(now.current.bottom, at(e).y));
        s.current.on = false;
        s.current.moved = false;
        setDrag(null);
        if (!moved) { if (now.current.has(k)) now.current.clear(k); return; }
        if (Math.abs(end - y) >= 1) now.current.done(k, frac(Math.min(y, end)), frac(Math.max(y, end)));
      },
      onPointerCancel: () => { Object.assign(s.current, { on: false, moved: false }); setDrag(null); },
    },
  };
}

/** The chosen range, drawn over the chart: it takes no clicks. */
export function Chosen({ x0, x1, top, bottom }: { x0: number; x1: number; top: number; bottom: number }) {
  return <rect data-chosen="" x={x0} y={top} width={Math.max(1, x1 - x0)} height={bottom - top} pointerEvents="none" style={{ fill: "var(--ink)", fillOpacity: 0.1, stroke: "var(--ink)" }} />;
}

/** The card's title and caption: the text label of its drawing. */
export const LabelContext = createContext("");

/** The drawing of one card: an SVG of the card's width, labelled with the card's title and caption. */
export function Svg({ width, height, children, ...rest }: { width: number; height: number; children: ReactNode } & React.SVGProps<SVGSVGElement>) {
  return <svg role="img" aria-label={useContext(LabelContext)} width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block max-w-full select-none text-[12px] [touch-action:pan-y] [&_text]:fill-(--soft)" {...rest}>{children}</svg>;
}
