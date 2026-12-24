// The legend: one line at the inner top of the frame (the same words and order as the released app): a mark for each type that is drawn, the line kinds that are drawn.
import { LINE, ORDER, type LineKey, type Shape, TYPE_LABEL, TYPE_SHAPE, TYPE_VAR } from "./colours";
import { type Subset, lineKinds } from "./subset";

const hex = (n: number, r: number, off: number, grow: number) => Array.from({ length: n }, (_, k) => { const a = off + (k * 2 * Math.PI) / n; return `${7 + Math.cos(a) * r * grow},${7 + Math.sin(a) * r * grow}`; }).join(" ");
/** The mark of a type, 14px, in the shape the canvas draws. */
export function Mark({ shape, colour }: { shape: Shape; colour: string }) {
  const f = { fill: `var(${colour})` }, r = 4.6;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0">
      {shape === "square" ? <rect x={7 - r} y={7 - r} width={2 * r} height={2 * r} style={f} />
        : shape === "diamond" ? <polygon points={`7,${7 - r * 1.2} ${7 + r * 1.2},7 7,${7 + r * 1.2} ${7 - r * 1.2},7`} style={f} />
        : shape === "hexagon" ? <polygon points={hex(6, r, Math.PI / 6, 1.15)} style={f} />
        : shape === "pentagon" ? <polygon points={hex(5, r, -Math.PI / 2, 1.2)} style={f} />
        : shape === "triangle" ? <polygon points={`7,${7 - r * 1.25} ${7 + r * 1.15},${7 + r * 0.85} ${7 - r * 1.15},${7 + r * 0.85}`} style={f} />
        : shape === "cross" ? <polygon points="5.2,1.2 8.8,1.2 8.8,5.2 12.8,5.2 12.8,8.8 8.8,8.8 8.8,12.8 5.2,12.8 5.2,8.8 1.2,8.8 1.2,5.2 5.2,5.2" style={f} />
        : <circle cx="7" cy="7" r={r} style={f} />}
    </svg>
  );
}
export const TypeMark = ({ type }: { type: keyof typeof TYPE_SHAPE }) => <Mark shape={TYPE_SHAPE[type]} colour={TYPE_VAR[type]} />;

export function LineMark({ k }: { k: LineKey }) {
  const s = LINE[k];
  return <svg width="26" height="8" aria-hidden="true" className="shrink-0"><path d="M1 4h24" style={{ stroke: "var(--soft)", strokeOpacity: Math.min(1, s.a * 1.6), strokeWidth: s.w }} /></svg>;
}

export function Legend({ sub, counts }: { sub: Subset; counts: Record<string, number> }) {
  const shown = new Set(sub.nodes.map((n) => n.t));
  return (
    <div data-legend="" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 font-medium text-[13px] text-(--text)">
      {ORDER.filter((t) => counts[t] && shown.has(t)).map((t) => <span key={t} className="inline-flex items-center gap-1.5"><TypeMark type={t} />{TYPE_LABEL[t]}</span>)}
      {lineKinds(sub).map((l) => <span key={l.key} className="inline-flex items-center gap-1.5"><LineMark k={l.key} />{l.label}</span>)}
    </div>
  );
}
