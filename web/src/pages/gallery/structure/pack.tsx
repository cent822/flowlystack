// Structure 2: topics and their words (today's chart, ../frontend/js/gallery/charts/pack.js). Each large bubble is a group of similar prompts; the small bubbles
// inside are its eight strongest words (size = how many of the group's prompts use the word). Click a group to focus it; click again to clear.
// S7-R8: a word is written only in a bubble big enough for 12px text; the rest keep their word in the tooltip.
import { hierarchy, pack } from "d3";
import { useMemo } from "react";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import { textWidth, useFontReady } from "../measure";
import { setCluster } from "../store";
import { plural } from "../text";
import { useView } from "../view";

type Datum = { name: string; id?: number; n?: number; value?: number; children?: Datum[] };

export function Pack() {
  return useView().snap.clusters.length ? <Bubbles /> : <p className="hint py-6 text-center">No topic groups yet.</p>;
}

function Bubbles() {
  const { snap, filters, words } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady();
  const h = Math.round(Math.min(400, Math.max(260, w * 1.15)));   // bubbles are limited by the width: a narrow card gets a shorter drawing
  const bubbles = useMemo(() => {
    if (!w) return [];   // not measured yet
    const root = hierarchy<Datum>({ name: "", children: snap.clusters.map((c) => ({ name: c.label, id: c.id, n: c.n, children: c.terms.map((t, i) => ({ name: t, value: Math.max(1, c.termn[i]) })) })) })
      .sum((d) => d.value ?? 0).sort((a, b) => b.value! - a.value!);
    return pack<Datum>().size([w, h]).padding(5)(root).descendants().filter((d) => d.depth > 0);
  }, [snap.clusters, w, h]);
  const group = (d: (typeof bubbles)[number]) => (d.depth === 1 ? d.data.id! : d.parent!.data.id!);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          {bubbles.map((d, i) => {
            const k = group(d), chosen = filters.cluster === k;
            return (
              <g key={i} transform={`translate(${d.x},${d.y})`}>
                <circle data-mark="" data-group={k} data-depth={d.depth} r={d.r} strokeWidth={d.depth === 1 && chosen ? 3 : 1} className="cursor-pointer"
                  style={{ fill: groupColour(k), fillOpacity: d.depth === 1 ? 0.12 : 0.6, stroke: d.depth === 1 ? groupColour(k) : "none", opacity: filters.cluster == null || chosen ? 1 : 0.3 }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, d.depth === 1 ? [d.data.name, `${plural(d.data.n!, words.noun)} · click to focus`] : [d.data.name, `in ${plural(d.value!, words.noun)} of this group`]); }}
                  onClick={() => setCluster(chosen ? null : k)} />
                {fonts && d.depth === 2 && Math.hypot(textWidth(d.data.name, 12, 500) / 2, 7) <= d.r - 1
                  && <text textAnchor="middle" dy=".32em" pointerEvents="none" style={{ fill: "var(--text)", fontWeight: 500 }}>{d.data.name}</text>}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
