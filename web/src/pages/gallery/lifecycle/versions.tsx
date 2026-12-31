// Lifecycle 3: version history (Studio) (today's chart, ../frontend/js/gallery/charts/versions.js). One row for each Studio prompt that has been saved more than once
// (five at most, the most versions first): a dot for each saved version, the newest filled, the message you gave it underneath. Hover a dot for its date.
// S7-R15: the title and the messages are measured and cut with "…" (12px, not 11px); a message that has no room is left out (the tooltip has it).
import { scalePoint } from "d3";
import { Svg, useTip, useWidth } from "../chart-parts";
import { fit, useFontReady } from "../measure";
import { day } from "../text";
import { usePromptView as useView } from "../view";

const ROW = 58, TOP = 20, END = 40, DOT = 6, MIN_MESSAGE = 28;

export function Versions() {
  return useView().snap.vtrees.length ? <Rows /> : <p className="hint py-6 text-center">No Studio prompt has more than one saved version yet.</p>;
}

function Rows() {
  const { snap } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady(), rows = snap.vtrees;
  const left = Math.min(240, w * 0.4);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={TOP + rows.length * ROW} onPointerLeave={tip.hide}>
          {rows.map((p, i) => {
            const y = 28 + i * ROW, vs = p.versions, last = vs.length - 1, x = scalePoint(vs.map((_, j) => j), [left, w - END]).padding(0), slot = (w - END - left) / Math.max(1, last);
            return (
              <g key={p.id} data-vrow={p.id}>
                <text x={0} y={y + 4} style={{ fontWeight: 600 }}>{fonts ? fit(p.title || p.id, left - 12, 12, 600) : ""}</text>
                <line x1={x(0)} x2={x(last)} y1={y} y2={y} strokeWidth={2.5} style={{ stroke: "var(--placeholder)" }} />
                {vs.map((v, j) => {
                  // the end dots keep their message inside the card; a message that would touch the next one is cut, or left out
                  const room = Math.min(slot - 6, j === last ? 2 * (END - 2) : Infinity), shown = fonts && room >= MIN_MESSAGE && v.msg ? fit(v.msg, room) : "";
                  return (
                    <g key={v.id + j}>
                      <circle data-mark="" data-point={p.id} data-newest={j === last ? "" : undefined} cx={x(j)} cy={y} r={DOT} strokeWidth={2} style={{ fill: j === last ? "var(--ink)" : "var(--card)", stroke: "var(--ink)" }}
                        onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [v.msg || "Version", day(new Date(v.ts * 1000))]); }} />
                      {shown && <text x={x(j)} y={y + 22} textAnchor="middle" pointerEvents="none">{shown}</text>}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
