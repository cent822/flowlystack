// Lifecycle 2 (and Shape 2 in Documents mode: what is in it, file types split by collection, area in words): where prompts live (today's chart, ../frontend/js/gallery/charts/treemap.js). Each large tile is an agent, split into the project folders (or models,
// where there is no project) its prompts came from; area is the number of prompts. Click an agent tile to filter by that agent; click again to clear. The chart is a
// control: it shows the whole Library and ignores the other filters (the chosen agent only dims the others). S7-R15: names are cut with "…" where 12px text fits and left
// out where it does not (the tooltip has them); S7-R19: "1 prompt".
import { format, hierarchy, treemap } from "d3";
import { useMemo } from "react";
import { Svg, agentColour, useTip, useWidth } from "../chart-parts";
import type { TreemapNode } from "../data";
import { fit, useFontReady } from "../measure";
import { toggleAgent } from "../store";
import { plural } from "../text";
import { useView } from "../view";

const HEIGHT = 320, STRIP = 18, NAME_MIN = 28;   // a name is written where at least this much room is left for it

/** The name cut to the room, or nothing where not even a few letters and "…" fit. */
const name = (text: string, room: number, size = 12, weight = 500) => (room < NAME_MIN ? "" : fit(text, room, size, weight));

export function Where() {
  const { snap, words } = useView();
  return snap.treemap.children?.length ? <Tiles /> : <p className="hint py-6 text-center">{`No ${words.noun}s yet.`}</p>;
}

function Tiles() {
  const { snap, filters, words, source } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady();
  const root = useMemo(() => {
    if (!w) return null;
    const r = hierarchy<TreemapNode>(snap.treemap).sum((d) => d.value ?? 0).sort((a, b) => b.value! - a.value!);
    return treemap<TreemapNode>().size([w, HEIGHT]).paddingInner(2).paddingOuter(2).paddingTop((d) => (d.depth === 1 ? STRIP : 2)).round(true)(r);
  }, [snap.treemap, w]);
  const agents = filters.agents;
  /** Prompts: how many; documents: the words they hold ("1.2k"; area is words, a document in two collections counted once). */
  const amount = (n: number) => (source === "documents" ? `${format("~s")(n)} words` : plural(n, words.noun)), count = (n: number) => (source === "documents" ? format("~s")(n) : String(n));
  return (
    <div ref={ref}>
      {w > 0 && root && (
        <Svg width={w} height={HEIGHT} onPointerLeave={tip.hide}>
          {root.children!.map((a) => {
            const agent = a.data.name, on = !agents.length || agents.includes(agent), tw = a.x1 - a.x0;
            return (
              <g key={agent} transform={`translate(${a.x0},${a.y0})`}>
                <rect data-mark="" data-agent-tile={agent} width={tw} height={a.y1 - a.y0} rx={5} strokeWidth={1} className="cursor-pointer"
                  style={{ fill: agentColour(agent), fillOpacity: on ? 0.16 : 0.05, stroke: agentColour(agent) }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [agent, `${amount(a.value!)} · click to filter`]); }} onClick={() => toggleAgent(agent)} />
                <text x={6} y={13} pointerEvents="none" style={{ fontWeight: 600 }}>{fonts ? name(`${agent} · ${count(a.value!)}`, tw - 12, 12, 600) : ""}</text>
              </g>
            );
          })}
          {root.leaves().map((d, i) => {
            const lw = d.x1 - d.x0, lh = d.y1 - d.y0, agent = d.parent!.data.name;
            return (
              <g key={i} transform={`translate(${d.x0},${d.y0})`}>
                <rect data-leaf={agent} width={lw} height={lh} rx={3} style={{ fill: agentColour(agent), fillOpacity: 0.42 }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [d.data.name, `${agent} · ${amount(d.value!)}`]); }} />
                {fonts && lh >= 20 && <text x={5} y={14} pointerEvents="none" style={{ fill: "var(--text)" }}>{name(d.data.name, lw - 10)}</text>}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
