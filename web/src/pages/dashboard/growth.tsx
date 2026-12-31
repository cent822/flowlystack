// "How it grew": the context size over the replies, each compaction marked. D3 draws into the element React gives it (ported from
// drawChart in ../frontend/js/charts/contextcard.js), at the element's real width, so text stays 12px. One Tab stop: the arrow keys move
// from reply to reply; the mouse and a tap show the same tooltip.
import { area, bisector, line, max, scaleLinear, select } from "d3";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { compact, count } from "@/lib/format";
import { hideTip, showTip, tipOf } from "@/shared/chart-tip";
import { when } from "./when";

export type Point = [reply: number, ts: number, tokens: number];
export type Compaction = { ts: number; pre: number; trigger: string | null; after: number };   // `after`: the replies before it

const H = 190, L = 46, R = 10, T = 20, B = 22;

export function tipLines([reply, ts, tokens]: Point, compactions: Compaction[]) {
  const cut = compactions.filter((c) => c.after === reply - 1);   // this is the first reply after it
  return [`Reply ${count(reply)}`, when(ts), `${count(tokens)} tokens in context`,
    ...cut.map((c) => ["Compacted before this reply", c.trigger, `${count(c.pre)} tokens before`].filter(Boolean).join(" · "))];
}

/** What the tooltip is about, so a new picture can show it again. */
type Held = { kind: "key" } | { kind: "mouse"; x: number; y: number } | { kind: "cut"; ts: number; x: number; y: number };

