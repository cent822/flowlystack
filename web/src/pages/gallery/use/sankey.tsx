// Use 1: from file type to cited (today's chart, ../frontend/js/gallery/charts/flow.js). The layout is use/flow.ts; this draws it. Built from the documents that pass the filters, so it
// follows them; but it is also a control, so it skips its own selection and keeps the whole picture with the choice marked (the other nodes fade to 0.35). Click a node to select
// its documents; again to clear. Flows have their file type's colour. Colours of the nodes (the user, 2026-12-23, option C): file types their own, collections `placeholder`,
// "Cited in a chat" `ink`, "Never cited" hollow (a `card` fill with a `placeholder` edge): no colour that already means something. S7-R20 labels are measured and keep their
// count; S7-R23 a node has a tooltip.
import { linkHorizontal } from "d3";
import { useMemo } from "react";
import type { DocRow } from "../data";
import { Svg, agentColour, useTip, useWidth } from "../chart-parts";
import { flowLabel, useFontReady } from "../measure";
import { setSel } from "../store";
import { plural } from "../text";
import { useDocView as useView } from "../view";
import { NODE, OUT, type UseNode, layoutUse, through } from "./flow";

const HEIGHT = 300;
const curve = linkHorizontal();

/** The look of a node: its fill, and the edge of the hollow one. */
function look(n: UseNode): { fill: string; stroke?: string } {
  if (n.col === 0) return { fill: agentColour(n.name) };
  if (n.col === 1) return { fill: "var(--placeholder)" };
  return n.name === OUT.cited ? { fill: "var(--ink)" } : { fill: "var(--card)", stroke: "var(--placeholder)" };
}

export function UseFlow() {
  const { snap, filters, pass } = useView(), mine = filters.sel?.src === "use" ? filters.sel : null;
  const rows = useMemo(() => snap.rows.filter((r) => pass(r, mine ? "s" : "")), [snap.rows, pass, mine]);
  return rows.length ? <Flow rows={rows} chosen={mine?.key ?? null} /> : <p className="hint py-6 text-center">No documents match the filters.</p>;
}

function Flow({ rows, chosen }: { rows: DocRow[]; chosen: number | string | null }) {
  const { snap } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady();
  const names = useMemo(() => new Map(snap.collections.map((c) => [c.id, c.name])), [snap.collections]);
  const flow = useMemo(() => (w ? layoutUse(rows, names, snap.use.history, w, HEIGHT) : null), [rows, names, snap.use.history, w]);
  return (
    <div ref={ref}>
      {w > 0 && flow && (
        <Svg width={w} height={flow.height} onPointerLeave={tip.hide}>
          <g>
            {flow.links.map((l, i) => (
              <path key={i} data-flow={`${l.from.id}>${l.to.id}`} fill="none" strokeWidth={l.w} d={curve({ source: [l.from.x + NODE, l.y0], target: [l.to.x, l.y1] })!} style={{ stroke: agentColour(l.type), opacity: 0.55 }}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${l.from.name} → ${l.to.name}`, `${plural(l.v, "document")} · ${l.type}`]); }} />
            ))}
          </g>
          {flow.nodes.map((n) => {
            const faded = chosen != null && chosen !== n.id, last = n.col === flow.columns.length - 1, room = last ? flow.room - NODE - 8 : Math.max(60, flow.columns[1] - flow.columns[0] - NODE - 8), { fill, stroke } = look(n);
            return (
              <g key={n.id} data-node={n.id} transform={`translate(${n.x},${n.y})`} className="cursor-pointer"
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${n.name}: ${plural(n.total, "document")}`]); }}
                onClick={() => { const ids = through(n.id, rows, names).map((r) => r.i); setSel(chosen === n.id || !ids.length ? null : { label: `${plural(ids.length, "document")}: ${n.name}`, ids, src: "use", key: n.id }); }}>
                <rect data-mark="" width={NODE} height={n.h} rx={3} strokeWidth={stroke ? 1.5 : 0} style={{ fill, stroke, opacity: faded ? 0.35 : 1 }} />
                {fonts && <text x={NODE + 8} y={Math.min(n.h / 2, 10) + 4} pointerEvents="none" style={{ paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3, fontWeight: 500 }}>{flowLabel(n.name, n.total, room)}</text>}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
