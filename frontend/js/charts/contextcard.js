// The Dashboard's Context windows card: recent sessions on the left; the chosen one on the right with how its context grew
// (compactions marked) and, from Claude Code's latest /context report, what fills it. Built once and then updated in place,
// so the 5-second live refresh keeps the selection, the focus and the hover.
import { esc, fmt, css, shortModel, tooltip } from "../util.js";

const ROWS = 6, CELLS = 30, H = 190, L = 46, R = 10, T = 20, B = 22;
const when = (ts) => {
  const d = new Date(ts * 1000), today = d.toDateString() === new Date().toDateString();
  return (today ? "today " : d3.timeFormat("%b %-d, ")(d)) + d3.timeFormat("%H:%M")(d);
};
const plural = (n, word, many = word + "s") => `${fmt.n(n)} ${n === 1 ? word : many}`;
const level = (p) => (p >= 0.9 ? "crit" : p >= 0.75 ? "warn" : "on");

export function resetContextCard(el) {
  el.__ctx?.ro.disconnect();
  delete el.__ctx;
  d3.select(el).selectAll("*").remove();
}

function build(el, load) {
  const root = d3.select(el);
  root.selectAll("*").remove();
  const grid = root.append("div").attr("class", "cw");
  const list = grid.append("div").attr("class", "cw-list").attr("role", "group").attr("aria-label", "Recent sessions");
  const det = grid.append("div").attr("class", "cw-det");
  const head = det.append("div").attr("class", "cw-top");
  const title = head.append("div").attr("class", "cw-about");
  title.append("h3").attr("class", "cw-title");
  title.append("p").attr("class", "cw-meta");
  head.append("div").attr("class", "cw-figs");
  det.append("p").attr("class", "cw-note cw-stale").attr("hidden", true);
  const grew = det.append("div").attr("class", "cw-sub");
  grew.append("span").attr("class", "cw-h").text("How it grew");
  grew.append("span").attr("class", "cw-note cw-cuts");
  det.append("div").attr("class", "cw-chart");
  const fills = det.append("div").attr("class", "cw-fills");
  const sub = fills.append("div").attr("class", "cw-sub");
  sub.append("span").attr("class", "cw-h").text("What fills it");
  sub.append("span").attr("class", "cw-note cw-when");
  fills.append("div").attr("class", "cw-body");

  const st = { load, rows: [], picked: null, sel: null, detail: null, key: "", asked: 0, width: 0 };
  list.on("keydown", (e) => {   // ↑ / ↓ move through the sessions, Home / End jump to the ends
    const i = st.rows.findIndex((r) => r.id === st.sel), last = st.rows.length - 1;
    const n = { ArrowDown: Math.min(i + 1, last), ArrowUp: Math.max(i - 1, 0), Home: 0, End: last }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    pick(el, st.rows[n].id);
    list.selectAll(".ctx-row").filter((d) => d.id === st.sel).node()?.focus();
  });
  st.ro = new ResizeObserver(() => { const w = el.querySelector(".cw-chart").clientWidth; if (w && w !== st.width) drawChart(el); });
  st.ro.observe(el.querySelector(".cw-chart"));
  el.__ctx = st;
  return st;
}

function pick(el, id) {
  el.__ctx.picked = id;
  select(el);
}

// The chosen session if it is still listed, else the first row: the running session, otherwise the most recent.
function select(el) {
  const st = el.__ctx;
  if (!st.rows.some((r) => r.id === st.picked)) st.picked = null;
  st.sel = st.picked || st.rows[0]?.id || null;
  drawList(el);
  const s = st.rows.find((r) => r.id === st.sel);
  if (!s) return;
  const key = [s.id, s.last_ts, s.calls, s.ctx, s.live, s.compacted_since].join("|");
  if (st.detail?.id === s.id) drawDetail(el);   // theme change or new numbers: draw what we have, then refresh it if the session moved
  if (key === st.key) return;
  st.key = key;
  const asked = ++st.asked;
  st.load(s.id).catch(() => null).then((d) => {
    if (el.__ctx !== st || asked !== st.asked) return;   // another session or another agent was chosen meanwhile
    if (!d || d.na || !d.series) { st.key = ""; st.detail = { id: s.id, error: d?.reason || "this session could not be read" }; }
    else st.detail = { id: s.id, ...d };
    drawDetail(el);
  });
}

