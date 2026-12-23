// Structure 1: map of your prompts (today's chart, ../frontend/js/gallery/charts/map.js). One dot for each of the newest 3,000 prompts that has a place, so that prompts
// that say similar things sit close together; rings show where they crowd. Drag a box to select the prompts inside it, click a dot to select one. The box and the dots'
// colours (Topic | Agent, in the card title) survive a change of filter. The dots are React circles; a dot outside the filters is drawn at 7%.
import { contourDensity, geoPath, mean, rollup, scaleLinear } from "d3";
import { useMemo } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Svg, agentColour, groupColour, useBox, useTip, useWidth } from "../chart-parts";
import type { Row } from "../data";
import { textWidth, useFontReady } from "../measure";
import { type MapColour, setMapColour, setSel, useMapColour } from "../store";
import { day, plural } from "../text";
import { useView } from "../view";

const HEIGHT = 400, PAD = 14;
type Dot = Row & { x: number; y: number };

/** "Topic | Agent" (Documents: "Topic | Type"), in the card title. */
export function MapColours() {
  const colour = useMapColour(), { words } = useView();
  return (
    <SegmentedControl size="sm" role="group" aria-label="Colour the dots by">
      {([["cluster", "Topic"], ["agent", words.type]] as [MapColour, string][]).map(([id, name]) => (
        <SegmentedControlItem key={id} className="sm:text-xs" aria-pressed={colour === id} data-pressed={colour === id ? "" : undefined} onClick={() => setMapColour(id)}>{name}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function PromptMap() {
  const { snap } = useView();
  return snap.rows.some((r) => r.x != null) ? <Dots /> : <p className="hint py-6 text-center">The map needs stored embeddings or enough different words; there is nothing to place yet.</p>;
}

function Dots() {
  const { snap, filters, pass, ids, words, source } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), colour = useMapColour(), fonts = useFontReady(), h = HEIGHT;
  const pts = useMemo(() => snap.rows.filter((r): r is Dot => r.x != null && r.y != null), [snap]);
  const x = scaleLinear([0, 1], [PAD, w - PAD]), y = scaleLinear([0, 1], [h - PAD, PAD]);
  const rings = useMemo(() => contourDensity<Dot>().x((r) => x(r.x)).y((r) => y(r.y)).size([w, h]).bandwidth(13).thresholds(7)(pts), [pts, w, h]);   // eslint-disable-line react-hooks/exhaustive-deps
  const ring = geoPath();
  // group names at the middle of their dots (kept inside the card); a name that would sit on a bigger group's name is left out (hover a dot to see its words anyway)
  const names = useMemo(() => {
    if (!fonts || !w) return [];
    const mid = rollup(pts, (v) => [mean(v, (r) => r.x)!, mean(v, (r) => r.y)!], (r) => r.c), placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    return snap.clusters.filter((c) => mid.has(c.id)).flatMap((c) => {
      const [mx, my] = mid.get(c.id)!, bw = textWidth(c.label, 12, 600) + 4, px = Math.max(bw / 2 + 2, Math.min(w - bw / 2 - 2, x(mx))), py = y(my), b = { x0: px - bw / 2, x1: px + bw / 2, y0: py - 8, y1: py + 8 };
      if (placed.some((p) => !(b.x1 < p.x0 || b.x0 > p.x1 || b.y1 < p.y0 || b.y0 > p.y1))) return [];
      placed.push(b);
      return [{ id: c.id, label: c.label, x: px, y: py }];
    });
  }, [pts, snap.clusters, w, fonts]);   // eslint-disable-line react-hooks/exhaustive-deps
  const sel = filters.sel, mine = sel?.src === "map" ? sel : null;
  const box = useBox({
    width: w, height: h, hasBox: !!mine, hide: tip.hide, clear: () => setSel(null),
    done: (x0, y0, x1, y1) => {
      const inside = pts.filter((r) => pass(r, "s") && x(r.x) >= x0 && x(r.x) <= x1 && y(r.y) >= y0 && y(r.y) <= y1).map((r) => r.i);   // the box ignores the free selection, so it can be drawn again over it
      setSel(inside.length ? { label: `${plural(inside.length, words.noun)} from the map`, ids: inside, src: "map", box: [x0 / w, y0 / h, x1 / w, y1 / h] } : null);
    },
  });
  const shown = box.drag ?? (mine?.box ? [mine.box[0] * w, mine.box[1] * h, mine.box[2] * w, mine.box[3] * h] : null);
  const one = sel?.src === "dot" ? sel.ids[0] : -1;
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} {...box.props} onPointerLeave={tip.hide}>
          <g pointerEvents="none">{rings.map((d, i) => <path key={i} d={ring(d)!} fill="none" strokeWidth={1} style={{ stroke: "var(--line-strong)", opacity: 0.8 }} />)}</g>
          <g>
            {pts.map((r) => (
              <circle key={r.i} data-mark="" data-row={r.i} cx={x(r.x)} cy={y(r.y)} r={one === r.i ? 6 : 2.6} className="cursor-pointer"
                style={{ fill: colour === "agent" ? agentColour(r.a) : groupColour(r.c), opacity: ids.has(r.i) ? 0.85 : 0.07 }}
                onPointerMove={(e) => { if (e.pointerType === "mouse" && !box.dragging()) tip.show(e, [...(source === "documents" ? [r.title] : []), r.s.slice(0, 120), `${r.a} · ${day(new Date(r.t))}`]); }}
                onClick={() => setSel({ label: `1 ${words.noun} from the map`, ids: [r.i], src: "dot" })} />
            ))}
          </g>
          <g pointerEvents="none">
            {names.map((c) => <text key={c.id} x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central" strokeWidth={4} style={{ fontWeight: 600, paintOrder: "stroke", stroke: "var(--card)" }}>{c.label}</text>)}
          </g>
          {shown && <rect data-chosen="" x={shown[0]} y={shown[1]} width={Math.max(1, shown[2] - shown[0])} height={Math.max(1, shown[3] - shown[1])} pointerEvents="none" style={{ fill: "var(--ink)", fillOpacity: 0.1, stroke: "var(--ink)" }} />}
        </Svg>
      )}
    </div>
  );
}
