// Vocabulary 1: your words (today's chart, ../frontend/js/gallery/charts/cloud.js). Bigger words are in more prompts. The layout is made once for a snapshot and
// a width, after Figtree has loaded, and does not move when a filter changes: only the opacity does (how many of a word's prompts are still shown).
// Click a word to filter by it, click again to clear.
import { useMemo } from "react";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import { cloudLayout } from "../layout";
import { useFontReady } from "../measure";
import { setWord } from "../store";
import { plural } from "../text";
import { useView } from "../view";

const HEIGHT = 340;

export function Cloud() {
  return useView().snap.terms.length ? <Words /> : <p className="hint py-6 text-center">Not enough different words yet.</p>;
}

function Words() {
  const { snap, filters, ids, words: w_ } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady();
  const words = useMemo(() => (fonts && w ? cloudLayout(snap.terms, w, HEIGHT) : []), [snap.terms, w, fonts]);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={HEIGHT} onPointerLeave={tip.hide}>
          {words.map(({ t, fs, x, y }) => {
            const chosen = filters.word === t.w;
            const opacity = filters.word ? (chosen ? 1 : 0.22) : 0.18 + 0.82 * Math.min(1, t.ids.filter((i) => ids.has(i)).length / Math.max(1, t.df));
            return (
              <text key={t.w} data-mark="" data-word={t.w} x={x} y={y} textAnchor="middle" dominantBaseline="central" className="cursor-pointer"
                style={{ fontSize: fs, fontWeight: 600, fill: groupColour(t.cluster), opacity, textDecoration: chosen ? "underline" : "none" }}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [t.w, `in ${plural(t.df, w_.noun)} · click to filter`]); }}
                onClick={() => setWord(chosen ? null : t.w)}>{t.w}</text>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