function drawList(el) {
  const st = el.__ctx;
  const held = el.querySelector(".cw-list :focus");   // reordering moves the row in the page, which drops its focus
  const rows = d3.select(el).select(".cw-list").selectAll(".ctx-row").data(st.rows, (d) => d.id).join((enter) => {
    const b = enter.append("button").attr("type", "button").attr("class", "ctx-row");
    const top = b.append("span").attr("class", "ctx-top");
    const name = top.append("span").attr("class", "ctx-name");
    name.append("i");
    name.append("span").attr("class", "t");
    const num = top.append("span").attr("class", "ctx-num");
    num.append("span").attr("class", "cw-est").text("estimated").attr("title", "No recorded window size: guessed from the model name.");
    num.append("span").attr("class", "n");
    num.append("b");
    b.append("span").attr("class", "cells").attr("aria-hidden", "true").selectAll("i").data(d3.range(CELLS)).join("i");
    return b;
  }).order();
  if (held?.isConnected && document.activeElement !== held) held.focus({ preventScroll: true });
  rows.classed("sel", (d) => d.id === st.sel).attr("aria-pressed", (d) => d.id === st.sel).attr("tabindex", (d) => (d.id === st.sel ? 0 : -1))
    .on("click", (_, d) => pick(el, d.id));
  rows.select(".ctx-name i").attr("class", (d) => (d.live ? "live-dot" : "idle-dot")).attr("title", (d) => (d.live ? "Running now" : "Not running"));
  rows.select(".t").text((d) => d.title);
  rows.select(".cw-est").attr("hidden", (d) => (d.ctx_window_source === "estimated" ? null : true));
  rows.select(".ctx-num .n").text((d) => `${fmt.compact(d.ctx)} / ${fmt.compact(d.ctx_window)} · `);
  rows.select(".ctx-num b").text((d) => fmt.pct(d.ctx_pct));
  rows.each(function (d) {   // a session using 0.4% of 1M should still show a sliver, so round up once there is any usage
    const filled = d.ctx > 0 ? Math.max(1, Math.round(d.ctx_pct * CELLS)) : 0;
    d3.select(this).selectAll(".cells i").attr("class", (i) => (i < filled ? level(d.ctx_pct) : null));
  });
}

function drawDetail(el) {
  const st = el.__ctx, d = st.detail, s = st.rows.find((r) => r.id === d?.id);
  if (!s || d.id !== st.sel) return;
  const root = d3.select(el), est = s.ctx_window_source === "estimated";
  root.select(".cw-title").text(s.title);
  root.select(".cw-meta").text([shortModel(s.model), s.live ? "running now" : fmt.ago(s.last_ts), plural(s.prompts, "prompt"),
    plural(s.replies, "model reply", "model replies")].join(" · "));
  root.select(".cw-figs").html(`<p><b>${fmt.compact(s.ctx)}</b><span>in context</span></p>` +
    `<p><b>${fmt.compact(Math.max(0, s.ctx_window - s.ctx))}</b><span>free of ${fmt.compact(s.ctx_window)}${est ? " (estimated)" : ""}</span></p>`);
  root.select(".cw-stale").attr("hidden", s.compacted_since ? null : true)
    .text("Compacted after the latest reply: these figures update with the next reply.");
  const n = d.compactions?.length || 0;
  root.select(".cw-cuts").text(d.error ? "" : n ? plural(n, "compaction") : d.breakdown ? "No compaction in this session" : "");
  drawChart(el);
  drawFills(el);
}

