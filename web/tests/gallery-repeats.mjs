// The Gallery, stage 7 step 3: Repeats and Craft, and the actions (Tag, Promote, Promote as template). The numbers are the lines of the agreed list
// (react-stage7-step3-brief.md, section 4); S7-R10 to R14 are its repairs. Loaded at the end of gallery.mjs (Q7), on the same throwaway server (--library,
// about 70 prompts), real build. The actions WRITE: each check puts everything back (tags as they were, the Studio copies deleted and taken out of the Trash),
// so the other checks find the server as it was. Faked answers of the server are made in the browser with route(); nothing leaves the computer.
import { check, noisy, same } from "./setup.mjs";

export async function repeatsChecks({ APP, open, ready, fake, real, text, bar, drag, first }) {
  const API = APP + "api/", ORIGIN = new URL(APP).origin;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** The words of SVG text elements (innerText is for HTML only). */
  const words = (p, sel) => p.locator(sel).evaluateAll((t) => t.map((e) => e.textContent));
  const SLIDE = { repeats: "[data-card=repeats] [data-lane]", craft: "[data-card=pcp] [data-axis]" };
  const slide = async (id, hash = "#/gallery/" + id, options = {}) => { const p = await open(hash, options); await ready(p); await p.locator(SLIDE[id]).first().waitFor(); return p; };
  const to = async (p, id) => { await p.evaluate((h) => { location.hash = h; }, "#/gallery/" + id); await p.waitForFunction((i) => document.querySelector("[data-dot][aria-current]")?.dataset.dot === i, id); await p.locator(SLIDE[id]).first().waitFor(); await wait(450); };   // the slide slides in: nothing is where it will be until it has arrived
  const show = async (p, card) => { await p.locator(`[data-card=${card}]`).scrollIntoViewIfNeeded(); await wait(300); };
  const tipText = (p) => text(p, "[data-chart-tip]");
  const chip = (p, what) => p.locator(`[data-clear=${what}]`);
  const none = (p, what) => p.waitForFunction((w) => !document.querySelector(`[data-clear=${w}]`), what);
  const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const says = async (p, t) => { await toast(p).getByText(t, { exact: true }).waitFor(); };
  const month = (sec) => new Date(sec * 1000).toLocaleString("en-US", { month: "short", year: "numeric" });
  const day = (ms) => new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" });
  /** The point halfway along an arc, on the page: where a click or a hover really hits it. */
  const middle = (path) => path.evaluate((e) => { const pt = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return { x: m.a * pt.x + m.c * pt.y + m.e, y: m.b * pt.x + m.d * pt.y + m.f }; });
  const centre = async (el) => { const b = await el.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const opacities = (p, sel) => p.locator(sel).evaluateAll((l) => [...new Set(l.map((e) => Math.round(+e.style.opacity * 1000) / 1000))].sort((a, b) => a - b));
  const fmt = (v) => (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : String(Math.round(v)));
  const after = () => wait(400);   // a call that was started by a press is on its way
  const lines = (p) => p.locator("[data-card=pcp] path[data-line]");
  /** the 99th percentile as the chart takes it (d3.quantileSorted, linear between the two nearest) */
  const quantile = (sorted, q) => { const i = (sorted.length - 1) * q, lo = Math.floor(i); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo); };
  const ch = (s) => { const t = s.rows.map((r) => Math.log10(r.ch + 1)).sort((a, b) => a - b), cap = quantile(t, 0.99); return { cap, at: (r) => Math.min(1, Math.max(0, Math.log10(r.ch + 1) / cap)) }; };

  await check("3.1 the lanes: a lane for each group (14 at most), an arc between two in a row, a dot for each prompt, the group's colour, 'N×', 34px axis; the rows are their own numbers; first and last are seconds", async () => {
    const p = await slide("repeats"), s = (await real(p)).snapshot, G = s.repeats, out = [];
    out.push(G.length > 0 && G.length <= 14, s.rows.every((r, i) => r.i === i), G.every((g) => Math.abs(g.first * 1000 - s.rows[g.ids[0]].t) < 1 && Math.abs(g.last * 1000 - s.rows[g.ids.at(-1)].t) < 1));
    out.push(await p.locator("[data-card=repeats] [data-lane]").count() === G.length, await p.locator("[data-card=repeats] path[data-arc]").count() === G.reduce((a, g) => a + g.n - 1, 0), await p.locator("[data-card=repeats] circle[data-point]").count() === G.reduce((a, g) => a + g.n, 0));
    out.push(await p.locator("[data-card=repeats] svg").first().getAttribute("height") === String(G.length * 30 + 34), await p.locator("[data-card=repeats] [data-lane] text").evaluateAll((t) => t.map((e) => e.textContent)).then((t) => same(t, G.map((g) => g.n + "×"))));
    const colours = await p.locator("[data-card=repeats] [data-lane]").evaluateAll((l) => l.map((g) => getComputedStyle(g.querySelector("circle")).fill)), want = G.map((g) => `var(--chart-${(g.cluster % 8) + 1})`);
    const css = await p.evaluate((v) => v.map((x) => { const d = document.createElement("i"); d.style.color = x; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }), want);
    out.push(same(colours, css));
    return same(out, [true, true, true, true, true, true, true, true, true]);
  });
  await check("3.1 S7-R12 click an arc (or a dot) chooses the group: the chip 'N similar prompts', the others at 0.15 (arcs), 0.3 (dots) and 0.4 (names); again clears; the tooltip on an arc AND on a dot says 'N× the same idea' and the sample", async () => {
    const p = await slide("repeats"), s = (await real(p)).snapshot, g = s.repeats[2], out = [];
    const arc = p.locator("[data-card=repeats] path[data-arc='2']").first();
    const m = await middle(arc); await p.mouse.move(m.x, m.y); await p.locator("[data-chart-tip]").waitFor();
    out.push(await tipText(p));
    await p.mouse.move(5, 5); await p.waitForFunction(() => !document.querySelector("[data-chart-tip]"));
    const d = await centre(p.locator("[data-card=repeats] circle[data-point='2']").nth(3)); await p.mouse.move(d.x, d.y); await p.locator("[data-chart-tip]").waitFor();
    out.push(await tipText(p));
    await p.mouse.click(m.x, m.y); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await opacities(p, "[data-card=repeats] path[data-arc]:not([data-arc='2'])"), await opacities(p, "[data-card=repeats] circle[data-point]:not([data-point='2'])"), await opacities(p, "[data-card=repeats] path[data-arc='2']"));
    out.push(await opacities(p, "[data-card=repeats] [data-lane] text"));
    await p.mouse.click(m.x, m.y); await none(p, "sel"); out.push(await opacities(p, "[data-card=repeats] path[data-arc]"));
    await p.mouse.click(d.x, d.y); await chip(p, "sel").waitFor(); out.push(await text(p, "[data-clear=sel]"));
    await p.getByRole("button", { name: "Clear all" }).click(); await none(p, "sel");
    const line = `${g.n}× the same idea ${g.sample}`;
    return same(out, [line, line, `${g.n} similar prompts`, [0.15], [0.3], [0.95], [0.4, 1], [0.95], `${g.n} similar prompts`]);
  });
  await check("3.2 R14 the cards under the lanes: 'N× Mon YYYY → Mon YYYY', the sample, Select (Unselect while chosen) and Promote as template; the chosen card is marked; the focus stays on the same button; a sample with markup stays text", async () => {
    const p = await slide("repeats"), s = (await real(p)).snapshot, G = s.repeats, out = [];
    await show(p, "repeats");
    out.push(await p.locator("[data-groups] > li").count() === G.length);
    out.push(await text(p, "[data-groups] > li:nth-child(2)") === `${G[1].n}× ${month(G[1].first)} → ${month(G[1].last)} ${G[1].sample} Select Promote as template`);
    const btn = p.locator("[data-select='1']"); await btn.focus(); await p.keyboard.press("Enter"); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-select='1']"), await p.locator("[data-groups] > li[data-on]").count(), await p.evaluate(() => document.activeElement?.dataset.select));
    await p.keyboard.press("Enter"); await none(p, "sel");
    out.push(await text(p, "[data-select='1']"), await p.locator("[data-groups] > li[data-on]").count(), await p.evaluate(() => document.activeElement?.dataset.select));
    await fake(p, (g) => { g.snapshot.repeats[0].sample = "<img src=x onerror=alert(1)> & <b>bold</b>"; return g; }); await p.reload(); await ready(p); await show(p, "repeats");
    out.push(await p.locator("[data-groups] > li").first().evaluate((e) => [e.querySelectorAll("img").length + e.querySelector("p:nth-of-type(2)").children.length, e.textContent.includes("<img src=x onerror=alert(1)> & <b>bold</b>")]));
    return same(out, [true, true, "Unselect", 1, "1", "Select", 0, "1", [0, true]]);
  });
  await check("3.1 no group: the sentence; a faked one-week span: the axis ticks are days, not milliseconds; no group card", async () => {
    const p = await slide("repeats"), out = [];
    await fake(p, (g) => { g.snapshot.repeats = []; return g; }); await p.reload(); await ready(p);
    await p.getByText("No prompt has been written three or more times in nearly the same words yet.").waitFor();
    out.push(await p.locator("[data-groups], [data-lane]").count());
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.rows.forEach((r, i) => { r.t = 1773100800000 + i * 3600000; }); g.snapshot.repeats.forEach((x) => { x.first = x.ids[0] * 3600 + 1773100800; x.last = x.ids.at(-1) * 3600 + 1773100800; }); return g; });
    await p.reload(); await ready(p); await p.locator(SLIDE.repeats).first().waitFor();
    const ticks = await words(p, "[data-card=repeats] svg > g:first-child text");
    out.push(ticks.length >= 2, ticks.every((t) => /^[A-Z][a-z]{2} \d\d$/.test(t)));
    return same(out, [0, true, true]);
  });
  await check("3.3 3.4 the notice also shows on Repeats, with both sentences; 'Promote as one template' sits above the panel while a group is chosen and goes with it", async () => {
    const p = await slide("repeats"), s = (await real(p)).snapshot, out = [];
    out.push(await text(p, "[data-notice]"));
    await fake(p, (g) => { g.status.model = "a-model"; return g; }); await p.reload(); await ready(p);
    out.push(await text(p, "[data-notice]"));
    out.push(await p.locator("[data-bulk]").count());
    await p.locator("[data-card=repeats] path[data-arc='1']").first().evaluate((e) => e.dispatchEvent(new MouseEvent("click", { bubbles: true }))); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-bulk]"), await text(p, "[aria-label='Selected prompts'] h2"));
    await p.getByRole("button", { name: "Unselect" }).click(); await none(p, "sel"); out.push(await p.locator("[data-bulk]").count());
    return same(out, ["Grouped by words, not meaning, because no embedding model is set. Choose one in Settings > Knowledge.", "Grouped by words, not meaning: the stored embeddings do not cover enough of your prompts yet (indexing may still be running).", 0, "Promote as one template", `${s.repeats[1].n} prompts match`, 0]);
  });

  await check("3.5 the style chart: six axes with real numbers (the top is '≥' the 99th percentile of ALL prompts), a line for each prompt at 0.13, the legend by agent; a filter does not move the axes; a selection of another chart dims the others to 0.015", async () => {
    const p = await slide("craft"), s = (await real(p)).snapshot, out = [], { cap } = ch(s);
    out.push(await words(p, "[data-card=pcp] [data-axis] > text:nth-of-type(1)"));
    out.push(await words(p, "[data-card=pcp] [data-axis=ch] text").then((t) => t.slice(1)));
    out.push(await lines(p).count() === s.n, await opacities(p, "[data-card=pcp] path[data-line]"));
    out.push(await words(p, "[data-card=pcp] svg > g:last-child text"));
    const before = await words(p, "[data-card=pcp] [data-axis] text");
    await p.getByRole("button", { name: "codex", exact: true }).click(); await p.getByText(new RegExp(`^${s.rows.filter((r) => r.a === "codex").length} of ${s.n} prompts$`)).waitFor();
    out.push(same(await words(p, "[data-card=pcp] [data-axis] text"), before), await lines(p).count());
    await p.getByRole("button", { name: "Clear all" }).click();
    await to(p, "repeats"); await show(p, "repeats"); await p.locator("[data-select='0']").click(); await chip(p, "sel").waitFor();
    await to(p, "craft");
    out.push(await opacities(p, "[data-card=pcp] path[data-line]"));
    return same(out, [["Characters", "Lines", "Questions", "Variables", "Code blocks", "Hour of day"], ["0", fmt(10 ** (cap / 2) - 1), "≥ " + fmt(10 ** cap - 1)], true, [0.13], ["claude", "codex", "ollama"], true, s.rows.filter((r) => r.a === "codex").length, [0.015, 0.13]]);
  });
  await check("3.5 colours: one agent gives the topic groups' colours and legend; a long agent name is cut at 11 characters; at 400px the axis names are tilted", async () => {
    const p = await slide("craft"), s = (await real(p)).snapshot, out = [];
    await fake(p, (g) => { g.snapshot.agents = ["claude"]; g.snapshot.rows.forEach((r) => { r.a = "claude"; }); return g; }); await p.reload(); await ready(p); await p.locator(SLIDE.craft).first().waitFor();
    out.push(await words(p, "[data-card=pcp] svg > g:last-child text").then((t) => same(t, s.clusters.map((c, i) => c.terms[0] || `group ${i + 1}`))));
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.agents = ["averyveryverylongagent", "codex"]; g.snapshot.rows.forEach((r) => { if (r.a === "claude") r.a = "averyveryverylongagent"; }); return g; }); await p.reload(); await ready(p); await p.locator(SLIDE.craft).first().waitFor();
    out.push(await words(p, "[data-card=pcp] svg > g:last-child text"));
    const n = await slide("craft", "#/gallery/craft", { viewport: { width: 400, height: 850 } });
    out.push(await n.locator("[data-card=pcp] [data-axis] > text:first-of-type").evaluateAll((t) => t.every((e) => /rotate\(-35\)/.test(e.getAttribute("transform")))));
    return same(out, [true, ["averyveryv…", "codex"], true]);
  });
  await check("3.6 a drag on an axis keeps the prompts in that range (chip 'N prompts by style'); two axes combine; a click on an axis clears it; clearing the last clears the selection; another chart's selection is left alone and takes the brushes away", async () => {
    const p = await slide("craft"), s = (await real(p)).snapshot, { at } = ch(s), out = [];
    const svg = await p.locator("[data-card=pcp] svg").first().boundingBox(), axisX = async (k) => { const b = await p.locator(`[data-card=pcp] [data-axis=${k}] rect`).first().boundingBox(); return b.x + b.width / 2; };
    const y = (f) => svg.y + 66 + f * (396 - 66), X = await axisX("ch");
    const up = s.rows.map((r) => 1 - at(r)).sort((a, b) => a - b), i = up.findIndex((v, k) => k >= 20 && v < up[k + 1]), cut = (up[i] + up[i + 1]) / 2;   // a range that keeps some of the prompts and not all
    await drag(p, [X, y(0)], [X, y(cut)]); await chip(p, "sel").waitFor();
    const want = s.rows.filter((r) => 1 - at(r) <= cut).length;
    out.push(await text(p, "[data-clear=sel]") === `${want} ${want === 1 ? "prompt" : "prompts"} by style`, await p.locator("[data-card=pcp] [data-chosen]").count(), (await opacities(p, "[data-card=pcp] path[data-line]")).length);
    const X2 = await axisX("ln"); await drag(p, [X2, y(0)], [X2, y(0.6)]); await p.waitForFunction(() => document.querySelectorAll("[data-card=pcp] [data-chosen]").length === 2);
    const both = Number((await text(p, "[data-clear=sel]")).split(" ")[0]);
    out.push(both <= want, await p.locator("[data-card=pcp] [data-chosen]").count());
    await p.mouse.click(X2, y(0.8)); await p.waitForFunction(() => document.querySelectorAll("[data-card=pcp] [data-chosen]").length === 1);
    out.push(await p.locator("[data-card=pcp] [data-chosen]").count());
    await p.mouse.click(X, y(0.9)); await none(p, "sel");
    out.push(await p.locator("[data-card=pcp] [data-chosen]").count(), await opacities(p, "[data-card=pcp] path[data-line]"));
    await to(p, "repeats"); await show(p, "repeats"); await p.locator("[data-select='0']").click(); await chip(p, "sel").waitFor(); await to(p, "craft");
    await p.mouse.click(X, y(0.5)); await wait(150);
    out.push(await chip(p, "sel").count());
    await drag(p, [X, y(0)], [X, y(0.5)]); await p.waitForFunction(() => document.querySelectorAll("[data-card=pcp] [data-chosen]").length === 1);
    await to(p, "repeats"); await show(p, "repeats"); await p.locator("[data-select='1']").click(); await to(p, "craft");
    out.push(await p.locator("[data-card=pcp] [data-chosen]").count());
    return same(out, [true, 1, 2, true, 2, 1, 0, [0.13], 1, 0]);
  });
  await check("3.7 the matrix: a 4 x 4 square, a curve on each diagonal cell, dots for the prompts that pass the filters; a narrow card is shorter", async () => {
    const p = await slide("craft"), s = (await real(p)).snapshot, out = [];
    await show(p, "corr");
    out.push(await p.locator("[data-card=corr] [data-cell]").count(), await p.locator("[data-card=corr] [data-cell] path").count(), await p.locator("[data-card=corr] [data-cell] circle").count() === 12 * s.n);
    out.push(await words(p, "[data-card=corr] [data-cell] text"));
    await p.getByRole("button", { name: "codex", exact: true }).click(); const k = s.rows.filter((r) => r.a === "codex").length;
    await p.waitForFunction((n) => document.querySelectorAll("[data-card=corr] [data-cell] circle").length === n, 12 * k); out.push(true);
    const n = await slide("craft", "#/gallery/craft", { viewport: { width: 400, height: 850 } }); await show(n, "corr");
    out.push(await n.locator("[data-card=corr] svg").evaluate((e) => +e.getAttribute("height") < 430 && +e.getAttribute("height") === +e.getAttribute("width")));
    return same(out, [16, 4, true, ["Characters", "Lines", "Questions", "Hour of day"], true, true]);
  });
  await check("3.7 the dots are at most 500, evenly spread (every n-th), and the picture does not change between redraws", async () => {
    const p = await slide("craft"), out = [];
    const n = (await real(p)).snapshot.rows.length * 18;   // however many prompts the other checks have left on the server
    await fake(p, (g) => { const rows = []; for (let k = 0; k < 18; k++) for (const r of g.snapshot.rows) rows.push({ ...r, id: r.id + "-" + k }); rows.forEach((r, i) => { r.i = i; }); g.snapshot.rows = rows; g.snapshot.n = rows.length; return g; });
    await p.reload(); await ready(p); await p.locator(SLIDE.craft).first().waitFor(); await show(p, "corr");
    const dots = () => p.locator("[data-card=corr] [data-cell=ch-ln] circle").evaluateAll((c) => c.map((e) => e.getAttribute("cx") + "," + e.getAttribute("cy")));
    const a = await dots(); await p.getByRole("button", { name: "codex", exact: true }).click(); await p.getByRole("button", { name: "codex", exact: true }).click(); await wait(300);
    out.push(a.length, a.length <= 500, same(await dots(), a) === true);
    return same(out, [Math.ceil(n / Math.ceil(n / 500)), true, true]);
  });

  /** A prompt of the panel to work on: the first row's id, its title, and its tags as the server has them. */
  const subject = async (p) => { const id = await p.locator("[aria-label=Prompts] li").first().getAttribute("data-row"), t = await (await p.context().request.get(API + "prompts/" + encodeURIComponent(id))).json(); return { id, tags: t.meta.tags, title: t.title || t.text.slice(0, 40) }; };
  const tagsOf = async (p, id) => (await (await p.context().request.get(API + "prompts/" + encodeURIComponent(id))).json()).meta.tags;
  const put = (p, path, method, data) => p.context().request.fetch(API + path, { method, data, headers: { Origin: ORIGIN } });
  const studioNow = async (p) => (await (await p.context().request.get(API + "studio?page_size=100")).json());
  /** Put the Studio list back as it was: every copy made since is deleted and taken out of the Trash. */
  const undoCopies = async (p, before) => { for (const it of (await studioNow(p)).items) if (!before.includes(it.id)) { await put(p, "studio/" + encodeURIComponent(it.id), "DELETE"); await put(p, "trash/" + encodeURIComponent(it.id), "DELETE"); } };
  const rebuilds = async (p) => { const n = { v: 0 }; await p.route(/\/api\/gallery\/rebuild$/, (r) => { n.v++; r.continue(); }); return n; };

  await check("3.8 the panel's rows: Open, Tag and Promote, each with a title that says what it does; a title with markup stays text", async () => {
    const p = await slide("repeats"), out = [];
    out.push(await p.locator("[aria-label=Prompts] li").first().evaluate((li) => [...li.querySelectorAll("a, button")].map((b) => [b.textContent, b.title])));
    await fake(p, (g) => { g.snapshot.rows.at(-1).title = "<img src=x onerror=alert(1)>"; return g; }); await p.reload(); await ready(p);
    out.push(await p.locator("[aria-label=Prompts] li img").count(), await p.locator("[aria-label=Prompts] li").first().innerText().then((t) => t.includes("<img src=x onerror=alert(1)>")));
    return same(out, [[["Open", ""], ["Tag", "Edit this prompt's tags"], ["Promote", "Save a copy as a reusable prompt in Prompt Studio"]], 0, true]);
  });
  await check("3.9 S7-R11 S7-R13 Tag: the dialog has the title and the tags; Save writes them (PATCH), says so, and the snapshot is asked for once; no tags says 'Tags removed.'; Cancel changes nothing; a refused save keeps the dialog and what was typed, with the reason; the tags are put back", () => noisy(async () => {
    const p = await slide("repeats"), t = await subject(p), n = await rebuilds(p), out = [];
    const open = async () => { await p.locator(`[data-tag='${t.id}']`).click(); return p.getByRole("dialog", { name: "Tags" }); };
    try {
      let d = await open();
      out.push(await d.locator("p").first().innerText().then((x) => x.length > 0), await d.getByLabel("Tags (separated by commas; remove one to take it off this prompt)").inputValue(), await d.getByPlaceholder("Add tags, separated by commas").count());
      await d.getByRole("button", { name: "Cancel" }).click(); await d.waitFor({ state: "hidden" }); out.push(same(await tagsOf(p, t.id), t.tags) === true, n.v);
      d = await open(); await d.getByRole("textbox").fill("zz-try, zz-two, zz-try"); await d.getByRole("button", { name: "Save tags" }).click(); await d.waitFor({ state: "hidden" });
      await says(p, "Tags saved: zz-try, zz-two."); await after(); out.push(await tagsOf(p, t.id), n.v);
      d = await open(); out.push(await d.getByRole("textbox").inputValue()); await d.getByRole("textbox").fill(""); await d.getByRole("button", { name: "Save tags" }).click(); await d.waitFor({ state: "hidden" });
      await says(p, "Tags removed."); await after(); out.push(await tagsOf(p, t.id), n.v);
      await p.route(/\/api\/prompts\/[^/]+$/, (r) => r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "disk is full" } }) : r.continue());
      d = await open(); await d.getByRole("textbox").fill("kept, typed"); await d.getByRole("button", { name: "Save tags" }).click(); await d.getByRole("alert").getByText("Could not save the tags. The server said: disk is full").waitFor();
      await after(); out.push(await d.isVisible(), await d.getByRole("textbox").inputValue(), n.v); await d.getByRole("button", { name: "Cancel" }).click(); await d.waitFor({ state: "hidden" });
    } finally { await p.unroute(/\/api\/prompts\/[^/]+$/); await put(p, "prompts/" + encodeURIComponent(t.id), "PATCH", { tags: t.tags }); }
    out.push(await tagsOf(p, t.id));
    return same(out, [true, t.tags.join(", "), 1, true, 0, ["zz-try", "zz-two"], 1, "zz-try, zz-two", [], 2, true, "kept, typed", 2, t.tags]);
  }));
  await check("3.10 R11 Promote asks first, saves a copy in Studio (the Library prompt does not change) and offers Open in Studio; a second Promote asks 'already saved'; a refused save says why; the copies are taken away", () => noisy(async () => {
    const p = await slide("repeats"), t = await subject(p), before = (await studioNow(p)).items.map((i) => i.id), n = await rebuilds(p), out = [];
    const lib = async () => JSON.stringify((await (await p.context().request.get(API + "prompts/" + encodeURIComponent(t.id))).json()));
    const was = await lib();
    try {
      await p.locator(`[data-promote='${t.id}']`).click(); let q = p.getByRole("alertdialog");
      out.push(await q.innerText().then((x) => x.replace(/\s+/g, " ")));
      await q.getByRole("button", { name: "Cancel" }).click(); await q.waitFor({ state: "hidden" }); out.push((await studioNow(p)).matched === before.length);
      await p.locator(`[data-promote='${t.id}']`).click(); await q.getByRole("button", { name: "Save copy" }).click(); await q.waitFor({ state: "hidden" });
      await says(p, "Saved to Prompt Studio."); await after(); out.push(await toast(p).getByRole("button", { name: "Open in Studio" }).count(), (await studioNow(p)).matched === before.length + 1, n.v);
      await wait(2500);
      await p.locator(`[data-promote='${t.id}']`).click(); await q.getByRole("button", { name: "Save copy" }).click(); await q.getByText(/^This prompt was already saved there as “.+”\. Save another copy\?$/).waitFor();
      out.push(await q.getByRole("heading").innerText()); await q.getByRole("button", { name: "Cancel" }).click(); await q.waitFor({ state: "hidden" });
      await p.route(/\/api\/studio$/, (r) => r.request().method() === "POST" ? r.fulfill({ status: 500, json: { detail: "nope" } }) : r.continue());
      await p.locator(`[data-promote='${t.id}']`).click(); await q.getByRole("button", { name: "Save copy" }).click(); await q.getByRole("button", { name: "Save another copy" }).click();
      await says(p, "Could not save to Prompt Studio. The server said: nope");
    } finally { await p.unroute(/\/api\/studio$/); await undoCopies(p, before); }
    out.push((await studioNow(p)).matched === before.length, await lib() === was, await (await p.context().request.get(API + "trash/count")).json());
    return same(out, ["Save as reusable prompt A copy of this prompt is saved in Prompt Studio, with a link back. The Library prompt does not change. Cancel Save copy", true, 1, true, 1, "Already in Prompt Studio", true, true, { count: 0 }]);
  }));
  await check("3.11 S7-R10 Promote as template is one dialog: the group's prompts newest first (the newest chosen), a name, Save copy; the copy has the tag 'template' and the name; Cancel saves nothing; 'already saved' can still follow", () => noisy(async () => {
    const p = await slide("repeats"), s = (await real(p)).snapshot, g = s.repeats[0], before = (await studioNow(p)).items.map((i) => i.id), out = [];
    const members = g.ids.map((i) => s.rows[i]).sort((a, b) => b.t - a.t), opt = (r) => `${day(r.t)} · ${r.s.slice(0, 80)}`;
    try {
      await show(p, "repeats"); await p.locator("[data-template='0']").click(); const d = p.getByRole("dialog", { name: "Promote as template" });
      out.push(await d.locator("p").first().innerText(), await d.getByRole("combobox", { name: "Prompt to copy" }).innerText());
      await d.getByRole("combobox", { name: "Prompt to copy" }).click(); await p.getByRole("option").first().waitFor(); out.push(await p.getByRole("option").allInnerTexts().then((o) => same(o, members.map(opt))));
      await p.getByRole("option").nth(2).click(); await d.getByRole("button", { name: "Cancel" }).click(); await d.waitFor({ state: "hidden" }); out.push((await studioNow(p)).matched === before.length);
      await p.locator("[data-template='0']").click(); await d.getByRole("combobox", { name: "Prompt to copy" }).click(); await p.getByRole("option").nth(1).click();
      await d.getByLabel("Name (optional)").fill("zz-template-try"); await d.getByRole("button", { name: "Save copy" }).click(); await d.waitFor({ state: "hidden" });
      await says(p, "Saved to Prompt Studio."); out.push(await p.getByRole("alertdialog").count());
      const made = (await studioNow(p)).items.find((i) => !before.includes(i.id)), one = await (await p.context().request.get(API + "studio/" + encodeURIComponent(made.id))).json();
      out.push(made.title, one.meta.tags);
      await wait(2500); await p.locator("[data-template='0']").click(); await d.getByRole("button", { name: "Save copy" }).click(); await p.getByRole("alertdialog").getByRole("heading", { name: "Already in Prompt Studio" }).waitFor();
      await p.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click(); out.push(true);
    } finally { await undoCopies(p, before); }
    return same(out, [`${g.n} prompts say nearly the same thing. Pick the one to keep as your template; the others stay in the Library.`, opt(members[0]), true, true, 0, "zz-template-try", ["template"], true]);
  }));
  await check("3.4 3.12 the bulk row opens the same dialog; after a save the snapshot is asked for once and the new one drops the selection", () => noisy(async () => {
    const p = await slide("repeats"), n = await rebuilds(p), out = [];
    await show(p, "repeats"); await p.locator("[data-select='0']").click(); await chip(p, "sel").waitFor();
    await p.locator("[data-bulk]").click(); out.push(await p.getByRole("dialog", { name: "Promote as template" }).count()); await p.getByRole("button", { name: "Cancel" }).click();
    const row = await p.locator("[aria-label=Prompts] li").first().getAttribute("data-row"); await p.locator(`[data-tag='${row}']`).click();
    const was = await tagsOf(p, row);
    try {
      const d = p.getByRole("dialog", { name: "Tags" }); await d.getByRole("textbox").fill("zz-rebuild"); await d.getByRole("button", { name: "Save tags" }).click();
      await none(p, "sel"); await after(); out.push(n.v, await p.locator("[data-bulk]").count());
    } finally { await put(p, "prompts/" + encodeURIComponent(row), "PATCH", { tags: was }); }
    return same(out, [1, 1, 0]);
  }));

  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) for (const id of ["repeats", "craft"]) await check(`3.13 the look of ${id} at ${width} x ${height}, ${colorScheme}: chart text 12px, no text under 12px, no sideways scroll, the tooltip inside the window`, async () => {
    const p = await slide(id, "#/gallery/" + id, { viewport: { width, height }, colorScheme });
    const r = await p.evaluate((i) => { const main = document.querySelector("main"), cards = [...document.querySelectorAll(`[data-slide=${i}] [data-card] svg text`)];
      const small = [...main.querySelectorAll("*")].filter((e) => e.closest("[data-slide]:not([data-on=true])") == null && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return [[...new Set(cards.map((t) => getComputedStyle(t).fontSize))].sort(), small, main.scrollWidth <= main.clientWidth]; }, id);
    let tip = true;
    if (id === "repeats") { await show(p, "repeats"); const b = await p.locator("[data-card=repeats] circle[data-point]").first().boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); const t = await p.locator("[data-chart-tip]").boundingBox(); tip = t.x >= 0 && t.y >= 0 && t.x + t.width <= width && t.y + t.height <= height; }
    return same([...r, tip], [["12px"], 0, true, true]);
  });
}
