// The legend: one line at the inner top of the frame (the same words and order as the released app): a mark for each type that is drawn, the line kinds that are drawn.
import { useDark } from "@/lib/theme";
import { LINE, ORDER, type LineKey, type Shape, TYPE_LABEL, TYPE_SHAPE, nodeColour, useOverrides } from "./colours";
import { type DrawNode, type Subset, lineKinds } from "./subset";

const hex = (n: number, r: number, off: number, grow: number) => Array.from({ length: n }, (_, k) => { const a = off + (k * 2 * Math.PI) / n; return `${7 + Math.cos(a) * r * grow},${7 + Math.sin(a) * r * grow}`; }).join(" ");
/** The mark of a type, 14px, in the shape the canvas draws. `colour` is a `#rrggbb` colour (or a CSS variable name). */
export function Mark({ shape, colour }: { shape: Shape; colour: string }) {
  const f = { fill: colour.startsWith("#") ? colour : `var(${colour})` }, r = 4.6;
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
/** The mark of a type (a collection by its id: it may have a colour of its own), in the user's colour for the current theme (step 5b: the one resolver, colours.ts). */
export function TypeMark({ type, id }: { type: keyof typeof TYPE_SHAPE; id?: string }) {
  const dark = useDark(), o = useOverrides();
  return <Mark shape={TYPE_SHAPE[type]} colour={nodeColour(type, id, dark, o)} />;
}
/** An entity's triangle in its kind's colour for the current theme. */
export function KindMark({ c }: { c?: [string, string] }) {
  const dark = useDark();
  return c ? <Mark shape="triangle" colour={c[dark ? 1 : 0]} /> : <TypeMark type="entity" />;
}
/** The mark of a drawn node: an entity takes its kind's colour, anything else its type's (a collection its own). */
export const NodeMark = ({ n }: { n: Pick<DrawNode, "t" | "c"> & { id?: string } }) => n.t === "entity" ? <KindMark c={n.c} /> : (n.t in TYPE_SHAPE ? <TypeMark type={n.t as keyof typeof TYPE_SHAPE} id={n.id} /> : null);

/** `ink`: a line made by an agent (neutral `ink`, Q4). */
export function LineMark({ k, ink }: { k: LineKey; ink?: boolean }) {
  const s = LINE[k];
  return <svg width="26" height="8" aria-hidden="true" className="shrink-0"><path d="M1 4h24" style={{ stroke: ink ? "var(--ink)" : "var(--soft)", strokeOpacity: Math.min(1, s.a * (ink ? 1 : 1.6)), strokeWidth: s.w }} /></svg>;
}

export function Legend({ sub, counts }: { sub: Subset; counts: Record<string, number> }) {
  const shown = new Set(sub.nodes.map((n) => n.t));
  return (
    <div data-legend="" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 font-medium text-[13px] text-(--text)">
      {ORDER.filter((t) => counts[t] && shown.has(t)).map((t) => <span key={t} className="inline-flex items-center gap-1.5"><TypeMark type={t} />{TYPE_LABEL[t]}</span>)}
      {sub.entities > 0 && <span className="inline-flex items-center gap-1.5" data-legend-entity=""><TypeMark type="entity" />Entity</span>}
      {sub.entities > 0 && <span className="inline-flex items-center gap-1.5" data-legend-entity-line=""><LineMark k="related" ink />made by an agent: mentioned in, related to (each has a quote)</span>}
      {lineKinds(sub).map((l) => <span key={l.key} className="inline-flex items-center gap-1.5"><LineMark k={l.key} />{l.label}</span>)}
    </div>
  );
}
