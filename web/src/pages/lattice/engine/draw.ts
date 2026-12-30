// Lattice: the force graph, drawn on a canvas (ported whole from ../frontend/js/lattice/draw.js). No React in here: plain DOM and d3 (forces, zoom). One code path for every size:
// a canvas keeps thousands of nodes smooth. Colours are read from the CSS variables when a frame is drawn, so a change of theme only needs `redraw()`. Everything the canvas shows
// is also in the text next to it (the label, the live region, from step 3 the panel).
// Motion is drawing only: the layout, the saved places and the simulation never hold it. It is off for reduced motion and for `?static` (the checks use it).
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, select, zoom as d3zoom, zoomIdentity, type Simulation, type ZoomTransform } from "d3";
import { LINE, type LineKey, TYPE_SHAPE, isType } from "../colours";
import { type LayoutName, type Placed, place } from "./layouts";

/** `c`, `kl`: an entity's colour (light, dark) and its kind's word. */
export type GraphNode = { id: string; t: string; n: string; d: number; c?: [string, string]; kl?: string };
export type GraphLink = { s: string; t: string; k: string; w: number; key: LineKey; lab: string };
type N = GraphNode & { r: number; x: number; y: number; vx?: number; vy?: number; fx?: number | null; fy?: number | null; p1: number; p2: number; f1: number; f2: number; ox?: number; oy?: number };
type L = { source: string | N; target: string | N; k: string; w: number; key: LineKey; lab: string; off?: boolean };
export type Callbacks = { select(id: string | null): void; hover(n: GraphNode | null, e?: PointerEvent): void; view?(t: { x: number; y: number; k: number }): void };
/** `colour(type, id, dark)`: the colour of a node that has none of its own (step 5b: the page's one resolver, colours.ts, which knows the user's own colours); the engine never decides one. */
export type Options = { pos: Map<string, { x: number; y: number }>; view: { x: number; y: number; k: number } | null; isStatic: boolean; colour: (t: string, id: string, dark: boolean) => string };

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const radius = (n: GraphNode) => (n.t === "collection" ? 5.5 + Math.min(7, Math.sqrt(n.d) * 0.8) : n.t === "tag" ? 4 + Math.min(5, Math.sqrt(n.d) * 0.6) : n.t === "project" ? 5 + Math.min(7, Math.sqrt(n.d) * 0.7)
  : n.t === "reference" ? 3.5 + Math.min(6, Math.sqrt(n.d) * 0.8) : n.t === "linkshell" ? 4.5 + Math.min(6, Math.sqrt(n.d) * 0.8) : 3 + Math.min(6, Math.sqrt(n.d) * 0.9));
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };   // a node's float is fixed by its id, so a filter change does not make it jump
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function createGraph(host: HTMLElement, cb: Callbacks, opts: Options) {
  const canvas = document.createElement("canvas");
  canvas.className = "block";
  host.append(canvas);
  const ctx = canvas.getContext("2d")!;
  const root = document.documentElement, style = getComputedStyle(root);
  const css = (v: string) => style.getPropertyValue(v).trim();
  let W = 0, H = 0, dpr = 1, tf: ZoomTransform = zoomIdentity, gone = false, lastZoom = 0, idle = 0;
  let nodes: N[] = [], links: L[] = [], byId = new Map<string, N>(), adj = new Map<string, Set<string>>();
  const pos = opts.pos;                      // id -> {x, y}: kept for the visit (and for the next one, by the page's store) so a filter change does not re-shuffle the picture
  let want = false, sim: Simulation<N, undefined> | null = null, sel: string | null = null, hover: string | null = null, hl: Set<string> | null = null, drag: N | null = null, raf = 0;
  // Layout: "organic" is the live force simulation below; the others are arranged by layouts.ts (a plain function) and glide into place. The focus view is always organic.
  let layoutName: LayoutName = "organic", layoutChanged = false, curKind = "organic", tweenId = 0, viewId = 0, treeRoot: string | null = null, curRoot: string | null = null;
  // Motion: a cosmetic float. Every node drifts a few screen pixels on its own slow cycle and the whole picture breathes a little, only while drawing.
  let motion = !reduced() && !opts.isStatic, loop = 0, lastDraw = 0, bs = 1, br = 0;
  const FLOAT_PX = 2.5, FLOAT_PX_BIG = 1.2, BIG = 4000, FRAME_MS = 30, LAYER_LINKS = 1500;
  const live = () => motion && !reduced() && !document.hidden && host.offsetParent !== null && nodes.length > 0;
  const startLoop = () => { if (!loop && !gone && live()) loop = requestAnimationFrame(step); };
  function step(ts: number) { loop = 0; if (gone || !live()) return; if (ts - lastDraw >= FRAME_MS) draw(); startLoop(); }   // a draw the page asked for (hover, zoom, layout) counts: no double drawing
  document.addEventListener("visibilitychange", startLoop);
  function floatOn(t: number) {
    const a = (nodes.length > BIG ? FLOAT_PX_BIG : FLOAT_PX) / tf.k;
    for (const n of nodes) {
      if (n === drag) { n.ox = n.oy = 0; continue; }
      n.ox = a * Math.sin(t * n.f1 + n.p1); n.oy = a * Math.cos(t * n.f2 + n.p2);
      n.x += n.ox; n.y += n.oy;
    }
  }
  const floatOff = () => { for (const n of nodes) { n.x -= n.ox || 0; n.y -= n.oy || 0; } };

  const zoom = d3zoom<HTMLCanvasElement, unknown>().scaleExtent([0.1, 8])
    .filter((e: Event) => (e.type === "wheel" || e.type === "dblclick" ? e.type === "wheel" : !hit(e as PointerEvent)))   // a press on a node drags the node, anywhere else pans
    .on("zoom", (e) => { tf = e.transform; lastZoom = performance.now(); cb.view?.({ x: tf.x, y: tf.y, k: tf.k }); schedule(); clearTimeout(idle); idle = window.setTimeout(schedule, 200); });
  const sc = select(canvas);
  sc.call(zoom).on("dblclick.zoom", null);
  canvas.addEventListener("wheel", () => cancelAnimationFrame(viewId), { passive: true });
  canvas.addEventListener("pointerdown", () => cancelAnimationFrame(viewId));

  /** Move the view to `t`: a short glide (a jump for reduced motion), keeping the picture's size and the point under the middle moving in a straight line. */
  function moveTo(t: ZoomTransform, ms: number) {
    cancelAnimationFrame(viewId);
    if (!ms || reduced() || gone) { sc.call(zoom.transform, t); return; }
    const c0 = tf.invert([W / 2, H / 2]), k0 = tf.k, c1 = t.invert([W / 2, H / 2]), k1 = t.k, start = performance.now();
    const frame = (now: number) => {
      if (gone) return;
      const u = Math.min(1, (now - start) / ms), e = ease(u), k = k0 * Math.pow(k1 / k0, e);
      sc.call(zoom.transform, zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(c0[0] + (c1[0] - c0[0]) * e), -(c0[1] + (c1[1] - c0[1]) * e)));
      if (u < 1) viewId = requestAnimationFrame(frame);
    };
    viewId = requestAnimationFrame(frame);
  }
  const zoomBy = (f: number) => {
    const c = tf.invert([W / 2, H / 2]), k = Math.max(0.1, Math.min(8, tf.k * f));
    moveTo(zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-c[0], -c[1]), 180);
  };
  // the canvas is mouse-first, so it has a keyboard path too: + and - zoom, the arrow keys pan (the text next to it says what it shows)
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.addEventListener("keydown", (e) => {
    const pan = ({ ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] } as Record<string, number[]>)[e.key];
    if (e.key === "+" || e.key === "=") zoomBy(1.3);
    else if (e.key === "-" || e.key === "_") zoomBy(1 / 1.3);
    else if (pan) zoom.translateBy(sc, pan[0] / tf.k, pan[1] / tf.k);
    else return;
    e.preventDefault();
  });

  function fit() {
    if (gone) return;
    const r = host.getBoundingClientRect();
    W = Math.max(120, Math.floor(r.width));
    H = Math.max(120, Math.floor(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    schedule();
    startLoop();   // a hidden page that is shown again resizes the host, which wakes the loop
  }
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();
  if (opts.view) sc.call(zoom.transform, zoomIdentity.translate(opts.view.x, opts.view.y).scale(opts.view.k));   // the view of the last visit

  function world(e: PointerEvent | MouseEvent): [number, number] {   // the pointer in world coordinates, with the picture's breathing taken out so a click lands on the node it is drawn over
    const r = canvas.getBoundingClientRect();
    const [px, py] = tf.invert([e.clientX - r.left, e.clientY - r.top]);
    if (bs === 1 && br === 0) return [px, py];
    const [cx, cy] = tf.invert([W / 2, H / 2]), dx = (px - cx) / bs, dy = (py - cy) / bs, c = Math.cos(-br), s = Math.sin(-br);
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  }
  function hit(e: PointerEvent | MouseEvent): N | null {
    const [x, y] = world(e);
    let best: N | null = null, bd = Infinity;
    for (const n of nodes) {
      const dx = n.x + (n.ox || 0) - x, dy = n.y + (n.oy || 0) - y, d = dx * dx + dy * dy, r = n.r + 4 / tf.k;
      if (d < r * r && d < bd) { best = n; bd = d; }
    }
    return best;
  }

  function schedule() { if (!raf && !gone) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

  /** Move every node of `targets` (Map node -> {x, y}) from where it is to its place; `done` runs at the end. Jumps at once for reduced motion. */
  function glide(targets: Map<N, { x: number; y: number }>, done?: () => void) {
    cancelAnimationFrame(tweenId);
    const from = new Map([...targets.keys()].map((n) => [n, { x: n.x, y: n.y }])), start = performance.now(), dur = reduced() ? 0 : 550;
    const frame = (now: number) => {
      if (gone) return;
      const t = dur ? Math.min(1, (now - start) / dur) : 1, e = ease(t);
      for (const [n, p] of targets) { const f = from.get(n)!; n.x = f.x + (p.x - f.x) * e; n.y = f.y + (p.y - f.y) * e; }
      ver++; schedule();
      if (t < 1) tweenId = requestAnimationFrame(frame); else { tweenId = 0; done?.(); }
    };
    if (dur) tweenId = requestAnimationFrame(frame); else frame(performance.now());
  }
  /** In the Tree layout a line that is not a branch of the tree (parent to child) is drawn faintly, unless it touches the chosen node. */
  const markBranches = (par?: Map<string, string>) => { for (const l of links) { const s = (l.source as N).id, t = (l.target as N).id; l.off = !!par && par.get(t) !== s && par.get(s) !== t; } };
  const rawLinks = () => links.map((l) => ({ s: ((l.source as N).id ?? l.source) as string, t: ((l.target as N).id ?? l.target) as string, k: l.k }));
  const arranged = (): Placed => place(curKind, { nodes, links: rawLinks(), root: treeRoot });

  const idOf = (x: string | N) => (typeof x === "string" ? x : x.id);
  let focusOn = false;
  function setData(data: { nodes: GraphNode[]; links: GraphLink[] }, o: { recenter?: boolean; focus?: boolean; fresh?: boolean; still?: boolean } = {}) {
    // the same picture with other details (step 5b: a kind's colour moves while it is being picked): nothing is placed or shaken again, the nodes only take the new details
    if (nodes.length && !layoutChanged && !o.recenter && !o.fresh && !!o.focus === focusOn && data.nodes.length === nodes.length
      && data.nodes.every((d) => { const n = byId.get(d.id); return !!n && n.t === d.t && n.n === d.n && n.d === d.d; })) {
      const dl = data.links;
      if (dl.length === links.length && dl.every((l, i) => idOf(links[i].source) === l.s && idOf(links[i].target) === l.t && links[i].k === l.k && links[i].w === l.w)) {
        for (const d of data.nodes) { const n = byId.get(d.id)!; n.c = d.c; n.kl = d.kl; }
        schedule();
        return;
      }
    }
    // Organic places are kept as the picture changes, not only when it settles: a node that is unticked and ticked again comes back to its place, and a big picture is not laid out again
    if (curKind === "organic" && !focusOn) for (const n of nodes) if (!Number.isNaN(n.x)) pos.set(n.id, { x: n.x, y: n.y });
    focusOn = !!o.focus;
    cancelAnimationFrame(tweenId); tweenId = 0;
    const prev = new Map(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));   // where everything is now, so a layout change glides instead of jumping
    nodes = data.nodes.map((d) => {
      const p = o.focus ? null : pos.get(d.id);   // the focus view is laid out on its own and never saved, so leaving it brings the whole picture back as it was
      const h = hash(d.id);
      return { ...d, r: radius(d), x: p ? p.x : NaN, y: p ? p.y : NaN, p1: (h % 628) / 100, p2: ((h >>> 10) % 628) / 100, f1: 0.5 + ((h >>> 5) % 55) / 100, f2: 0.5 + ((h >>> 15) % 55) / 100 };   // phases and speeds: a 6 to 12 second cycle
    });
    ver++;
    byId = new Map(nodes.map((n) => [n.id, n]));
    links = data.links.filter((l) => byId.has(l.s) && byId.has(l.t)).map((l) => ({ source: l.s, target: l.t, k: l.k, w: l.w, key: l.key, lab: l.lab || "" }));
    adj = new Map(nodes.map((n) => [n.id, new Set<string>()]));
    for (const l of links) { adj.get(l.source as string)!.add(l.target as string); adj.get(l.target as string)!.add(l.source as string); }
    // a new node starts beside a neighbour that already has a place, else on a small ring around the centre
    let seeded = 0;
    nodes.forEach((n, i) => {
      if (!Number.isNaN(n.x)) { seeded++; return; }
      const nb = [...adj.get(n.id)!].map((id) => byId.get(id)!).find((m) => !Number.isNaN(m.x));
      if (nb) { n.x = nb.x + (Math.random() - 0.5) * 12; n.y = nb.y + (Math.random() - 0.5) * 12; }
      else { const a = i * 2.399963, rr = 12 * Math.sqrt(i + 1); n.x = Math.cos(a) * rr; n.y = Math.sin(a) * rr; }
    });
    if (sel && !byId.has(sel)) { sel = null; cb.select(null); }
    const kind = o.focus ? "organic" : layoutName, animate = layoutChanged && prev.size > 0;
    layoutChanged = false; curKind = kind;
    if (kind !== "organic") {   // an arranged layout: no simulation, deterministic places
      sim?.stop(); sim = null; want = false;
      for (const l of links) { l.source = byId.get(l.source as string)!; l.target = byId.get(l.target as string)!; }   // the simulation would have turned the ids into nodes; the drawing needs them
      const target = place(kind, { nodes, links: rawLinks(), root: treeRoot });
      curRoot = target.root || null;
      markBranches(target.parent);
      const move = new Map<N, { x: number; y: number }>();
      for (const n of nodes) {
        const t = target.get(n.id) || { x: 0, y: 0 }, pv = prev.get(n.id);
        if (pv && !Number.isNaN(pv.x)) { n.x = pv.x; n.y = pv.y; } else { n.x = t.x; n.y = t.y; }   // a node that was not there starts in its place
        move.set(n, t);
      }
      glide(move, () => { if (o.recenter || animate) recenter(); });
      return;
    }
    let back: Map<N, { x: number; y: number }> | null = null;   // back to organic with every place remembered: glide home instead of simulating again
    if (animate && seeded >= nodes.length * 0.9) { back = new Map(nodes.map((n) => [n, { x: n.x, y: n.y }])); for (const n of nodes) { const pv = prev.get(n.id); if (pv && !Number.isNaN(pv.x)) { n.x = pv.x; n.y = pv.y; } } }
    sim?.stop();
    const small = nodes.length <= 80;   // the focus view and other small pictures get room for their labels
    sim = forceSimulation<N>(nodes)
      .force("link", forceLink<N, L>(links).id((d) => d.id).distance((l) => (l.k === "similar" ? 24 + (1 - l.w) * 70 : 38) * (small ? 2.6 : 1)).strength((l) => (l.k === "similar" ? 0.22 : 0.5)))
      .force("charge", forceManyBody<N>().strength(small ? -140 : -26).distanceMax(small ? 600 : 240))
      .force("x", forceX<N>(0).strength(0.035)).force("y", forceY<N>(0).strength(0.035))   // keeps unconnected nodes from drifting away
      .force("collide", forceCollide<N>((d) => d.r + (small ? 7 : 1.2)))
      .alpha(o.fresh || seeded < nodes.length * 0.6 ? 1 : 0.25).alphaDecay(0.05)
      .on("tick", () => { ver++; schedule(); }).on("end", () => { if (!o.focus) for (const n of nodes) pos.set(n.id, { x: n.x, y: n.y }); if (want) { want = false; recenter(); } schedule(); });
    if (o.still && seeded === nodes.length) { sim.alpha(0).stop(); schedule(); return; }   // the picture of an earlier visit, every node with its place: it stays as it was
    if (!reduced() && seeded < nodes.length * 0.6) sim.tick(30);   // a fresh layout starts already roughly spread, not as a dot
    if (reduced()) { sim.stop(); sim.tick(220); if (!o.focus) for (const n of nodes) pos.set(n.id, { x: n.x, y: n.y }); }
    if (back) { sim.stop(); want = false; glide(back, () => { if (o.recenter || animate) recenter(); }); return; }
    want = !!o.recenter;   // fit the view once the picture has settled
    if (want && !reduced()) setTimeout(() => { if (want && !gone) recenter(); }, 900);   // and roughly once early, so nothing sits off screen meanwhile
    else if (want) { want = false; recenter(); }
    schedule();
  }

  function recenter() {
    if (!nodes.length || gone) return;
    const small = nodes.length <= 80;
    const sorted = (k: "x" | "y") => nodes.map((n) => n[k]).sort((a, b) => a - b);
    const xs = sorted("x"), ys = sorted("y"), lo = Math.floor(nodes.length * 0.01), hi = Math.ceil(nodes.length * 0.99) - 1;   // ignore a few far strays
    const x0 = xs[lo], x1 = xs[hi], y0 = ys[lo], y1 = ys[hi];
    const k = Math.max(0.1, Math.min(small ? 3.5 : 2.5, (small ? 0.7 : 0.9) * Math.min(W / Math.max(40, x1 - x0), H / Math.max(40, y1 - y0))));
    moveTo(zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2), 400);
  }

  function relayout() {
    if (curKind !== "organic") {   // an arranged layout: put every node (also the ones that were dragged) back
      const target = arranged();
      curRoot = target.root || null;
      markBranches(target.parent);
      glide(new Map(nodes.map((n) => [n, target.get(n.id) || { x: n.x, y: n.y }])), () => recenter());
      return;
    }
    pos.clear();
    nodes.forEach((n, i) => { n.vx = n.vy = 0; const a = i * 2.399963, rr = 12 * Math.sqrt(i + 1); n.x = Math.cos(a) * rr; n.y = Math.sin(a) * rr; });
    want = true;
    sim?.alpha(1).restart();
  }

  // ---- pointer
  let down: { x: number; y: number; n: N | null; moved: boolean } | null = null;
  canvas.addEventListener("pointerdown", (e) => {
    const n = hit(e);
    down = { x: e.clientX, y: e.clientY, n, moved: false };
    if (n) { canvas.setPointerCapture(e.pointerId); drag = n; const [x, y] = world(e); n.fx = x; n.fy = y; if (sim) sim.alphaTarget(0.25).restart(); else { n.x = x; n.y = y; ver++; schedule(); } }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (down && (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 4)) down.moved = true;
    if (drag) { const [x, y] = world(e); drag.fx = x; drag.fy = y; if (!sim) { drag.x = x; drag.y = y; ver++; schedule(); } return; }
    const n = hit(e);
    if (n?.id !== hover) { hover = n ? n.id : null; canvas.style.cursor = n ? "pointer" : ""; cb.hover(n, e); schedule(); }
    else if (n) cb.hover(n, e);
  });
  const up = (e: PointerEvent) => {
    if (drag) { drag.fx = drag.fy = null; sim?.alphaTarget(0); drag = null; }
    if (down && !down.moved) { const n = hit(e); select_(n ? n.id : null, true); }
    down = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (hover) { hover = null; cb.hover(null); schedule(); } });

  function select_(id: string | null, fromUser = false) {
    if (id === sel) { if (fromUser) { sel = null; cb.select(null); schedule(); } return; }
    sel = id && byId.has(id) ? id : null;
    if (sel) { treeRoot = sel; if (curKind === "tree") relayout(); }   // in the Tree layout the chosen item becomes the root
    cb.select(sel);
    schedule();
  }

  /** Centre the view on a node (used by search and by choosing a neighbour in the panel). */
  function show(id: string) {
    const n = byId.get(id);
    if (!n || curKind === "tree") return;   // the Tree layout recentres on its own root
    moveTo(zoomIdentity.translate(W / 2, H / 2).scale(Math.max(tf.k, 1.4)).translate(-n.x, -n.y), 350);
  }

  // ---- drawing
  function draw() {
    if (gone) return;
    lastDraw = performance.now();
    const t = lastDraw / 1000, on = motion && !reduced(), layered = on && links.length > LAYER_LINKS;
    if (layered) ensureLayer(sel || null);   // before the nodes are shifted: the cached lines sit on the real positions
    if (on) { bs = 1 + 0.004 * Math.sin(t * 0.45); br = 0.007 * Math.sin(t * 0.27); floatOn(t); } else { bs = 1; br = 0; }
    try { paint(t, on, layered); } finally { if (on) floatOff(); }   // nodes are drawn shifted, then put back: the layout never holds the float
  }

  /** Lines, all solid (Theme 02), by weight and opacity (colours.ts, `LINE`); the ones touching the chosen node light up. Drawn into `g`, whose transform is the world one. */
  function strokeLines(g: CanvasRenderingContext2D, focus: string | null, thin = false) {
    const muted = css("--soft"), ink = css("--ink"), entC = css("--ink"), lw = 1 / tf.k;
    const buckets = new Map<string, L[]>();
    for (const l of links) {
      const s = (l.source as N).id, t = (l.target as N).id, hot = !focus || s === focus || t === focus;
      const off = l.off && focus !== s && focus !== t;
      const key = off ? "off" : l.key + (hot ? "1" : "0");
      (buckets.get(key) || buckets.set(key, []).get(key)!).push(l);
    }
    for (const [key, ls] of buckets) {
      const off = key === "off", k = (off ? "explicit" : key.slice(0, -1)) as LineKey, hot = !off && key.endsWith("1"), st = LINE[k];
      const ent = k === "mentions" || k === "related";
      g.beginPath();
      for (const l of ls) { const a = l.source as N, b = l.target as N; g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); }
      g.globalAlpha = off ? 0.035 : hot ? (focus ? Math.min(0.9, st.a + 0.25) : st.a) : st.a * 0.22;
      g.strokeStyle = ent ? entC : focus && hot ? ink : muted;
      g.lineWidth = lw * (thin || off ? Math.min(st.w, 1) : st.w) *   // the Tree's faint cross lines (opacity 0.035) are always hairlines: the width cannot be seen and there are thousands of long ones
         (focus && hot ? 1.4 : 1);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // A big picture has thousands of lines, which cost the most to paint (tens of milliseconds on a software canvas), so while it moves they are painted into an off-screen layer that is
  // redrawn only when the view, the layout, the chosen node or the colours change. A frame of motion is then that layer plus the points. Small pictures draw their lines live.
  let layer: HTMLCanvasElement | null = null, lctx: CanvasRenderingContext2D | null = null, layerKey = "", ver = 0;
  /** While the layout is still moving or gliding, a big picture's lines are painted as hairlines (the full widths of colours.ts cost several times more to paint on a software canvas, and the layer is
   *  made again at every tick); the full widths come with the first frame after it has settled. */
  const moving = () => (!!sim && sim.alpha() > sim.alphaMin()) || tweenId !== 0;   // the layout is settling, or the nodes are gliding to a new layout (step 4: the Tree's long lines took about a second a frame at full width)
  const zooming = () => performance.now() - lastZoom < 180;   // the view is moving too: the layer is made again at every step
  function ensureLayer(focus: string | null) {
    const thin = moving() || zooming(), key = [tf.k, tf.x, tf.y, W, H, dpr, focus, links.length, ver, thin, css("--soft"), css("--ink")].join("|");
    if (key === layerKey) return;
    if (!layer) { layer = document.createElement("canvas"); lctx = layer.getContext("2d"); }
    if (layer.width !== canvas.width || layer.height !== canvas.height) { layer.width = canvas.width; layer.height = canvas.height; }
    lctx!.setTransform(1, 0, 0, 1, 0, 0);
    lctx!.clearRect(0, 0, layer.width, layer.height);
    lctx!.setTransform(dpr * tf.k, 0, 0, dpr * tf.k, dpr * tf.x, dpr * tf.y);
    strokeLines(lctx!, focus, thin);
    layerKey = key;
  }

  function shape(n: N, ring: number) {
    const s = isType(n.t) ? TYPE_SHAPE[n.t] : "circle", x = n.x, y = n.y, r = n.r;
    ctx.beginPath();
    if (s === "square") ctx.rect(x - r, y - r, r * 2, r * 2);
    else if (s === "diamond") { ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x + r * 1.2, y); ctx.lineTo(x, y + r * 1.2); ctx.lineTo(x - r * 1.2, y); ctx.closePath(); }
    else if (s === "pentagon") { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; if (k) ctx.lineTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2); else ctx.moveTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2); } ctx.closePath(); }
    else if (s === "hexagon") { for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; if (k) ctx.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); else ctx.moveTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); } ctx.closePath(); }
    else if (s === "cross") { const q = r * 1.25, w = q * 0.42; ctx.moveTo(x - w, y - q); ctx.lineTo(x + w, y - q); ctx.lineTo(x + w, y - w); ctx.lineTo(x + q, y - w); ctx.lineTo(x + q, y + w); ctx.lineTo(x + w, y + w); ctx.lineTo(x + w, y + q); ctx.lineTo(x - w, y + q); ctx.lineTo(x - w, y + w); ctx.lineTo(x - q, y + w); ctx.lineTo(x - q, y - w); ctx.lineTo(x - w, y - w); ctx.closePath(); }
    else if (s === "triangle") { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.15, y + r * 0.85); ctx.lineTo(x - r * 1.15, y + r * 0.85); ctx.closePath(); }
    else ctx.arc(x, y, r, 0, 6.2832);
    ctx.fill();
    if (ring) ctx.stroke();   // Theme 02: a dot has a 2px `card` ring
  }

  function paint(t: number, on: boolean, layered: boolean) {
    const bg = css("--card"), txt = css("--text"), muted = css("--soft"), accent = css("--mark"), font = css("--font-sans") || "sans-serif";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(dpr * tf.k, 0, 0, dpr * tf.k, dpr * tf.x, dpr * tf.y);
    if (on) { const [cx, cy] = tf.invert([W / 2, H / 2]); ctx.translate(cx, cy); ctx.rotate(br); ctx.scale(bs, bs); ctx.translate(-cx, -cy); }   // the whole picture breathes about the view centre
    const focus = sel || null, near = focus ? adj.get(focus) : null;
    const dimOn = !!focus || !!hl;
    const lit = (n: N) => !dimOn || n.id === focus || (!!near && near.has(n.id)) || (!!hl && hl.has(n.id) && !focus) || (!!focus && !!hl && hl.has(n.id));
    if (layered) {   // the cached lines, breathing with the picture (the same turn and scale about the view centre, in screen space)
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const mx = dpr * W / 2, my = dpr * H / 2;
      ctx.translate(mx, my); ctx.rotate(br); ctx.scale(bs, bs); ctx.translate(-mx, -my);
      ctx.drawImage(layer!, 0, 0);
      ctx.restore();
    } else strokeLines(ctx, focus, links.length > LAYER_LINKS && moving());
    // nodes: the colour of the type, cached for the frame
    const cols: Record<string, string> = {}, dk = document.documentElement.classList.contains("dark") ? 1 : 0;   // cached for the frame, a collection by its own id
    ctx.strokeStyle = bg; ctx.lineWidth = 2 / tf.k; ctx.lineJoin = "round";
    for (const n of nodes) {
      ctx.globalAlpha = lit(n) ? 1 : 0.16;
      ctx.fillStyle = (n.c ? n.c[dk] : (cols[n.t === "collection" ? "c:" + n.id : n.t] ||= opts.colour(n.t, n.id, !!dk))) || muted;   // an entity takes its kind's colour (step 5a), anything else the resolver's (step 5b)
      shape(n, n.r * tf.k >= 2.5 ? 1 : 0);   // a ring on a speck of a few pixels would only eat it (and costs a stroke for each of thousands of nodes)
    }
    ctx.globalAlpha = 1;
    for (const id of [focus, hover]) {   // rings on the chosen (accent) and the hovered node
      const n = id && byId.get(id);
      if (!n) continue;
      const pulse = on && id === focus ? Math.sin(t * 2.2) : 0;   // the chosen node's ring breathes slowly
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + (3 + 1.2 * pulse) / tf.k, 0, 6.2832);
      ctx.strokeStyle = id === focus ? accent : txt; ctx.lineWidth = (id === focus ? 2 + 0.5 * pulse : 1.6) / tf.k; ctx.stroke();
    }
    if (focus) {   // the name of a relationship, at the middle of its line (12px: nothing smaller, L8-R1)
      ctx.font = `500 ${12 / tf.k}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      for (const l of links) {
        const a = l.source as N, b = l.target as N;
        if (l.k !== "related" || !l.lab || (a.id !== focus && b.id !== focus)) continue;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        ctx.lineWidth = 3 / tf.k; ctx.strokeStyle = bg; ctx.strokeText(clip(l.lab, 28), mx, my); ctx.fillStyle = css("--ink"); ctx.fillText(clip(l.lab, 28), mx, my);
      }
      ctx.textAlign = "start";
    }
    // labels: the chosen node, its neighbours, search hits, the hovered node, the biggest nodes at rest, more of them as you zoom in
    const lab = new Map<string, number>();
    const addL = (n: N | undefined, pri: number) => { if (n && !lab.has(n.id)) lab.set(n.id, pri); };
    addL(hover ? byId.get(hover) : undefined, 0); addL(focus ? byId.get(focus) : undefined, 0);
    if (near) for (const n of [...near].map((id) => byId.get(id)!).sort((a, b) => b.d - a.d).slice(0, 12)) addL(n, 1);   // the busiest neighbours only: more would overlap
    if (hl) for (const id of hl) addL(byId.get(id), 2);
    if (nodes.length <= 45) for (const n of nodes) addL(n, 3);   // a small picture (the focus view) names everything
    if (!focus) {
      const top = [...nodes].sort((a, b) => b.d - a.d).slice(0, tf.k >= 1.6 ? 140 : 10);
      for (const n of top) {
        const sx = n.x * tf.k + tf.x, sy = n.y * tf.k + tf.y;
        if (sx > -40 && sx < W + 40 && sy > -20 && sy < H + 20) addL(n, 3);
      }
    }
    ctx.font = `500 ${12 / tf.k}px ${font}`;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    let shown = 0;
    for (const [id, pri] of [...lab].sort((a, b) => a[1] - b[1])) {
      if (++shown > 60) break;
      const n = byId.get(id)!, text = clip(n.n, 26);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3 / tf.k; ctx.strokeStyle = bg; ctx.strokeText(text, n.x + n.r + 3 / tf.k, n.y);
      ctx.fillStyle = pri === 3 ? muted : txt; ctx.fillText(text, n.x + n.r + 3 / tf.k, n.y);
    }
    ctx.globalAlpha = 1;
  }

  return {
    setData, recenter, relayout, zoomIn: () => zoomBy(1.4), zoomOut: () => zoomBy(1 / 1.4), setLabel: (t: string) => canvas.setAttribute("aria-label", t), select: (id: string | null) => select_(id, false), show,
    setHighlight(set: Set<string> | null) { hl = set && set.size ? set : null; schedule(); },
    /** The ids the Search box lights, or null (the checks read it: a canvas mark has no DOM). */
    lit: () => (hl ? [...hl] : null),
    chosen: () => sel,
    redraw: schedule,
    nodeAt: (id: string) => byId.get(id) || null,
    neighbours: (id: string) => [...(adj.get(id) || [])],
    /** The screen position (relative to the canvas) of a node, as drawn now: what a check clicks on. */
    screenOf: (id: string) => { const n = byId.get(id); return n ? { x: n.x * tf.k + tf.x, y: n.y * tf.k + tf.y } : null; },
    transform: () => ({ x: tf.x, y: tf.y, k: tf.k }),
    /** True while the layout is still settling (a check waits for it to end). */
    moving,
    stop() { sim?.stop(); },
    resume() { fit(); startLoop(); },
    destroy() {
      gone = true; sim?.stop(); ro.disconnect(); document.removeEventListener("visibilitychange", startLoop);
      clearTimeout(idle); cancelAnimationFrame(loop); cancelAnimationFrame(raf); cancelAnimationFrame(tweenId); cancelAnimationFrame(viewId); loop = raf = tweenId = viewId = 0; canvas.remove();
    },
    layout: () => layoutName,
    root: () => curRoot,
    setLayout(name: LayoutName) { if (name !== layoutName) { layoutName = name; layoutChanged = true; } },
    isMotion: () => motion,
    canMotion: () => !reduced(),
    setMotion(on: boolean) {
      motion = !!on && !reduced();
      if (!motion) { bs = 1; br = 0; for (const n of nodes) n.ox = n.oy = 0; }
      schedule(); startLoop();
    },
  };
}
export type Graph = ReturnType<typeof createGraph>;