export function Growth({ series, compactions }: { series: Point[]; compactions: Compaction[] }) {
  const box = useRef<HTMLDivElement>(null), art = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0), [said, setSaid] = useState("");
  const me = useRef({}).current, gid = useId().replace(/\W/g, "");
  const held = useRef<Held | null>(null), chosen = useRef<number | null>(null);   // the reply of the keyboard point; null: the last one
  const move = useRef<(how: Held) => void>(() => {});

  useLayoutEffect(() => {
    const el = box.current!;
    setWidth(el.clientWidth);
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => { watch.disconnect(); hideTip(me); };
  }, [me]);

  useLayoutEffect(() => {
    const root = select(art.current!);
    root.selectAll("*").remove();
    if (!width || !series.length) return;
    const first = series[0][0], last = series[series.length - 1][0];
    const x = scaleLinear([first, Math.max(last, first + 1)], [L, width - R]);
    const y = scaleLinear([0, max([...series.map((p) => p[2]), ...compactions.map((c) => c.pre), 1])! * 1.12], [H - B, T]).nice(4);
    const svg = root.append("svg").attr("width", width).attr("height", H).attr("viewBox", `0 0 ${width} ${H}`).attr("aria-hidden", "true").style("display", "block");
    const label = (at: number, atY: number, text: string) => svg.append("text").attr("x", at).attr("y", atY).style("fill", "var(--soft)").text(text);
    for (const v of y.ticks(4)) {
      svg.append("line").attr("data-grid", "").attr("x1", L).attr("x2", width - R).attr("y1", y(v)).attr("y2", y(v)).style("stroke", "var(--line)");
      label(L - 8, y(v) + 4, v ? compact(v) : "0").attr("text-anchor", "end");
    }
    // strong under the line, almost gone at the foot
    const grad = svg.append("defs").append("linearGradient").attr("id", gid).attr("x1", 0).attr("x2", 0).attr("y1", 0).attr("y2", 1);
    for (const [offset, opacity] of [[0, 0.4], [1, 0.03]]) grad.append("stop").attr("offset", offset).style("stop-color", "var(--mark)").attr("stop-opacity", opacity);
    svg.append("path").attr("data-area", "").attr("d", area<Point>().x((p) => x(p[0])).y0(y(0)).y1((p) => y(p[2]))(series)).style("fill", `url(#${gid})`);
    svg.append("path").attr("data-line", "").attr("d", line<Point>().x((p) => x(p[0])).y((p) => y(p[2]))(series)).attr("fill", "none")
      .style("stroke", "var(--mark)").attr("stroke-width", 2).attr("stroke-linejoin", "round");
    const end = series[series.length - 1];
    svg.append("circle").attr("data-end", "").attr("cx", x(end[0])).attr("cy", y(end[2])).attr("r", 4).style("fill", "var(--mark)");
    label(L, H - 5, `reply ${first}`);
    if (last > first) label(width - R, H - 5, `reply ${count(last)}`).attr("text-anchor", "end");

    const dot = svg.append("circle").attr("data-dot", "").attr("r", 4.5).style("fill", "var(--card)").style("stroke", "var(--mark)").attr("stroke-width", 2).style("display", "none").style("pointer-events", "none");
    const mark = (p: Point | null) => dot.style("display", p ? "inline" : "none").attr("cx", p ? x(p[0]) : 0).attr("cy", p ? y(p[2]) : 0);
    const near = bisector((p: Point) => p[0]).center;
    const cutX = (c: Compaction) => Math.max(L, Math.min(width - R, x(c.after + 0.5)));   // between the last reply before it and the first one after

    move.current = (how) => {
      held.current = how;
      if (how.kind === "key") {
        const p = series[chosen.current === null ? series.length - 1 : near(series, chosen.current)];
        mark(p);
        setSaid(tipLines(p, compactions).join(", "));
        showTip({ owner: me, lines: tipLines(p, compactions), at: () => { const r = svg.node()!.getBoundingClientRect(); return { x: r.left + x(p[0]), y: r.top + y(p[2]) }; } });
      } else if (how.kind === "mouse") {
        const p = series[near(series, x.invert(how.x - svg.node()!.getBoundingClientRect().left))];
        mark(p);
        showTip({ owner: me, lines: tipLines(p, compactions), at: { x: how.x, y: how.y } });
      } else {
        const c = compactions.find((c) => c.ts === how.ts);
        if (!c) return;
        mark(null);
        showTip({ owner: me, lines: ["Compacted", [when(c.ts), c.trigger].filter(Boolean).join(" · "), `${count(c.pre)} tokens before`], at: { x: how.x, y: how.y } });
      }
    };
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse") { held.current = null; mark(null); hideTip(me); } };
    const point = (e: MouseEvent) => move.current({ kind: "mouse", x: e.clientX, y: e.clientY });
    svg.append("rect").attr("data-plot", "").attr("x", L).attr("y", T).attr("width", Math.max(0, width - R - L)).attr("height", H - B - T).attr("fill", "transparent")
      .on("pointermove", (e: PointerEvent) => { if (e.pointerType === "mouse") point(e); }).on("click", point).on("pointerleave", leave);

    let free = L;   // a label that would run into the one before it is left to the tooltip
    for (const c of compactions) {
      const at = cutX(c), g = svg.append("g").attr("data-cut", "");
      const cut = (e: MouseEvent) => move.current({ kind: "cut", ts: c.ts, x: e.clientX, y: e.clientY });
      g.on("pointermove", (e: PointerEvent) => { if (e.pointerType === "mouse") cut(e); }).on("click", cut).on("pointerleave", leave);
      g.append("line").attr("x1", at).attr("x2", at).attr("y1", T - 6).attr("y2", H - B).style("stroke", "var(--warn)").attr("stroke-width", 1.5);
      g.append("line").attr("x1", at).attr("x2", at).attr("y1", T - 6).attr("y2", H - B).style("stroke", "transparent").attr("stroke-width", 9);   // easier to hit
      const text = g.append("text").attr("y", T - 8).style("fill", "var(--text)").text(`compacted at ${compact(c.pre)}`);
      const w = text.node()!.getComputedTextLength(), textAt = Math.min(at + 6, width - R - w);
      if (textAt >= free) { text.attr("x", textAt); free = textAt + w + 10; } else text.remove();
    }

    // the same reply, or the same place under the mouse, in the new picture; only while the tooltip is still there
    if (tipOf(me) && held.current) move.current(held.current);
    else { held.current = null; }
  }, [series, compactions, width, me]);

  // the dot leaves with the tooltip, also when a scroll or a tap elsewhere took that away
  useEffect(() => {
    const gone = () => requestAnimationFrame(() => { if (!tipOf(me)) select(art.current).select("[data-dot]").style("display", "none"); });
    document.addEventListener("scroll", gone, true);
    document.addEventListener("pointerdown", gone, true);
    return () => { document.removeEventListener("scroll", gone, true); document.removeEventListener("pointerdown", gone, true); };
  }, [me]);

  const off = () => { held.current = null; select(art.current).select("[data-dot]").style("display", "none"); hideTip(me); };
  const keys = (e: React.KeyboardEvent) => {
    const i = chosen.current === null ? series.length - 1 : bisector((p: Point) => p[0]).center(series, chosen.current);
    const shown = !!tipOf(me);
    const n = { ArrowLeft: shown ? i - 1 : i, ArrowRight: shown ? i + 1 : i, Home: 0, End: series.length - 1 }[e.key];
    if (n === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    chosen.current = series[Math.max(0, Math.min(series.length - 1, n))][0];
    move.current({ kind: "key" });
  };
  const cuts = compactions.map((c) => `, compacted at ${compact(c.pre)}`).join("");
  const name = `Context size over ${count(series[series.length - 1][0])} model replies, from ${compact(series[0][2])} to ${compact(series[series.length - 1][2])} tokens${cuts}. Arrow keys read each reply.`;
  return (
    <div ref={box} data-growth="" role="group" aria-label={name} tabIndex={0} onKeyDown={keys} onBlur={off}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) move.current({ kind: "key" }); }}
      className="min-h-[190px] min-w-0 rounded-sm text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 [&_svg]:text-[12px] [&_svg]:overflow-visible">
      <div ref={art} className="w-full overflow-hidden" />
      <p className="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}
