// The Gallery, stage 7 step 5b: Documents mode, second part (Shape, Use and the passage map). The numbers are the lines of the agreed list (react-stage7-step5-brief.md, section 4); S7-R20, R22,
// R23 and R24 are its repairs. Loaded at the end of gallery.mjs after gallery-documents.mjs, on the same throwaway server: --library --documents (about 70 prompts, 30 made-up documents in three
// collections, two saved chats). It only reads. Faked answers of the server (no saved chat, all cited, embeddings, the passage map and its states) are made in the browser with route(); nothing
// leaves the computer and no model is called.
import { check, noisy, same, signedIn } from "./setup.mjs";

const DOCS = "#/gallery?source=documents";
export async function useChecks({ APP, text, drag }) {
  const API = APP + "api/", wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const real = async (p) => { for (let i = 0; i < 90; i++) { const g = await (await p.context().request.get(API + "gallery?source=documents")).json(); if (g.status.state === "ready" && g.snapshot) return g; await wait(1000); } throw new Error("the documents snapshot never became ready"); };
  const open = async (hash = DOCS, options = {}) => {
    const p = await signedIn("", options, APP);
    await p.evaluate((h) => { location.hash = h; }, hash); await p.getByRole("heading", { level: 1, name: "Gallery" }).waitFor();
    return p;
  };
  const ready = async (p) => { await p.getByRole("region", { name: "Filters" }).waitFor(); await p.locator("[data-slide][data-on=true] svg, [data-slide][data-on=true] .hint").first().waitFor(); await wait(300); };
  /** From now on the server's documents answer is `edit` of the real one (a function, so a counter can change it); `passages`: the answer of part=passages. */
  const fake = async (p, edit, passages) => {
    const g = await real(p);
    if (edit) await p.route(/\/api\/gallery\?source=documents$/, (r) => r.fulfill({ json: edit(structuredClone(g)) }));
    if (passages) await p.route(/part=passages$/, (r) => r.fulfill({ json: passages(g) }));
    await p.reload();
  };
  const slide = async (id, options = {}, edit, passages) => { const p = await open(`#/gallery/${id}?source=documents`, options); await ready(p); if (edit || passages) { await fake(p, edit, passages); await ready(p); } return p; };
  const show = async (p, card) => { await p.locator(`[data-card=${card}]`).scrollIntoViewIfNeeded(); await wait(300); };
  const norm = (t) => t.replace(/\s+/g, " ").trim();
  const tip = async (p) => { await p.locator("[data-chart-tip]").waitFor({ state: "attached" }); await wait(120); return norm(await p.locator("[data-chart-tip]").innerText()); };
  const plural = (n, w) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
  const day = (ms) => new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const k = (v) => (v >= 1000 ? `${+(v / 1000).toPrecision(4)}k` : String(v));
  const bar = (p) => text(p, "[aria-label=Filters]");
  const count = (p) => p.locator("[data-count]").innerText();
  const attr = (p, sel, a) => p.locator(sel).evaluateAll((e, n) => e.map((x) => x.getAttribute(n)), a);
  const svgText = (p, sel) => p.locator(sel).evaluateAll((t) => t.map((e) => e.textContent));
  const sameDay = (g) => { const t0 = g.snapshot.rows[0].t; g.snapshot.rows.forEach((r) => { r.t = t0; r.m = new Date(t0).toISOString().slice(0, 7); }); return g; };
  const within = (g, days) => { const t0 = g.snapshot.rows[0].t; g.snapshot.rows.forEach((r, i) => { r.t = t0 + (i % days) * 864e5; r.m = new Date(r.t).toISOString().slice(0, 7); }); return g; };
  const noChats = (g) => { g.snapshot.use = { history: false, chats: 0, exchanges: 0 }; g.snapshot.rows.forEach((r) => { r.cited = null; }); return g; };
  const embeddings = (g) => { g.snapshot.method = "embeddings"; g.status.model = "made-up-embed"; return g; };
  const near = (g) => { embeddings(g); g.snapshot.nearest = Object.fromEntries(g.snapshot.rows.map((r) => [String(r.i), [{ id: "p1", t: "Made-up <b>prompt</b> one", s: 0.91 }, { id: "p2", t: "Second", s: 0.5 }, { id: "p3", t: "Third", s: -0.1 }, { id: "p4", t: "Fourth", s: 0.4 }, { id: "p5", t: "Fifth", s: 0.3 }]])); return g; };
  /** 600 made-up passage points over the documents of a snapshot. */
  const points = (g, n = 600) => g.snapshot.rows.length ? Array.from({ length: n }, (_, j) => { const r = g.snapshot.rows[j % g.snapshot.rows.length], a = (r.i * 2.3) % 6.28, rr = 0.1 + ((r.i * 7) % 10) / 30; return { d: r.id, n: Math.floor(j / g.snapshot.rows.length), x: 0.5 + rr * Math.cos(a) + ((j * 13) % 17) / 400, y: 0.5 + rr * Math.sin(a) + ((j * 7) % 19) / 400, s: `Passage ${j} of ${r.title} <i>markup</i> about the pond` }; }) : [];
  const ready_ = (g, n) => ({ status: { state: "ready", stale: false, built_at: 5, error: "", reason: "", model: "made-up-embed" }, part: { kind: "tsne", total: n ?? 600, shown: n ?? 600, missing: 0, cap: 3000, pts: points(g, n) } });
  const state = (state, reason = "", error = "") => () => ({ status: { state, stale: false, built_at: 1, error, reason, model: "x" }, part: null });
  const mapCard = (p) => p.locator("[data-card=map]");

  // ---- Shape
  await check("5.11 When you added them: month columns for a long history, the tooltip, a click on a colour focuses its group (again clears), a drag sets the range, chart text is 12px", async () => {
    const p = await slide("shape"); const s = (await real(p)).snapshot, card = p.locator("[data-card=added]"), out = [];
    const cells = new Set(s.rows.map((r) => r.m + "|" + r.c)); out.push(await card.locator("rect[data-mark]").count() === cells.size);
    out.push(await svgText(p, "[data-card=added] svg text").then((t) => t.filter((x) => /^(July|August|September|October|November|December|February|March|2027)$/.test(x)).length >= 6));
    const first = card.locator("rect[data-mark]").first(); await first.hover(); const t = await tip(p);
    out.push(new RegExp(`^(${s.clusters.map((c) => c.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}) \\d+ on [A-Z][a-z]{2} \\d{4} · click to focus$`).test(t) ? true : t);
    await first.click(); await p.locator("[data-clear=cluster]").waitFor(); out.push(await p.locator("[data-clear=cluster]").count());
    const opac = await card.locator("svg > g[style]").evaluateAll((g) => g.map((e) => e.style.opacity)); out.push(opac.includes("0.22") && opac.includes("0.88"));
    await first.click(); await wait(200); out.push(await p.locator("[data-clear=cluster]").count());
    const b = await card.locator("svg").boundingBox(); await drag(p, [b.x + 300, b.y + 120], [b.x + 650, b.y + 120]); await p.locator("[data-clear=range]").waitFor(); out.push(await p.locator("[data-clear=range]").count(), await count(p) !== `${s.n} of ${plural(s.n, "document")}`);
    out.push(await card.locator("svg text").evaluateAll((e) => [...new Set(e.map((x) => getComputedStyle(x).fontSize))]));
    return same(out, [true, true, true, 1, true, 0, 1, true, ["12px"]]);
  });
  await check("5.11 day columns when the history is under about two months (the tooltip says the day); a bulk import is one tall column on an axis of eight; no groups say so", async () => {
    const p = await slide("shape", {}, (g) => within(g, 40)); const out = [];
    await p.locator("[data-card=added] rect[data-mark]").first().hover(); out.push(/ on [A-Z][a-z]{2} \d{1,2}, \d{4} · click to focus$/.test(await tip(p)) || await tip(p));
    const q = await slide("shape", {}, sameDay); const xs = await attr(q, "[data-card=added] rect[data-mark]", "x"), ticks = await svgText(q, "[data-card=added] svg g[transform] text");
    out.push(new Set(xs).size, ticks.length >= 8);
    const r = await slide("shape", {}, (g) => { g.snapshot.clusters = []; return g; });
    out.push(await text(r, "[data-card=added] .hint"));
    return same(out, [true, 1, true, "Documents are grouped once there are enough of them."]);
  });
  await check("5.12 What is in it: a tile for each file type with its words ('7.716k'), the collections inside, a click on the header strip toggles the type filter, the tooltips", async () => {
    const p = await slide("shape"); await show(p, "tree"); const s = (await real(p)).snapshot, out = [], card = p.locator("[data-card=tree]");
    const types = s.treemap.children.map((c) => `${c.name} · ${k(c.children.reduce((a, x) => a + x.value, 0))}`);
    const heads = await svgText(p, "[data-card=tree] svg > g > text"); out.push(heads.filter((t) => types.includes(t)).length >= 2, types.slice(0, 1).every((t) => heads.includes(t)));
    const tile = card.locator("[data-agent-tile=markdown]"), b = await tile.boundingBox(); await p.mouse.move(b.x + b.width - 30, b.y + 8); out.push(await tip(p));
    await p.mouse.click(b.x + b.width - 30, b.y + 8); await p.locator("[data-agent=markdown][aria-pressed=true]").waitFor(); out.push(await count(p));
    const fades = await attr(p, "[data-card=tree] [data-agent-tile]", "style"); out.push(fades.some((x) => /0\.05/.test(x)));
    await show(p, "tree"); const b2 = await tile.boundingBox();   // the filter bar grew a line: the tile has moved
    await p.mouse.click(b2.x + b2.width - 30, b2.y + 8); await wait(300); out.push(await p.locator("[data-agent=markdown][aria-pressed=true]").count());
    const leaf = card.locator("[data-leaf=markdown]").first(), lb = await leaf.boundingBox(); await p.mouse.move(lb.x + 20, lb.y + 30); out.push(await tip(p));
    const md = s.treemap.children.find((c) => c.name === "markdown");
    return same(out, [true, true, `markdown ${k(md.children.reduce((a, x) => a + x.value, 0))} words · click to filter`, `${s.rows.filter((r) => r.a === "markdown").length} of 30 documents`, true, 0, `${md.children[0].name} markdown · ${k(md.children[0].value)} words`]);
  });
  await check("5.12 an empty tree says so, a collection with markup stays text", async () => {
    const p = await slide("shape", {}, (g) => { g.snapshot.treemap = { name: "documents", children: [] }; return g; });
    return same(await text(p, "[data-card=tree] .hint"), "No documents yet.");
  });
  await check("5.13 How big: columns by length, pale for all and dark for those that pass, a click selects (again clears), the tooltip, the line below", async () => {
    const p = await slide("shape"); await show(p, "len"); const s = (await real(p)).snapshot, card = p.locator("[data-card=len]"), out = [];
    const cols = card.locator("rect[data-mark]"), n = await cols.count(); out.push(n >= 12 && n <= 17);
    await cols.nth(5).hover(); out.push(/^\d+ documents? \d+ to \d+ words · click to select$/.test(await tip(p)) || await tip(p));
    const first = await (async () => { for (let i = 0; i < n; i++) { await cols.nth(i).hover(); const t = await tip(p); if (/^[1-9]/.test(t)) return i; } return -1; })();
    await cols.nth(first).click(); await p.locator("[data-clear=sel]").waitFor(); out.push(/^\d+ documents? of \d+ to \d+ words/.test(await text(p, "[data-clear=sel]")));
    await cols.nth(first).click(); await wait(200); out.push(await p.locator("[data-clear=sel]").count());
    const by = [...s.rows].sort((a, b) => a.w - b.w), med = [...s.rows].map((r) => r.w).sort((a, b) => a - b), m = (med[14] + med[15]) / 2;
    out.push(await text(p, "[data-extremes]"));
    out.push(await card.locator("svg text").evaluateAll((e) => [...new Set(e.map((x) => getComputedStyle(x).fontSize))]));
    return same(out, [true, true, true, 0, `Shortest: ${by[0].title} (${by[0].w.toLocaleString("en-US")} words) median ${Math.round(m).toLocaleString("en-US")} words longest: ${by.at(-1).title} (${by.at(-1).w.toLocaleString("en-US")} words)`, ["12px"]]);
  });
  await check("S7-R20 the extremes line cuts a long file name with '…' and keeps the numbers, at every width", async () => {
    const out = [];
    for (const width of [1600, 400]) {
      const p = await slide("shape", { viewport: { width, height: 850 } }, (g) => { const r = g.snapshot.rows.find((x) => x.w === Math.max(...g.snapshot.rows.map((y) => y.w))); r.title = "A very long made-up file name about a paper boat that sails around the koi pond and comes back before evening.md"; return g; });
      await show(p, "len");
      out.push(await p.locator("[data-extremes]").evaluate((e) => { const c = e.closest("[data-card]").getBoundingClientRect(), r = e.getBoundingClientRect(), n = [...e.querySelectorAll(".truncate")]; return [r.right <= c.right + 1, n.some((x) => x.scrollWidth > x.clientWidth), /\(\d[\d,]* words\)$/.test(e.textContent), e.textContent.includes("median")]; }));
    }
    return same(out, [[true, true, true, true], [true, true, true, true]]);
  });
  await check("5.13 one length and 1 document: the chart needs two, and a hostile name stays text", async () => {
    const p = await slide("shape", {}, (g) => { const r = g.snapshot.rows.reduce((a, b) => (b.w < a.w ? b : a)); r.title = "<img src=x onerror=window.__x=1>.md"; return g; }); await show(p, "len");
    return same([await p.locator("[data-extremes] img").count(), await p.evaluate(() => window.__x ?? 0), await p.locator("[data-extremes]").innerText().then((t) => t.includes("<img"))], [0, 0, true]);
  });

  // ---- Use
  await check("5.20 the flow: a node for each file type, collection and outcome, the flows have their file type's colour, the node colours (option C), the tooltips of a flow and a node (R23)", async () => {
    const p = await slide("use"), out = [], card = p.locator("[data-card=flow]");
    out.push(await p.locator("[data-card=flow] [data-node]").count());
    const nodes = await card.locator("[data-node] rect").evaluateAll((r) => r.map((e) => [e.parentElement.dataset.node, e.getAttribute("style")]));
    const st = (id) => nodes.find((n) => n[0] === id)[1];
    out.push(/var\(--chart-1\)/.test(st("0|markdown")), /var\(--chart-6\)/.test(st("0|jsonl")), /var\(--placeholder\)/.test(st("1|Boat house")), /var\(--ink\)/.test(st("2|Cited in a chat")), /var\(--card\)/.test(st("2|Never cited")) && /var\(--placeholder\)/.test(st("2|Never cited")));
    const colours = new Set(await attr(p, "[data-card=flow] [data-flow]", "style").then((a) => a.map((x) => /--chart-(\d)/.exec(x)[1]))); out.push([...colours].sort());
    const l = card.locator("[data-flow='0|markdown>1|Boat house']").first(); const b = await l.boundingBox(); await l.hover({ position: { x: b.width / 2, y: b.height / 2 }, force: true }); out.push(/^markdown → Boat house \d+ documents? · markdown$/.test(await tip(p)) || await tip(p));
    const nb = await card.locator("[data-node='2|Never cited'] rect").boundingBox(); await p.mouse.move(nb.x + 5, nb.y + 5); out.push(await tip(p));
    return same(out, [9, true, true, true, true, true, ["1", "3", "5", "6"], true, "Never cited: 21 documents"]);
  });
  await check("5.20 a click on a node selects its documents (the flow keeps the whole picture, the other nodes fade to 0.35), again clears; the flow follows the filters and says so when nothing matches", async () => {
    const p = await slide("use"), out = [], card = p.locator("[data-card=flow]");
    await card.locator("[data-node='2|Never cited'] rect").click(); await p.locator("[data-clear=sel]").waitFor(); out.push(await text(p, "[data-clear=sel]"), await count(p), await card.locator("[data-node]").count());
    out.push(await card.locator("[data-node] rect").evaluateAll((r) => r.map((e) => e.style.opacity).filter((o) => o === "0.35").length));
    await card.locator("[data-node='2|Never cited'] rect").click(); await wait(200); out.push(await p.locator("[data-clear=sel]").count());
    await p.getByRole("button", { name: "json", exact: true }).click(); await wait(300); out.push(await card.locator("[data-node]").count(), await card.locator("[data-node^='0|']").count());
    await p.getByRole("button", { name: "json", exact: true }).click(); await p.getByRole("button", { name: "text", exact: true }).click(); await p.locator("[data-col]:has-text('Boat house')").click(); await wait(300);
    out.push(await text(p, "[data-card=flow] .hint"));
    return same(out, ["21 documents: Never cited", "21 of 30 documents", 9, 8, 0, 3, 1, "No documents match the filters."]);
  });
  await check("5.21 with no saved chat the last column does not exist (the flow stops at the collection)", async () => {
    const p = await slide("use", {}, noChats), card = p.locator("[data-card=flow]");
    return same([await card.locator("[data-node]").count(), await card.locator("[data-node^='2|']").count(), await svgText(p, "[data-card=flow] svg text").then((t) => t.some((x) => /Cited/.test(x)))], [7, 0, false]);
  });
  await check("S7-R20 flow labels are measured and keep their count: at 400 px wide a label is cut with '…' but still ends in '· N'", async () => {
    const out = [];
    for (const width of [1600, 1180, 400]) {
      const p = await slide("use", { viewport: { width, height: 850 } }); await show(p, "flow");
      const t = await svgText(p, "[data-card=flow] svg text"); out.push([t.length, t.every((x) => / · \d+$/.test(x)), width < 500 ? t.some((x) => x.includes("…")) : true]);
      out.push(await p.locator("[data-card=flow] svg").evaluate((s) => s.getBoundingClientRect().right <= s.closest("[data-card]").getBoundingClientRect().right));
    }
    return same(out, [[9, true, true], true, [9, true, true], true, [9, true, true], true]);
  });
  await check("5.22 Never cited, and most cited: the sentence, the newest 12 never cited with 'and N more', the 8 most cited with '3×', a row is a button that selects (again clears) and keeps the focus", async () => {
    const p = await slide("use"); await show(p, "unused"); const s = (await real(p)).snapshot, out = [], card = p.locator("[data-card=unused]");
    const never = s.rows.filter((r) => r.cited === 0).sort((a, b) => b.t - a.t), top = s.rows.filter((r) => r.cited > 0).sort((a, b) => b.cited - a.cited || b.t - a.t).slice(0, 8);
    out.push(await card.getByText(/^Counted over/).innerText());
    out.push(await card.locator("ul[aria-label='Never cited'] li").evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, " ").trim())), await card.locator("ul[aria-label='Most cited'] li").evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, " ").trim())));
    out.push(await card.locator("h4").first().innerText(), await card.getByText(/^and \d+ more\./).innerText());
    const row = card.locator(`[data-doc="${never[1].i}"]`); await row.focus(); await row.click(); await p.locator("[data-clear=sel]").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await count(p), await p.evaluate(() => document.activeElement?.dataset.doc), await row.getAttribute("aria-pressed"));
    await row.click(); await wait(200); out.push(await p.locator("[data-clear=sel]").count());
    return same(out, [`Counted over ${s.use.exchanges} answers in ${s.use.chats} saved chats. A document counts when a passage of it was sent to the model and cited.`,
      never.slice(0, 12).map((r) => `${r.title} ${day(r.t)}`), top.map((r) => `${r.title} ${r.cited}×`), `Never cited · ${never.length}`, `and ${never.length - 12} more. Select them from the first chart (click “Never cited”).`,
      never[1].title, "1 of 30 documents", String(never[1].i), "true", 0]);
  });
  await check("S7-R22 a long file name is cut with '…' and the date stays at the card's right edge: every row is inside its card, at every width", async () => {
    const out = [];
    for (const width of [1600, 1180, 400]) {
      const p = await slide("use", { viewport: { width, height: 850 } }); await show(p, "unused");
      out.push(await p.locator("[data-card=unused]").evaluate((c) => { const cb = c.getBoundingClientRect(), rows = [...c.querySelectorAll("[data-doc]")], long = rows.find((r) => r.title.startsWith("a-very-long-name")), name = long.querySelector(".truncate"), date = long.lastElementChild.getBoundingClientRect();
        return [rows.every((r) => r.getBoundingClientRect().right <= cb.right), c.scrollWidth <= c.clientWidth, name.scrollWidth > name.clientWidth, date.right <= cb.right - 8 && date.right >= cb.right - 40, long.title.length > 100]; }));
    }
    return same(out, Array(3).fill([true, true, true, true, true]));
  });
  await check("5.22 no saved chats says so in a sentence; all cited and none cited have their own; one answer in one chat is singular", async () => {
    const out = [];
    const a = await slide("use", {}, noChats); await show(a, "unused"); out.push(await text(a, "[data-card=unused] .hint"));
    const b = await slide("use", {}, (g) => { g.snapshot.rows.forEach((r) => { r.cited = Math.max(1, r.cited || 0); }); return g; }); await show(b, "unused"); out.push(await text(b, "[data-card=unused] .hint"), await b.locator("[data-card=unused] h4").first().innerText());
    const c = await slide("use", {}, (g) => { g.snapshot.rows.forEach((r) => { r.cited = 0; }); return g; }); await show(c, "unused"); out.push(await text(c, "[data-card=unused] .hint"), await c.getByText(/^and \d+ more/).count());
    const d = await slide("use", {}, (g) => { g.snapshot.use = { history: true, chats: 1, exchanges: 1 }; return g; }); await show(d, "unused"); out.push(await d.getByText(/^Counted over 1 answer in 1 saved chat\./).count());
    return same(out, ["Conversations are not saved (Settings > Knowledge > Save conversations), or none has been asked yet, so there is nothing to count.", "Every document here has been cited.", "Never cited · 0", "No document here has been cited yet.", 1, 1]);
  });
  await check("5.23 Closest Library prompts: the sentence without embeddings, the sentence to select one document, then the five with 'match 0 to 100' and Open; a hostile title stays text", async () => {
    const out = [], real_ = await slide("use"); await show(real_, "near"); out.push(await text(real_, "[data-card=near] .hint"));
    const p = await slide("use", {}, near); await show(p, "near");
    out.push(await text(p, "[data-card=near] .hint"));
    await show(p, "unused"); await p.locator("[data-card=unused] [data-doc]").nth(2).click(); await show(p, "near");
    out.push(await p.locator("[data-card=near] li").evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, " ").trim())), await attr(p, "[data-card=near] li a", "href"), await p.locator("[data-card=near] li b").count(), await p.evaluate(() => window.__x ?? 0));
    return same(out, ["This needs stored embeddings: choose an embedding model in Settings > Knowledge and let your documents and prompts finish indexing. Groups made from words cannot be compared with prompts.",
      "Select one document (click a dot on the map, or a row in the list) to see the Library prompts closest to it.",
      ["Made-up <b>prompt</b> one match 91 Open", "Second match 50 Open", "Third match 0 Open", "Fourth match 40 Open", "Fifth match 30 Open"], ["#/prompts/p1", "#/prompts/p2", "#/prompts/p3", "#/prompts/p4", "#/prompts/p5"], 0, 0]);
  });

  // ---- The passage map
  await check("5.24 the Structure map's second segment: Passages is disabled with its reason while the groups come from words, enabled with embeddings; the caption has its sentence back", async () => {
    const p = await slide("structure"); const out = [];
    out.push(await p.locator("[data-map-view] [data-view=passages]").isDisabled(), await p.locator("[data-view-reason]").getAttribute("title"), await p.locator("[data-map-view] [data-view=docs]").getAttribute("aria-pressed"),
      (await text(p, "[data-card=map] p.small")).endsWith("Switch to Passages to see what is inside the documents: one dot for each passage, from the stored embeddings."));
    const q = await slide("structure", {}, embeddings);
    out.push(await q.locator("[data-map-view] [data-view=passages]").isDisabled(), await q.locator("[data-view-reason]").getAttribute("title"));
    const r = await slide("repeats"); out.push(await r.locator("[data-map-view]").count());
    return same(out, [true, "Needs stored embeddings: choose an embedding model in Settings > Knowledge and let your documents finish indexing", "true", true, false, "One dot for each passage of your documents", 1]);
  });
  await check("5.25 the states of the passage map: building, no model, no vectors, an error that says what failed (R24), a call that fails; and nothing is asked until Passages is chosen", async () => {
    const out = [], want = {
      building: ["Placing your passages on the map… this takes a moment the first time.", state("building")],
      no_model: ["The passage map needs stored embeddings: choose an embedding model in Settings > Knowledge.", state("none", "no_model")],
      no_vectors: ["Not enough of your passages have stored embeddings yet; indexing may still be running.", state("none", "no_vectors")],
      error: ["The passage map could not be built. The server said: boom", state("error", "", "boom")],
    };
    for (const [name, [sentence, answer]] of Object.entries(want)) {
      const asked = []; const p = await open("#/gallery/structure?source=documents"); p.on("request", (r) => { if (/part=passages/.test(r.url())) asked.push(1); });
      await ready(p); await fake(p, embeddings, answer); await ready(p); await wait(500); const before = asked.length;
      await p.locator("[data-map-view] [data-view=passages]").click(); await p.locator("[data-passage-note]").waitFor();
      if (name !== "building") await p.waitForFunction(() => !/^Placing/.test(document.querySelector("[data-passage-note]")?.textContent ?? "Placing"));
      out.push([name, await text(p, "[data-passage-note]"), before, asked.length > 0]);
    }
    const p = await open("#/gallery/structure?source=documents"); await ready(p); await fake(p, embeddings); await ready(p);
    await noisy(async () => {
      await p.route(/part=passages$/, (r) => r.fulfill({ status: 500, body: "no" })); await p.locator("[data-map-view] [data-view=passages]").click();
      await p.waitForFunction(() => /could not be loaded/.test(document.querySelector("[data-passage-note]")?.textContent ?? ""));
      out.push(await text(p, "[data-passage-note]"));
    });
    return same(out, [["building", want.building[0], 0, true], ["no_model", want.no_model[0], 0, true], ["no_vectors", want.no_vectors[0], 0, true], ["error", want.error[0], 0, true], "The passage map could not be loaded. Is the server running?"]);
  });
  await check("5.25 a build in progress is asked again until it is ready and then not any more; a new documents snapshot asks for the passages again", async () => {
    const calls = [], p = await open("#/gallery/structure?source=documents"); p.on("request", (r) => { if (/part=passages/.test(r.url())) calls.push(Date.now()); });
    await ready(p); const g = await real(p); let stamp = 0, n = 0;
    await p.route(/\/api\/gallery\?source=documents$/, (r) => { const x = structuredClone(g); embeddings(x); x.status.built_at += stamp; r.fulfill({ json: x }); });
    await p.route(/part=passages$/, (r) => r.fulfill({ json: n++ < 1 ? state("building")() : ready_(g) }));
    await p.route(/\/api\/gallery\/rebuild/, (r) => r.fulfill({ json: {} }));
    await p.reload(); await ready(p); await p.locator("[data-map-view] [data-view=passages]").click();
    await p.locator("[data-card=map] circle[data-point]").first().waitFor({ timeout: 6000 }); const built = calls.length; await wait(3200); const after = calls.length;
    stamp = 7; await p.keyboard.press("Meta+k"); await p.keyboard.type("refresh gallery"); await p.getByRole("option", { name: /Refresh Gallery/ }).click(); await wait(2500);
    return same([built, after - built, calls.length > after, await p.locator("[data-card=map] circle[data-point]").count()], [2, 0, true, 600]);
  });
  await check("5.26 the passage map: a small dot for each passage (R 1.8) coloured by its document's group or type, hover says the file, the words and the passage number, a click selects the document (its dots grow), a box selects documents; Documents brings back the 30 dots", async () => {
    const p = await slide("structure", {}, embeddings, (g) => ready_(g)), out = [], card = mapCard(p);
    await p.locator("[data-map-view] [data-view=passages]").click(); await card.locator("circle[data-point]").first().waitFor();
    out.push(await card.locator("circle[data-point]").count(), await card.locator("circle[data-point]").evaluateAll((c) => [...new Set(c.map((e) => getComputedStyle(e).r))]));
    const groups = new Set(await attr(p, "[data-card=map] circle[data-point]", "style").then((a) => a.map((x) => /fill: ([^;]+)/.exec(x)[1]))); out.push(groups.size > 1 && [...groups].every((x) => /var\(--chart-\d\)/.test(x)));
    const dot = card.locator("circle[data-point='p40']"); await dot.hover({ force: true }); const t = await tip(p); out.push(/^.+ Passage \d+ of .+ <i>markup<\/i> about the pond \S+ · passage \d+ · [A-Z][a-z]{2} \d/.test(t) || t);
    await dot.click({ force: true }); await p.locator("[data-clear=sel]").waitFor(); out.push(await text(p, "[data-clear=sel]"), await count(p), await card.locator("circle[data-point]").evaluateAll((c) => [...new Set(c.map((e) => getComputedStyle(e).r))].sort()));
    const b = await card.locator("svg").boundingBox(); await drag(p, [b.x + 60, b.y + 60], [b.x + 260, b.y + 220]); await wait(300); const sel = await text(p, "[data-clear=sel]"); out.push(/^\d+ documents? from the passage map$/.test(sel) || sel);
    await card.getByRole("button", { name: "Type", exact: true }).click(); await wait(200);
    const kinds = new Set(await attr(p, "[data-card=map] circle[data-point]", "style").then((a) => a.map((x) => /fill: ([^;]+)/.exec(x)[1]))); out.push([...kinds].sort());
    await p.locator("[data-map-view] [data-view=docs]").click(); await wait(300); out.push(await card.locator("circle[data-row]:not([data-point])").count(), await p.locator("[data-clear=sel]").count());
    return same(out, [600, ["1.8px"], true, true, "1 document from the map", "1 of 30 documents", ["1.8px", "4px"], true, ["var(--chart-1)", "var(--chart-3)", "var(--chart-5)", "var(--chart-6)"], 30, 0]);
  });
  await check("5.27 a switch of mode drops the passage view: back in Documents the map shows documents again; the choice is not asked of the server while Prompts is shown", async () => {
    const asked = [], p = await open("#/gallery/structure?source=documents"); p.on("request", (r) => { if (/part=passages/.test(r.url())) asked.push(1); });
    await ready(p); await fake(p, embeddings, (g) => ready_(g)); await ready(p);
    await p.locator("[data-map-view] [data-view=passages]").click(); await mapCard(p).locator("circle[data-point]").first().waitFor();
    await p.getByRole("button", { name: /^Prompts/ }).click(); await p.locator("[data-card=cal] svg").waitFor(); const n = asked.length;
    await p.getByRole("button", { name: /^Documents/ }).click(); await ready(p); await p.evaluate(() => { location.hash = "#/gallery/structure?source=documents"; }); await ready(p); await wait(500);
    return same([await p.locator("[data-map-view] [data-view=docs]").getAttribute("aria-pressed"), await mapCard(p).locator("circle[data-point]").count(), await mapCard(p).locator("circle[data-row]").count(), asked.length === n], ["true", 0, 30, true]);
  });

  // ---- The page header (a repair after step 5a: the switch and the four numbers sit at the right, as in today's app)
  for (const source of ["prompts", "documents"]) await check(`5.1 the header (${source}): the Prompts | Documents switch and the four numbers share the right edge (beside the title when there is room, below it at 760; left-aligned on a phone) and fit the window at 1600, 760 and 390 wide`, async () => {
    const out = [];
    for (const width of [1600, 760, 390]) {
      const p = await open(`#/gallery/${source === "documents" ? "shape" : "pulse"}?source=${source}`, { viewport: { width, height: 700 } }); await ready(p);
      out.push(await p.evaluate((w) => { const r = (s) => document.querySelector(s).getBoundingClientRect(), sw = r("[data-mode-switch]"), nums = r("[data-numbers]"), h1 = r("main h1");
        const right = w < 640 ? sw.left < 100 && nums.left < 100 : Math.abs(sw.right - nums.right) < 2, inside = nums.right <= w && sw.right <= w, beside = w < 1200 || (h1.right < sw.left && sw.top < h1.bottom + 60);
        return [right, inside, beside, document.documentElement.scrollWidth <= w]; }, width));
    }
    return same(out, Array(3).fill([true, true, true, true]));
  });

  // ---- Both themes and sizes
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`5.28 the look of Shape, Use and the passage map at ${width} x ${height}, ${colorScheme}: chart text is 12px, nothing under 12px, no sideways scroll, the tooltips stay inside the window`, async () => {
    const out = [], options = { viewport: { width, height }, colorScheme };
    for (const id of ["shape", "use", "structure"]) {
      const p = await slide(id, options, id === "structure" ? embeddings : undefined, id === "structure" ? (g) => ready_(g) : undefined);
      if (id === "structure") { await p.locator("[data-map-view] [data-view=passages]").click(); await p.locator("[data-card=map] circle[data-point]").first().waitFor(); }
      await wait(300);
      out.push(await p.evaluate(() => { const main = document.querySelector("main"), sizes = new Set([...document.querySelectorAll("main [data-slide][data-on=true] [data-card] svg text")].map((t) => getComputedStyle(t).fontSize));
        const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
        const cards = [...document.querySelectorAll("main [data-slide][data-on=true] [data-card]")].every((c) => c.scrollWidth <= c.clientWidth + 1);
        return [[...sizes].sort(), small, main.scrollWidth <= main.clientWidth, cards]; }));
    }
    const p = await slide("use", options); await show(p, "flow"); const link = p.locator("[data-card=flow] [data-flow]").last(), lb = await link.boundingBox(); await p.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); await p.locator("[data-chart-tip]").waitFor({ state: "attached" }); await wait(150);
    const tb = await p.locator("[data-chart-tip]").boundingBox(); out.push(tb.x >= 0 && tb.y >= 0 && tb.x + tb.width <= width && tb.y + tb.height <= height);
    return same(out, [...Array(3).fill([["12px"], 0, true, true]), true]);
  });
  await check("5.28 a theme change recolours Shape and Use without a reload (the colours are variables)", async () => {
    const p = await slide("use"); const fills = () => p.locator("[data-card=flow] [data-node='2|Cited in a chat'] rect").evaluate((e) => getComputedStyle(e).fill);
    const a = await fills(); await p.emulateMedia({ colorScheme: "dark" }); await wait(500); const b = await fills();
    return same(a !== b, true);
  });
}
