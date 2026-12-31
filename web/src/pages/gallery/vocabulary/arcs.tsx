// Vocabulary 3: phrases you repeat (today's chart, ../frontend/js/gallery/charts/arcs.js). The words stand on a line (those in most phrases first); an arc joins two
// words you keep writing next to each other, thicker = in more prompts. Click an arc to select the prompts with that phrase; click again to clear.
import { max, rollup, scalePoint } from "d3";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import { setSel } from "../store";
import { plural } from "../text";
import { useView } from "../view";

const HEIGHT = 230;
const hue = (w: string) => [...w].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 8;   // a phrase whose words are in no topic group still gets one of the eight colours, never grey

export function Arcs() {
  return useView().snap.bigrams.length ? <Phrases /> : <p className="hint py-6 text-center">No two-word phrase shows up often enough yet.</p>;
}

function Phrases() {
  const { snap, filters, words: w_ } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), h = HEIGHT;
  const bgs = snap.bigrams.slice(0, 22), deg = rollup(bgs.flatMap((b) => [b.a, b.b]), (v) => v.length, (d) => d);
  const words = [...deg.keys()].sort((a, b) => deg.get(b)! - deg.get(a)! || (a < b ? -1 : 1));
  const x = scalePoint(words, [20, w - 20]).padding(0.2), base = h - 70, every = Math.max(1, Math.ceil(16 / (x.step() || 16)));   // labels thin out when words are close
  const group = Object.fromEntries(snap.terms.map((t) => [t.w, t.cluster])), top = max(bgs, (b) => b.n)!, chosen = filters.sel?.src === "phrase" ? filters.sel.key : null;
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          <g>
            {bgs.map((b) => {
              const key = b.a + " " + b.b, x1 = x(b.a)!, x2 = x(b.b)!, r = Math.abs(x2 - x1) / 2;
              return (
                <path key={key} data-mark="" data-phrase={key} fill="none" strokeLinecap="round" strokeWidth={0.9 + (2.2 * b.n) / top} className="cursor-pointer"
                  d={`M${x1},${base}A${r},${Math.min(r, base - 8)} 0 0 ${x1 < x2 ? 1 : 0} ${x2},${base}`}
                  style={{ stroke: groupColour(group[b.a] ?? group[b.b] ?? hue(b.a)), opacity: chosen != null && chosen !== key ? 0.12 : 0.75 }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${b.a} ${b.b}`, `in ${plural(b.n, w_.noun)} · click to select them`]); }}
                  onClick={() => setSel(chosen === key ? null : { label: `“${key}”`, ids: b.ids, src: "phrase", key })} />
              );
            })}
          </g>
          <g>{words.map((d) => <circle key={d} cx={x(d)} cy={base} r={3.5} style={{ fill: "var(--soft)" }} />)}</g>
          <g>{words.filter((_, i) => i % every === 0).map((d) => <text key={d} transform={`translate(${x(d)},${base + 12}) rotate(40)`}>{d}</text>)}</g>
        </Svg>
      )}
    </div>
  );
}
