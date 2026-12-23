// Lifecycle 1: from capture to Studio (today's chart, ../frontend/js/gallery/charts/sankey.js). The layout is lifecycle/flow.ts; this draws it. Click a Library group to
// select its prompts (the other two fade to 0.35; click again to clear). The Studio nodes and the columns are not clickable: Studio prompts are not rows of the Gallery.
// The chart is a control and a picture of the whole Library: it ignores the filters. S7-R15 labels are measured and keep their count; S7-R16 colours; S7-R17 a node has a tooltip.
import { linkHorizontal } from "d3";
import { useMemo } from "react";
import { Svg, useTip, useWidth } from "../chart-parts";
import { fit, textWidth, useFontReady } from "../measure";
import { setSel } from "../store";
import { plural } from "../text";
import { usePromptView as useView } from "../view";
import { type Branch, type FlowNode, NODE, layoutFlow, libraryGroup } from "./flow";

const HEIGHT = 320;
const COLOUR: Record<Branch, string> = { L: "var(--chart-1)", S: "var(--chart-5)", X: "var(--placeholder)" };
const curve = linkHorizontal();

export function Sankey() {
  const { life } = useView().snap;
  return life.library || life.studio ? <Flow /> : <p className="hint py-6 text-center">Nothing to follow yet.</p>;
}

/** The name cut to the room, with the number of prompts always after it. */
const label = (n: FlowNode, room: number) => {
  const count = ` · ${n.total}`, whole = n.name + count;
  return textWidth(whole, 12, 500) <= room ? whole : fit(n.name, Math.max(0, room - textWidth(count, 12, 500))) + count;
};

function Flow() {
  const { snap, filters } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady();
  const flow = useMemo(() => (w ? layoutFlow(snap.life, w, HEIGHT) : null), [snap.life, w]);
  const groups = useMemo(() => { const g: number[][] = [[], [], []]; for (const r of snap.rows) g[libraryGroup(r)].push(r.i); return g; }, [snap.rows]);
  const chosen = filters.sel?.src === "life" ? filters.sel.key : null;
  return (
    <div ref={ref}>
      {w > 0 && flow && (
        <Svg width={w} height={flow.height} onPointerLeave={tip.hide}>
          <g>
            {flow.links.map((l, i) => (
              <path key={i} data-flow={`${l.from.id}-${l.to.id}`} fill="none" strokeWidth={l.w} d={curve({ source: [l.from.x + NODE, l.y0], target: [l.to.x, l.y1] })!} style={{ stroke: COLOUR[l.branch], opacity: 0.55 }}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${l.from.name} → ${l.to.name}`, plural(l.v, "prompt")]); }} />
            ))}
          </g>
          {flow.nodes.map((n) => {
            const pick = n.group != null, k = n.id, faded = chosen != null && pick && chosen !== k;
            const room = n.col === 2 ? flow.room - NODE - 8 : Math.max(60, flow.columns[1] - flow.columns[0] - NODE - 8);
            return (
              <g key={k} data-node={k} transform={`translate(${n.x},${n.y})`} className={pick ? "cursor-pointer" : undefined}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${n.name}: ${plural(n.total, "prompt")}`]); }}
                onClick={pick ? () => setSel(chosen === k ? null : { label: n.name, ids: groups[n.group!], src: "life", key: k }) : undefined}>
                <rect data-mark={pick ? "" : undefined} width={NODE} height={n.h} rx={3} style={{ fill: COLOUR[n.col === 2 ? "X" : n.branch], opacity: faded ? 0.35 : 1 }} />
                {fonts && <text x={NODE + 8} y={Math.min(n.h / 2, 10) + 4} pointerEvents="none" style={{ paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3, fontWeight: 500 }}>{label(n, room)}</text>}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
