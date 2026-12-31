// The frame: the picture and what belongs to it: the legend line at the top, the zoom buttons and Full view, the tooltip (kept inside the picture), the sentence for "nothing to show",
// the text label of the canvas and the polite live region. The drawing itself is engine/draw.ts, plain code with no React in it; this file owns it for as long as the page is open.
import { MaximizeIcon, MinimizeIcon, MinusIcon, PauseIcon, PlayIcon, PlusIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { dialogOpen, menuOpen } from "@/lib/hotkeys";
import { useDark } from "@/lib/theme";
import { TYPE_LABEL, isType, nodeColour, useOverrides } from "./colours";
import { type Graph, createGraph } from "./engine/draw";
import { LAYOUTS } from "./engine/layouts";
import { Legend } from "./legend";
import { FocusBar } from "./focus";
import { findDrawn, LIT } from "./search";
import { choose, chosenNow, engine, focusNow, fullNow, kept, layoutNow, pausedNow, setFocus, setFull, setPaused, setRoot, useFocus, useFull, useLayout, useSearch } from "./store";
import type { Snapshot } from "./data";
import type { Subset } from "./subset";

type Tip = { text: string; x: number; y: number };

/** The tooltip: "Name · Library prompt", inside the picture on every side; a long title is cut with "…". */
function TipBox({ tip, host }: { tip: Tip; host: HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !host) return;
    const w = el.offsetWidth, h = el.offsetHeight, W = host.clientWidth, H = host.clientHeight, GAP = 14, EDGE = 8;
    el.style.left = `${Math.max(EDGE, Math.min(W - w - EDGE, tip.x + GAP + w > W - EDGE ? tip.x - GAP - w : tip.x + GAP))}px`;
    el.style.top = `${Math.max(EDGE, Math.min(H - h - EDGE, tip.y + GAP + h > H - EDGE ? tip.y - GAP - h : tip.y + GAP))}px`;
  }, [tip, host]);
  return <p ref={box} data-lattice-tip="" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 max-w-[min(320px,calc(100%-16px))] truncate rounded-lg border bg-(--card) px-2.5 py-2 font-medium text-[13px] shadow-(--sh-md)">{tip.text}</p>;
}

