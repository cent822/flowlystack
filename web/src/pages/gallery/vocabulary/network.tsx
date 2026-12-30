// Vocabulary 2: words that go together (today's chart, ../frontend/js/gallery/charts/network.js). Nodes are words (size = prompts); a line joins two words
// that often share a prompt (thicker = more often). The force layout runs once for a snapshot and a width and is drawn still. Click a word to filter by it;
// its links light up. The 24 biggest words and the chosen one have a label.
import { useMemo } from "react";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import { networkLayout } from "../layout";
import { setWord } from "../store";
import { plural } from "../text";
import { useView } from "../view";

const HEIGHT = 340;

export function Network() {
  return useView().snap.network.nodes.length ? <Graph /> : <p className="hint py-6 text-center">Not enough words that appear together yet.</p>;
}

function Graph() {
  const { snap, filters, words: w_ } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip();
  const lay = useMemo(() => (w ? networkLayout(snap.network, w, HEIGHT) : null), [snap.network, w]), word = filters.word;
  return (
    <div ref={ref}>
      {lay && (
        <Svg width={w} height={HEIGHT} onPointerLeave={tip.hide}>
          <g>
            {lay.links.map((l) => {
              const near = !!word && (l.source.w === word || l.target.w === word);
              return (
                <line key={l.source.w + "|" + l.target.w} data-mark="" x1={l.source.x} y1={l.source.y} x2={l.target.x} y2={l.target.y} strokeLinecap="round" strokeWidth={(near ? 1.6 : 0.6) + l.j * 3}
                  style={{ stroke: groupColour(l.source.cluster), opacity: word ? (near ? 0.95 : 0.08) : 0.5 }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [`${l.source.w} + ${l.target.w}`, `together in ${plural(l.n, w_.noun)}`]); }} />
              );
            })}
          </g>
          <g>
            {lay.nodes.map((n) => (
              <g key={n.w} data-mark="" data-word={n.w} transform={`translate(${n.x},${n.y})`} className="cursor-pointer" onClick={() => setWord(word === n.w ? null : n.w)}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [n.w, `in ${plural(n.df, w_.noun)} · click to filter`]); }}>
                <circle r={n.r} strokeWidth={2} style={{ fill: groupColour(n.cluster), fillOpacity: word && word !== n.w ? 0.3 : 0.85, stroke: word === n.w ? "var(--text)" : "none" }} />
                {(lay.bigger.has(n.w) || word === n.w) && <text x={n.r + 4} y={4} opacity={word && word !== n.w ? 0.45 : 1}>{n.w}</text>}
              </g>
            ))}
          </g>
        </Svg>
      )}
    </div>
  );
}
