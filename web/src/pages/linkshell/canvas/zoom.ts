// Pan and zoom, and the glides: d3-zoom owns the transform, the picture's layer is moved at once (no React in between), and the grid follows.
// A glide (fit, the zoom buttons, Tab) takes 160 to 350 ms; with "reduce motion" it jumps.
import { select, zoom as d3zoom, zoomIdentity } from "d3";
import { MAX_K, MIN_K, centredOn, fitView, gridStep } from "./geometry";
import type { Box, View } from "./types";

export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Zoom = ReturnType<typeof createZoom>;
export function createZoom(stage: HTMLElement, world: HTMLElement, opts: { onView: (v: View) => void; bounds: () => Box | null }) {
  let t = zoomIdentity, space = false, grabs: (e: MouseEvent) => boolean = () => false, goal: { v: View; until: number } | null = null;   // goal: where a glide that is still going will end, so quick presses of + or - add up
  const sel = select(stage), size = () => [stage.clientWidth, stage.clientHeight] as const;
  const moved = () => ({ x: t.x, y: t.y, k: t.k });
  const z = d3zoom<HTMLElement, unknown>().scaleExtent([MIN_K, MAX_K])
    // The wheel pans unless Ctrl or ⌘ is held (then it zooms, as a pinch does); a drag on the background, the middle button, or Space with a drag pans;
    // Shift is the selection box; the controls and a link's wide hit path are left to themselves.
    .filter((e: MouseEvent & WheelEvent) => {
      const target = e.target as Element;
      if (target.closest("[data-ctl]")) return false;
      if (e.type === "wheel") return e.ctrlKey || e.metaKey;
      if (e.button === 1) return true;
      if (e.button || e.shiftKey) return false;
      return space || (!target.closest("[data-hit]") && !grabs(e));   // a press that moves a card or a frame, resizes, or links is not a pan
    })
    .on("start", () => { stage.dataset.panning = ""; })
    .on("end", () => { delete stage.dataset.panning; })
    .on("zoom", (e) => {
      t = e.transform;
      world.style.transform = `translate(${t.x}px,${t.y}px) scale(${t.k})`;
      const step = gridStep(t.k);
      stage.style.backgroundSize = `${step}px ${step}px`;
      stage.style.backgroundPosition = `${t.x}px ${t.y}px`;
      opts.onView(moved());
    });
  sel.call(z).on("dblclick.zoom", null);

  /** Goes to a view: at once, or in `ms` (never with "reduce motion"). */
  const to = (v: View, ms = 0) => {
    goal = ms && !reduced() ? { v, until: performance.now() + ms } : null;
    const T = zoomIdentity.translate(v.x, v.y).scale(Math.min(MAX_K, Math.max(MIN_K, v.k)));
    sel.interrupt();
    if (!ms || reduced()) sel.call(z.transform, T); else sel.transition().duration(ms).call(z.transform, T);
  };
  /** The view with zoom `k`, round the middle of the stage, from where the picture is or is going. */
  const zoomed = (k: number): View => {
    const b = goal && performance.now() < goal.until ? goal.v : moved(), [W, H] = size(), nk = Math.min(MAX_K, Math.max(MIN_K, k * b.k));
    return { x: W / 2 - ((W / 2 - b.x) / b.k) * nk, y: H / 2 - ((H / 2 - b.y) / b.k) * nk, k: nk };
  };
  return {
    get: moved,
    to,
    /** The zoom buttons: 1.25 times in or out, round the middle. */
    by: (factor: number, ms = 160) => to(zoomed(factor), ms),
    reset: (ms = 200) => { const b = goal && performance.now() < goal.until ? goal.v : moved(); to(zoomed(1 / b.k), ms); },
    fit: (ms = 350) => { const [W, H] = size(); to(fitView(opts.bounds(), W, H), ms); },
    centreOn: (wx: number, wy: number, ms = 250) => { const [W, H] = size(); to(centredOn(wx, wy, W, H, t.k), ms); },
    /** A scroll or a two-finger move: the picture follows the fingers. */
    pan: (dx: number, dy: number) => { goal = null; sel.interrupt(); sel.call(z.translateBy, -dx / t.k, -dy / t.k); },
    /** The middle button with the wheel: zoom round the pointer. */
    zoomAt: (factor: number, at: [number, number]) => { goal = null; sel.interrupt(); sel.call(z.scaleBy, factor, at); },
    setSpace: (on: boolean) => { space = on; stage.toggleAttribute("data-space", on); },
    isSpace: () => space,
    /** What the pointer would take hold of (a block, a frame, a corner, a port): a drag from there is not a pan. Set by input.ts. */
    setGrab: (f: (e: MouseEvent) => boolean) => { grabs = f; },
    destroy: () => { sel.interrupt(); sel.on(".zoom", null); },
  };
}