function drawChart(el) {
  const st = el.__ctx, d = st?.detail;
  if (!d || d.id !== st.sel) return;
  const box = d3.select(el).select(".cw-chart");
  box.selectAll("*").remove();
  tooltip.hide();
  if (d.error || !d.series.length) { box.append("p").attr("class", "na").text("N/A · " + (d.error || "no model reply in this session yet")); return; }
  const W = box.node().clientWidth;
  if (!W) return;   // hidden page: the resize observer draws it when it is shown
  st.width = W;
  const pts = d.series, first = pts[0][0], last = pts.at(-1)[0];
  const x = d3.scaleLinear([first, Math.max(last, first + 1)], [L, W - R]);
  const y = d3.scaleLinear([0, d3.max([...pts.map((p) => p[2]), ...d.compactions.map((c) => c.pre), 1]) * 1.12], [H - B, T]).nice(4);
  const line = css("--gauge-fill");
  const svg = box.append("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
    .attr("aria-label", `Context size over ${last} model replies, from ${fmt.compact(pts[0][2])} to ${fmt.compact(pts.at(-1)[2])} tokens` +
      d.compactions.map((c) => `, compacted at ${fmt.compact(c.pre)}`).join(""));
  for (const v of y.ticks(4)) {
    svg.append("line").attr("class", "grid-line").attr("x1", L).attr("x2", W - R).attr("y1", y(v)).attr("y2", y(v));
    svg.append("text").attr("x", L - 8).attr("y", y(v) + 4).attr("text-anchor", "end").text(v ? fmt.compact(v) : "0");
  }
  const grad = svg.append("defs").append("linearGradient").attr("id", "cw-grad").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 1);
  for (const [at, a] of [[0, 0.32], [1, 0]]) grad.append("stop").attr("offset", at).style("stop-color", line).style("stop-opacity", a);
  svg.append("path").datum(pts).attr("fill", "url(#cw-grad)").attr("d", d3.area().x((p) => x(p[0])).y0(y(0)).y1((p) => y(p[2])));
  svg.append("path").datum(pts).attr("fill", "none").style("stroke", line).attr("stroke-width", 2).attr("stroke-linejoin", "round")
    .attr("d", d3.line().x((p) => x(p[0])).y((p) => y(p[2])));

  let free = L;   // a label that would run into the one before it is left to the tooltip
  for (const c of d.compactions) {
    const X = Math.max(L, Math.min(W - R, x(c.after + 0.5)));   // between the last reply before it and the first one after
    const tip = `<b>Compacted</b><br>${when(c.ts)}${c.trigger ? " · " + esc(c.trigger) : ""}<br>${fmt.n(c.pre)} tokens before`;
    const g = svg.append("g").on("mousemove", (e) => tooltip.show(tip, e)).on("mouseleave", tooltip.hide);
    g.append("line").attr("x1", X).attr("x2", X).attr("y1", T - 6).attr("y2", H - B).style("stroke", css("--warn"))
      .attr("stroke-width", 1.5).attr("stroke-dasharray", "4 3");
    const text = g.append("text").attr("class", "cw-cut").attr("y", T - 8).text(`compacted at ${fmt.compact(c.pre)}`);
    const w = text.node().getComputedTextLength(), at = Math.min(X + 6, W - R - w);
    if (at >= free) { text.attr("x", at); free = at + w + 10; } else text.remove();
  }

  const end = pts.at(-1);
  svg.append("circle").attr("cx", x(end[0])).attr("cy", y(end[2])).attr("r", 4.5).style("fill", line).style("filter", `drop-shadow(0 0 5px ${css("--edge")})`);
  svg.append("text").attr("x", L).attr("y", H - 5).text(`reply ${first}`);
  if (last > first) svg.append("text").attr("x", W - R).attr("y", H - 5).attr("text-anchor", "end").text(`reply ${fmt.n(last)}`);
  const dot = svg.append("circle").attr("r", 4).style("fill", line).style("display", "none").style("pointer-events", "none");
  const near = d3.bisector((p) => p[0]).center;
  svg.append("rect").attr("x", L).attr("y", T).attr("width", Math.max(0, W - R - L)).attr("height", H - B - T).attr("fill", "transparent")
    .on("mousemove", (e) => {
      const p = pts[near(pts, x.invert(d3.pointer(e)[0]))];
      dot.style("display", null).attr("cx", x(p[0])).attr("cy", y(p[2]));
      tooltip.show(`<b>Reply ${fmt.n(p[0])}</b><br>${when(p[1])}<br>${fmt.n(p[2])} tokens in context`, e);
    })
    .on("mouseleave", () => { dot.style("display", "none"); tooltip.hide(); });
}

function drawFills(el) {
  const d = el.__ctx.detail, root = d3.select(el), box = root.select(".cw-fills");
  box.attr("hidden", d.error || !d.breakdown ? true : null);   // an agent that records no reports has no breakdown section
  if (d.error || !d.breakdown) return;
  const body = box.select(".cw-body"), r = d.report;
  body.selectAll("*").remove();
  if (!r) {
    box.select(".cw-when").text("");
    body.append("p").attr("class", "cw-empty").html("No context report in this session yet. Run <code>/context</code> in it to see what fills the window.");
    return;
  }
  box.select(".cw-when").text(`From the context report of ${when(r.ts)}${r.at_start ? ", taken at the start of the session" : ""} · ` +
    `${fmt.compact(r.total)} then · category sizes are Claude Code's estimates`);
  const cats = r.categories.map((c, i) => ({ ...c, color: `var(--series-${i % 8 + 1})`, share: c.tokens / r.total }));
  const tip = (c) => `<b>${esc(c.name)}</b><br>${fmt.n(c.tokens)} tokens<br>${fmt.pct(c.share)} of the report`;
  body.append("div").attr("class", "cw-stack").attr("aria-hidden", "true").selectAll("span").data(cats).join("span")
    .style("flex", (c) => `${c.tokens} 0 0`).style("background", (c) => c.color)
    .on("mousemove", (e, c) => tooltip.show(tip(c), e)).on("mouseleave", tooltip.hide);
  const item = body.append("ul").attr("class", "cw-leg").selectAll("li").data(cats).join("li");
  item.append("i").style("background", (c) => c.color);
  item.append("span").text((c) => c.name);
  item.append("em").text((c) => `${fmt.compact(c.tokens)} · ${fmt.pct(c.share)}`);
}

export function contextCard(el, sessions, load) {
  const st = el.__ctx || build(el, load);
  st.rows = [...sessions].sort((a, b) => (b.live - a.live) || (b.last_ts - a.last_ts)).slice(0, ROWS);
  select(el);
}