export function Frame({ snap, sub, building }: { snap: Snapshot; sub: Subset; building: boolean }) {
  const host = useRef<HTMLDivElement>(null), graph = useRef<Graph | null>(null), first = useRef(true), again = useRef(false), was = useRef("");   // was: the Focus of the picture before (an item and how far), to fit the view when it changes
  const full = useFull(), focus = useFocus(), colours = useOverrides(), text = useSearch(), dark = useDark(), [tip, setTip] = useState<Tip | null>(null), layout = useLayout(), [motion, setMotion] = useState({ on: false, can: false });   // can: the system does not ask for reduced motion; on: the picture floats
  // the engine lives as long as this frame; React runs an effect twice in development, so `destroy()` takes the canvas and every listener away
  useEffect(() => {
    const el = host.current!, g = createGraph(el, {
      select: (id) => { choose(id); setRoot(graph.current?.root() ?? null); },   // in the Tree layout a choice re-roots the tree: the note reads the root
      hover: (n, e) => {
        if (!n || !e) { setTip(null); return; }
        const r = el.getBoundingClientRect();
        setTip({ text: n.t === "entity" ? `${n.n} · entity (${n.kl})` : `${n.n} · ${isType(n.t) ? TYPE_LABEL[n.t] : n.t}`, x: e.clientX - r.left, y: e.clientY - r.top });
      },
      view: (t) => { kept.view = t; },
    }, { pos: kept.pos, view: kept.view, isStatic: new URLSearchParams(location.search).has("static"), colour: (t, id, dk) => nodeColour(t, id, dk) });
    graph.current = g;
    engine.relayout = () => g.relayout(); engine.recenter = () => g.recenter(); engine.select = (id) => g.select(id); engine.show = (id) => g.show(id);
    (el as HTMLElement & { __graph?: Graph }).__graph = g;   // the checks read the engine (a canvas mark has no DOM)
    if (pausedNow()) g.setMotion(false);
    setMotion({ on: g.isMotion(), can: g.canMotion() });
    first.current = !kept.view;
    again.current = kept.pos.size > 0;   // a visit that comes back: the places of the last one are kept
    return () => { g.destroy(); graph.current = null; engine.relayout = engine.recenter = engine.show = () => {}; engine.select = () => {}; engine.pending = null; setTip(null); };
  }, []);
  // a new picture: the same nodes keep their places; the first one is fitted to the frame (a visit that comes back keeps its view)
  useEffect(() => {
    const g = graph.current;
    if (!g) return;
    const now = focusNow(), key = now ? `${now.id}|${now.depth}` : "", left = !!was.current && !key;
    // a new picture: fitted the first time and whenever Focus starts, changes its reach or ends; Focus is laid out on its own and never saved, so leaving it puts every place back as it was
    g.setLayout(layoutNow());   // a visit that comes back finds the layout it left (arranged layouts are not simulated, so nothing is shuffled)
    g.setData(sub, { recenter: first.current || key !== was.current, still: again.current || left, focus: !!now });
    was.current = key;
    setRoot(g.root());
    first.current = again.current = false;
    const next = engine.pending;
    engine.pending = null;
    if (next) { g.select(next); g.show(next); }   // an item chosen through filters that had to change first (pick.ts)
    else if (chosenNow()) g.select(chosenNow());
  }, [sub]);
  // a new layout: the nodes glide into place and the view is fitted at the end. Focus is always Organic, so while it is on only the choice is noted: leaving Focus puts the layout in place.
  const shown = useRef(layout), now = useRef(sub);
  now.current = sub;
  useEffect(() => {
    const g = graph.current;
    if (!g || shown.current === layout) return;
    shown.current = layout;
    g.setLayout(layout);
    if (!focusNow()) g.setData(now.current, { recenter: true });
    setRoot(g.root());
  }, [layout]);
  useEffect(() => { const found = findDrawn(sub, text); graph.current?.setHighlight(found.length ? new Set(found.slice(0, LIT).map((n) => n.id)) : null); }, [sub, text]);   // the Search box lights its matches
  useEffect(() => { graph.current?.redraw(); }, [dark, colours]);   // a change of theme or of the user's own colours: colours are read again when the frame is drawn
  const said = `${sub.items.toLocaleString("en-US")} items${sub.entities ? `, ${sub.entities.toLocaleString("en-US")} entities` : ""}, ${sub.links.length.toLocaleString("en-US")} connections shown${focus ? ", focused view" : ""}`;
  useEffect(() => {
    graph.current?.setLabel(`Graph of your material, ${LAYOUTS[focus ? "organic" : layout].label} layout: ${said}. The panel on the right lists the chosen item and what it connects to. Keys: plus and minus zoom, arrow keys pan.`);
  }, [said, layout, focus]);
  // Full view changes the size of the frame: fit the picture again once the layout has settled
  useEffect(() => {
    if (first.current) return;
    let a = requestAnimationFrame(() => { a = requestAnimationFrame(() => graph.current?.recenter()); });
    return () => cancelAnimationFrame(a);
  }, [full]);
  useEffect(() => {   // Esc steps back: Full view, then Focus, then the choice (not while typing, not with a dialog or a menu open; a focused button does not stop it)
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "Escape" || e.defaultPrevented || dialogOpen() || menuOpen() || /^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable) return;
      if (fullNow()) setFull(false);
      else if (focusNow()) setFocus(null);
      else if (chosenNow()) engine.select(null);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <section aria-label="Lattice graph" data-lattice-frame="" className="panel relative flex min-h-0 min-w-0 flex-col max-[1099px]:order-1 max-[1099px]:h-[62vh] max-[1099px]:min-h-96">
      <FocusBar snap={snap} sub={sub} />
      <Legend sub={sub} counts={snap.counts} />
      <div ref={host} data-lattice-view="" className="relative min-h-0 flex-1 overflow-hidden rounded-b-xl [&>canvas]:focus-visible:outline-2 [&>canvas]:focus-visible:-outline-offset-2">
        <div role="group" aria-label="Zoom" className="absolute top-2 right-2 z-10 grid gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Zoom in" title="Zoom in (+)" onClick={() => graph.current?.zoomIn()}><PlusIcon /></Button>
          <Button variant="outline" size="icon-sm" aria-label="Zoom out" title="Zoom out (-)" onClick={() => graph.current?.zoomOut()}><MinusIcon /></Button>
          <Button variant="outline" size="icon-sm" aria-pressed={full} aria-label={full ? "Leave full view" : "Full view"} title={full ? "Leave full view (Esc)" : "Full view (Esc leaves it)"} onClick={() => setFull(!full)}>{full ? <MinimizeIcon /> : <MaximizeIcon />}</Button>
          {motion.can && (
            <Button variant="outline" size="icon-sm" data-lattice-motion="" aria-label={motion.on ? "Pause motion" : "Play motion"} title={motion.on ? "Pause motion" : "Play motion"}
              onClick={() => { const g = graph.current!; g.setMotion(!g.isMotion()); setPaused(!g.isMotion()); setMotion({ on: g.isMotion(), can: g.canMotion() }); }}>{motion.on ? <PauseIcon /> : <PlayIcon />}</Button>
          )}
        </div>
        {!sub.nodes.length && <p role="status" data-lattice-none="" className="hint absolute inset-0 z-[5] grid place-items-center p-6 text-center">Nothing to show with these choices. Tick something in the controls, or press Select all.</p>}
        {tip && <TipBox tip={tip} host={host.current} />}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{full ? "Full view: only the graph is shown." : said}</p>
      {building && <span className="sr-only">Building the picture</span>}
    </section>
  );
}
