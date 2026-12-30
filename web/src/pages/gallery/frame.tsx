// The frame: the slide's title and its one line "how to use this slide", ‹ › and one dot for each slide, and the slides that slide sideways.
// The plain ← and → keys change slide too and wrap round: a Gallery-only key, because the shortcut settings know only ⌘ combinations.
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { dialogOpen, menuOpen } from "@/lib/hotkeys";
import { replaceAddress } from "@/lib/route";
import { cn } from "@/lib/utils";
import { LabelContext } from "./chart-parts";
import type { Source } from "./data";
import { minCard } from "./mode";
import { Notice } from "./notice";
import { type Card, slidesFor } from "./slides";
import { useView } from "./view";

const SPAN = { 12: "min-[1100px]:col-span-12", 7: "min-[1100px]:col-span-7", 6: "min-[1100px]:col-span-6", 5: "min-[1100px]:col-span-5" };

/** To a slide, without a new Back step. Past the last goes to the first, and before the first to the last. The address keeps its query, so the mode stays as it was written. */
export function goTo(source: Source, i: number) {
  const list = slidesFor(source), cut = location.hash.indexOf("?");
  replaceAddress("#/gallery/" + list[(i + list.length) % list.length].id + (cut < 0 ? "" : location.hash.slice(cut)));
}

function useArrows(source: Source, at: number) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || dialogOpen() || menuOpen()) return;
      const t = e.target as HTMLElement;
      if (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable) return;
      e.preventDefault();
      goTo(source, at + (e.key === "ArrowRight" ? 1 : -1));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [source, at]);
}

function CardBox({ card }: { card: Card }) {
  const { snap, words } = useView(), Chart = card.chart, Control = card.control, need = minCard(snap, card.min);
  return (
    <section data-card={card.key} className={cn("panel grid min-w-0 content-start gap-2 p-4 col-span-12", SPAN[card.span])}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h3 className="font-semibold text-[17px] leading-[1.35]">{card.title}</h3>
        {Control && <Control />}
        <p className="small basis-full">{card.caption}</p>
      </div>
      {need && snap.n < need ? <p className="hint">This chart needs about {need} {words.noun}s to say anything; you have {snap.n}.</p>
        : Chart ? <LabelContext.Provider value={`${card.title}. ${card.caption}`}><Chart /></LabelContext.Provider>
        : <p className="hint">This card is not rebuilt yet. Use the released app for it.</p>}
    </section>
  );
}

export function Frame({ at }: { at: number }) {
  const { source } = useView(), SLIDES = slidesFor(source);
  useArrows(source, at);
  // the first draw jumps to the slide in the address instead of sliding there from the first one
  const [still, setStill] = useState(true);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setStill(false))); return () => cancelAnimationFrame(id); }, []);
  const slide = SLIDES[at];
  return (
    <section aria-label="Gallery dashboard" className="panel flex min-h-0 min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-3">
        <h2 className="font-semibold text-[17px] leading-[1.35]">{slide.title}</h2>
        <p data-how="" className="small min-w-0 flex-1 basis-80">{slide.how}</p>
        <nav aria-label="Slides" className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous slide" title="Previous slide (←)" onClick={() => goTo(source, at - 1)}><ChevronLeftIcon /></Button>
          <span className="flex items-center">
            {SLIDES.map((s, i) => (
              <button key={s.id} type="button" data-dot={s.id} title={s.title} aria-label={s.title} aria-current={i === at ? "true" : undefined} onClick={() => goTo(source, i)}
                className="grid h-6 cursor-pointer place-items-center rounded-full px-1 focus-visible:outline-2 focus-visible:outline-offset-1">
                <span className={cn("block h-2 rounded-full transition-all duration-200", i === at ? "w-6 bg-(--ink)" : "w-2 bg-(--line-strong)")} />
              </button>
            ))}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label="Next slide" title="Next slide (→)" onClick={() => goTo(source, at + 1)}><ChevronRightIcon /></Button>
        </nav>
      </header>
      <Notice slide={slide.id} />
      {/* overflow: clip, not hidden: hidden can be scrolled sideways and leaves the track misaligned */}
      <div className="min-h-0 flex-1 overflow-clip">
        <div data-track="" className={cn("flex min-[1100px]:h-full", !still && "transition-transform duration-300 ease-(--ease) motion-reduce:transition-none")} style={{ transform: `translateX(${-100 * at}%)` }}>
          {SLIDES.map((s, i) => (
            <div key={s.id} role="group" aria-label={s.title} data-slide={s.id} data-on={i === at} inert={i !== at}
              className="grid w-full shrink-0 grid-cols-12 content-start gap-3 p-4 [scrollbar-gutter:stable] min-[1100px]:overflow-y-auto max-[1099px]:data-[on=false]:h-0 max-[1099px]:data-[on=false]:overflow-hidden max-[1099px]:data-[on=false]:p-0">
              {s.cards.map((c) => <CardBox key={c.key} card={c} />)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
