// The Gallery, stage 7 step 2: Vocabulary and Structure. The numbers are the lines of the agreed list (react-stage7-checklist.md, section A, and
// react-stage7-step2-brief.md, section 4); S7-R6, R8 and R9 are its repairs. Loaded at the end of gallery.mjs (Q6), on the same throwaway server
// (--library, about 70 prompts), real build. Faked answers of the server are made in the browser with route(); nothing leaves the computer.
import { check, same, signedIn, window_ } from "./setup.mjs";

export async function wordsChecks({ APP, open, ready, fake, real, text, bar, drag, first }) {
  const API = APP + "api/";
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const SLIDE = { vocabulary: "[data-card=cloud] text[data-word]", structure: "[data-card=map] circle[data-row]" };
  /** To a slide, by the address, once its first chart is drawn. */
  const to = async (p, id, drawn = true) => {
    await p.evaluate((h) => { location.hash = h; }, "#/gallery/" + id);
    await p.waitForFunction((i) => document.querySelector("[data-dot][aria-current]")?.dataset.dot === i, id);
    if (drawn) await p.locator(SLIDE[id]).first().waitFor();
  };
  /** A card on screen: the slide scrolls inside the page, so what is below the fold cannot be hovered or clicked until it is brought up. */
  const show = async (p, card) => { await p.locator(`[data-card=${card}]`).scrollIntoViewIfNeeded(); await wait(300); };   // a scroll that is still arriving takes a tooltip away
  const pressed = (p, agent) => p.getByRole("button", { name: agent, exact: true }).and(p.locator("[aria-pressed=true]")).waitFor();
  /** A dot of the map that nothing lies on top of: its row number. Dots crowd, and a hover or a click goes to the one on top. */
  const loneDot = (p) => p.locator("[data-card=map] circle[data-row]").evaluateAll((d) => { for (const e of d) { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (document.elementFromPoint(x, y) === e) return +e.dataset.row; } return -1; });
  const slide = async (id, hash = "#/gallery/" + id, options = {}) => { const p = await open(hash, options); await ready(p); await p.locator(SLIDE[id]).first().waitFor(); return p; };
  const chip = (p, what) => p.locator(`[data-clear=${what}]`);
  const none = (p, what) => p.waitForFunction((w) => !document.querySelector(`[data-clear=${w}]`), what);
  const tipText = (p) => text(p, "[data-chart-tip]");
  const words = (p) => p.locator("[data-card=cloud] text[data-word]");
  const wordInfo = (p) => words(p).evaluateAll((t) => t.map((e) => ({ w: e.dataset.word, x: e.getAttribute("x"), y: e.getAttribute("y"), size: parseFloat(e.style.fontSize), op: +e.style.opacity, family: getComputedStyle(e).fontFamily, line: e.style.textDecoration })));
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  /** The point halfway along an arc, on the page: where a click or a hover really hits it. */
  const arcMiddle = (path) => path.evaluate((e) => { const pt = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return { x: m.a * pt.x + m.c * pt.y + m.e, y: m.b * pt.x + m.d * pt.y + m.f }; });
  const count = (p, s, agent) => p.getByText(`${s.rows.filter((r) => r.a === agent).length} of ${s.n} prompts`, { exact: true }).waitFor();
  const lit = (p) => p.locator("[data-card=net] line").evaluateAll((l) => [...new Set(l.map((e) => e.style.opacity))].sort());

  await check("2.1 the cloud: every word, 13 to 46px in Figtree, none fading with no filter; an agent filter changes only the opacity, never the place; the empty sentence", async () => {
    const p = await slide("vocabulary"), s = (await real(p)).snapshot, out = [];
    const a = await wordInfo(p);
    out.push(a.length === s.terms.length, a.every((x) => x.size >= 13 && x.size <= 46.01), /^Figtree/.test(a[0].family), a.every((x) => x.op === 1), a.every((x) => x.line === "none"));
    await p.getByRole("button", { name: "claude", exact: true }).click(); await count(p, s, "claude");
    const b = await wordInfo(p);
    out.push(JSON.stringify(b.map((x) => [x.w, x.x, x.y, x.size])) === JSON.stringify(a.map((x) => [x.w, x.x, x.y, x.size])), b.some((x) => x.op < 1), b.every((x) => x.op >= 0.18 && x.op <= 1));
    await fake(p, (g) => { g.snapshot.terms = []; g.snapshot.network = { nodes: [], edges: [] }; g.snapshot.bigrams = []; return g; }); await p.reload(); await p.getByText("Not enough different words yet.").waitFor();
    out.push(await text(p, "[data-card=net]"), await text(p, "[data-card=arcs]"));
    return same(out, [true, true, true, true, true, true, true, true,
      "Words that go together Words joined by a line often appear in the same prompt. Click a word to filter by it. Not enough words that appear together yet.",
      "Phrases you repeat An arc joins two words you keep writing next to each other; thicker means more often. Click an arc. No two-word phrase shows up often enough yet."]);
  });
  await check("2.1 2.4 click a word: the word chip, the word underlined at 1, the others 0.22, the panel follows; a faded word still has its tooltip; click again and the chip clear it", async () => {
    const p = await slide("vocabulary"), s = (await real(p)).snapshot, out = [];
    const top = s.terms[0];
    const one = words(p).filter({ hasText: new RegExp(`^${top.w}$`) });
    await p.mouse.move(0, 0); await one.hover(); out.push(await tipText(p));
    await one.click(); await chip(p, "word").waitFor();
    out.push(await text(p, "[data-clear=word]"), await text(p, "[aria-label='Selected prompts'] h2"), await p.getByText(`${top.df} of ${s.n} prompts`, { exact: true }).count());
    const a = await wordInfo(p);
    out.push(a.filter((x) => x.op === 1).map((x) => x.w), a.filter((x) => x.line === "underline").map((x) => x.w), a.filter((x) => x.op === 0.22).length === a.length - 1);
    const faded = s.terms[5]; await words(p).filter({ hasText: new RegExp(`^${faded.w}$`) }).hover(); out.push(await tipText(p));
    await one.click(); await none(p, "word"); out.push((await wordInfo(p)).every((x) => x.op === 1));
    return same(out, [`${top.w} in ${plural(top.df, "prompt")} · click to filter`, "word: " + top.w, `${top.df} prompts match`, 1, [top.w], [top.w], true, `${faded.w} in ${plural(faded.df, "prompt")} · click to filter`, true]);
  });
  await check("2.2 the network: a node for each word and a line for each pair, labels on the biggest, tooltips; a click lights the links of that word; nothing moves when a filter changes; the empty sentence", async () => {
    const p = await slide("vocabulary"), s = (await real(p)).snapshot, out = [], net = s.network;
    await p.locator("[data-card=net] circle").first().waitFor();
    const where = () => p.locator("[data-card=net] svg g[data-word]").evaluateAll((g) => g.map((e) => e.getAttribute("transform")));
    const placed = await where();
    out.push(await p.locator("[data-card=net] circle").count() === net.nodes.length, await p.locator("[data-card=net] line").count() === net.edges.length, await p.locator("[data-card=net] svg text").count() === Math.min(24, net.nodes.length), await lit(p));
    const name = net.edges[0].a, node = p.locator(`[data-card=net] g[data-word="${name}"]`), df = net.nodes.find((n) => n.w === name).df;
    await node.locator("circle").hover({ force: true }); out.push(await tipText(p));
    const e = net.edges[0], line = p.locator("[data-card=net] line").first(), box = await line.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); out.push(await tipText(p));
    await node.locator("circle").click({ force: true }); await chip(p, "word").waitFor();
    out.push(await text(p, "[data-clear=word]"), await lit(p));
    await p.getByRole("button", { name: "claude", exact: true }).click(); await pressed(p, "claude");
    out.push((await where()).join() === placed.join());
    await node.locator("circle").click({ force: true }); await none(p, "word");
    out.push(await lit(p));
    await fake(p, (g) => { g.snapshot.network = { nodes: [], edges: [] }; return g; }); await p.reload(); await p.getByText("Not enough words that appear together yet.").waitFor();
    return same(out, [true, true, true, ["0.5"], `${name} in ${plural(df, "prompt")} · click to filter`, `${e.a} + ${e.b} together in ${plural(e.n, "prompt")}`, "word: " + name, ["0.08", "0.95"], true, ["0.5"]]);
  });
  await check("2.3 the arcs: an arc for each of the top 22 phrases; a click selects the prompts with that phrase (chip, panel, the other arcs 0.12); a second click clears; the tooltip", async () => {
    const p = await slide("vocabulary"), s = (await real(p)).snapshot, out = [], top = s.bigrams.slice(0, 22), arcs = p.locator("[data-card=arcs] path[data-phrase]");
    await arcs.first().waitFor();
    out.push(await arcs.count() === top.length, await arcs.evaluateAll((a) => [...new Set(a.map((e) => e.style.opacity))]));
    const b = top[0]; await show(p, "arcs"); const at = await arcMiddle(arcs.first());
    await p.mouse.move(at.x, at.y); out.push(await tipText(p));
    await p.mouse.click(at.x, at.y); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await text(p, "[aria-label='Selected prompts'] h2"), await arcs.evaluateAll((a) => a.map((e) => e.style.opacity).filter((o) => o === "0.12").length === a.length - 1));
    await p.mouse.click(at.x, at.y); await none(p, "sel"); out.push(await arcs.evaluateAll((a) => [...new Set(a.map((e) => e.style.opacity))]));
    await p.mouse.click(at.x, at.y); await chip(p, "sel").waitFor(); await chip(p, "sel").click(); await none(p, "sel");
    await fake(p, (g) => { g.snapshot.bigrams = []; return g; }); await p.reload(); await p.getByText("No two-word phrase shows up often enough yet.").waitFor();
    return same(out, [true, ["0.75"], `${b.a} ${b.b} in ${plural(b.n, "prompt")} · click to select them`, `“${b.a} ${b.b}”`, `${b.n} prompts match`, true, ["0.75"]]);
  });
  await check("2.4 a new snapshot drops a word that is gone and every selection, and keeps the filters that are still good", async () => {
    const p = await slide("vocabulary"), s = (await real(p)).snapshot, gone = s.terms[0].w, arc = await p.locator("[data-card=arcs] path[data-phrase]").first().getAttribute("data-phrase");
    await words(p).filter({ hasText: new RegExp(`^${gone}$`) }).click(); await chip(p, "word").waitFor();
    await show(p, "arcs"); const at = await arcMiddle(p.locator("[data-card=arcs] path[data-phrase]").first()); await p.mouse.click(at.x, at.y); await chip(p, "sel").waitFor();
    await p.getByRole("button", { name: "codex", exact: true }).click();
    const before = await bar(p);
    await fake(p, (g) => { g.status.built_at += 1; g.snapshot.terms = g.snapshot.terms.filter((t) => t.w !== gone); return g; });
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { location.hash = "#/gallery/vocabulary"; }); await p.getByRole("region", { name: "Filters" }).waitFor();
    await p.locator("[data-card=cloud] text").first().waitFor();
    return same([before.includes(`word: ${gone}`), before.includes(`“${arc}”`), await chip(p, "word").count(), await chip(p, "sel").count(), await p.getByRole("button", { name: "codex", exact: true }).getAttribute("aria-pressed")], [true, true, 0, 0, "true"]);
  });
  await check("2.5 the notice on Structure: no model, a model set but too few embeddings, none with embeddings, none under 50 prompts or on another slide", async () => {
    const p = await slide("structure"), out = [];
    out.push(await text(p, "[data-notice]"), await p.locator("[data-notice] a").getAttribute("href"));
    await to(p, "vocabulary"); out.push(await p.locator("[data-notice]").count());
    await fake(p, (g) => { g.status.model = "nomic-embed-text"; return g; }); await p.reload(); await to(p, "structure");
    out.push(await text(p, "[data-notice]"), await p.locator("[data-notice] a").count());
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.method = "embeddings"; return g; }); await p.reload(); await to(p, "structure"); out.push(await p.locator("[data-notice]").count());
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot = first(g, 20); return g; }); await p.reload(); await to(p, "structure", false); await p.locator("[data-card=map] .hint").waitFor(); out.push(await p.locator("[data-notice]").count());
    return same(out, ["Grouped by words, not meaning, because no embedding model is set. Choose one in Settings > Knowledge.", "#/settings/knowledge", 0,
      "Grouped by words, not meaning: the stored embeddings do not cover enough of your prompts yet (indexing may still be running).", 0, 0, 0]);
  });
  await check("2.6 the map: a dot for each prompt with a place and rings; a dot outside the filters is at 7%; the tooltip; a click on a dot; Topic | Agent recolours and survives a filter and Clear all", async () => {
    const p = await slide("structure"), s = (await real(p)).snapshot, out = [], placed = s.rows.filter((r) => r.x != null), dots = p.locator("[data-card=map] circle[data-row]");
    out.push(await dots.count() === placed.length, (await p.locator("[data-card=map] svg path").count()) > 3, await dots.evaluateAll((d) => [...new Set(d.map((e) => e.style.opacity))]));
    const colours = () => dots.evaluateAll((d) => new Set(d.map((e) => e.style.fill)).size);
    const topic = await colours();
    await p.getByRole("button", { name: "Agent", exact: true }).click(); const agent = await colours();
    out.push(topic > agent, agent === s.agents.length);
    await p.getByRole("button", { name: "claude", exact: true }).click(); await count(p, s, "claude");
    const claude = placed.filter((r) => r.a === "claude").length;
    out.push(await dots.evaluateAll((d, n) => d.filter((e) => e.style.opacity === "0.85").length === n && d.filter((e) => e.style.opacity === "0.07").length === d.length - n, claude), await p.getByRole("button", { name: "Agent", exact: true }).getAttribute("aria-pressed"));
    await p.getByRole("button", { name: "Clear all" }).click(); await p.getByRole("button", { name: "Clear all" }).waitFor({ state: "hidden" });
    out.push(await p.getByRole("button", { name: "Agent", exact: true }).getAttribute("aria-pressed"));
    const id = await loneDot(p), dot = p.locator(`[data-card=map] circle[data-row="${id}"]`), r = s.rows.find((x) => x.i === id);
    await dot.hover(); const tip = await tipText(p);
    out.push(tip.startsWith(r.s.slice(0, 120).replace(/\s+/g, " ").trim().slice(0, 40)), new RegExp(`${r.a} · [A-Z][a-z]{2} \\d+, \\d{4}$`).test(tip));
    await dot.click(); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await dot.getAttribute("r"), await text(p, "[aria-label='Selected prompts'] h2"));
    return same(out, [true, true, ["0.85"], true, true, true, "true", "true", true, true, "1 prompt from the map", "6", "1 prompt match"]);
  });
  await check("2.6 the box: a drag (also from a dot) selects the prompts inside it, the box stays drawn through Topic | Agent and a filter, a click on empty space clears it; a selection of another chart is left alone", async () => {
    const p = await slide("structure"), s = (await real(p)).snapshot, out = [], svg = p.locator("[data-card=map] svg"), b = await svg.boundingBox(), W = +(await svg.getAttribute("width")), H = +(await svg.getAttribute("height"));
    const x0 = 20, y0 = 20, x1 = W * 0.75, y1 = H * 0.75, px = (v) => 14 + v * (W - 28), py = (v) => H - 14 - v * (H - 28);
    const inside = s.rows.filter((r) => r.x != null && px(r.x) >= x0 && px(r.x) <= x1 && py(r.y) >= y0 && py(r.y) <= y1).length;
    if (!inside) throw new Error("no prompt in the box");
    await drag(p, [b.x + x0, b.y + y0], [b.x + x1, b.y + y1]); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await p.locator("[data-card=map] [data-chosen]").count());
    await p.getByRole("button", { name: "Agent", exact: true }).click(); out.push(await p.locator("[data-card=map] [data-chosen]").count(), await text(p, "[data-clear=sel]"));
    await p.getByRole("button", { name: "codex", exact: true }).click(); await pressed(p, "codex"); out.push(await p.locator("[data-card=map] [data-chosen]").count());
    await p.getByRole("button", { name: "codex", exact: true }).click();
    await p.mouse.click(b.x + W - 6, b.y + H - 6); await none(p, "sel"); out.push(await p.locator("[data-card=map] [data-chosen]").count());
    await drag(p, [b.x + 4, b.y + 4], [b.x + 8, b.y + 8]); out.push(await chip(p, "sel").count());   // a box with nothing in it selects nothing
    // a selection of the arcs is not the map's: a click on empty space of the map leaves it
    await to(p, "vocabulary"); await show(p, "arcs"); const at = await arcMiddle(p.locator("[data-card=arcs] path[data-phrase]").first()); await p.mouse.click(at.x, at.y); await chip(p, "sel").waitFor(); const label = await text(p, "[data-clear=sel]");
    await to(p, "structure"); const b2 = await svg.boundingBox(); await p.mouse.click(b2.x + W - 6, b2.y + H - 6); await wait(200);
    out.push(await text(p, "[data-clear=sel]") === label);
    return same(out, [`${inside === 1 ? "1 prompt" : inside + " prompts"} from the map`, 1, 1, `${inside === 1 ? "1 prompt" : inside + " prompts"} from the map`, 1, 0, 0, true]);
  });
  await check("2.6 the names of the groups sit inside the card at 12px; no place on the map says so; a map of fewer than 50 says how many it needs", async () => {
    const p = await slide("structure"), s = (await real(p)).snapshot, out = [];
    out.push(await p.locator("[data-card=map] svg text").evaluateAll((t, w) => t.map((e) => { const b = e.getBBox(); return [getComputedStyle(e).fontSize, b.x >= 0 && b.x + b.width <= w]; }), +(await p.locator("[data-card=map] svg").getAttribute("width"))).then((r) => [r.length > 0 && r.length <= s.clusters.length, r.every((x) => x[0] === "12px" && x[1])]));
    await fake(p, (g) => { g.snapshot.rows.forEach((r) => { r.x = null; r.y = null; }); return g; }); await p.reload(); await p.getByText("The map needs stored embeddings or enough different words; there is nothing to place yet.").waitFor();
    return same(out, [[true, true]]);
  });
  await check("2.7 S7-R8 the bubbles: a group for each cluster holding its words; click focuses a group (chip, the others 0.3), again clears; a word is written only where 12px text fits, and the rest keep it in the tooltip", async () => {
    const p = await slide("structure"), s = (await real(p)).snapshot, out = [], all = s.clusters.reduce((a, c) => a + c.terms.length, 0), circles = p.locator("[data-card=pack] circle");
    out.push(await circles.count() === s.clusters.length + all);
    const fits = () => p.locator("[data-card=pack] svg text").evaluateAll((t) => t.map((e) => [getComputedStyle(e).fontSize, e.getBBox().width <= 2 * +e.parentNode.querySelector("circle").getAttribute("r") - 2]));
    const f = await fits(); out.push(f.length > 0 && f.length < all, f.every((x) => x[0] === "12px" && x[1]));
    const g = s.clusters[2], big = p.locator(`[data-card=pack] circle[data-depth="1"][data-group="${g.id}"]`);
    await big.hover({ position: { x: (await big.boundingBox()).width / 2, y: 2 } }); out.push(await tipText(p));
    const word = p.locator(`[data-card=pack] circle[data-depth="2"][data-group="${g.id}"]`).first(); await word.hover({ force: true }); out.push(new RegExp(`^\\S+ in \\d+ prompts? of this group$`).test(await tipText(p)));
    await big.click({ position: { x: (await big.boundingBox()).width / 2, y: 2 } }); await chip(p, "cluster").waitFor();
    out.push(await text(p, "[data-clear=cluster]"), await circles.evaluateAll((c) => [...new Set(c.map((e) => e.style.opacity))].sort()));
    await big.click({ position: { x: (await big.boundingBox()).width / 2, y: 2 } }); await none(p, "cluster"); out.push(await circles.evaluateAll((c) => [...new Set(c.map((e) => e.style.opacity))]));
    await fake(p, (g2) => { g2.snapshot.clusters = []; return g2; }); await p.reload(); await p.getByText("No topic groups yet.").waitFor();
    return same(out, [true, true, true, `${g.label} ${plural(g.n, "prompt")} · click to focus`, true, g.label, ["0.3", "1"], ["1"]]);
  });
  await check("2.8 S7-R6 S7-R9 the tree: a leaf for each group, click focuses it and its dot is the only part that dims (the name stays at full strength); one group says so in words", async () => {
    const p = await slide("structure"), s = (await real(p)).snapshot, out = [], leaves = p.locator("[data-card=dendro] g[data-group]");
    out.push(await leaves.count() === s.clusters.length);
    await show(p, "dendro"); const c = s.clusters[1], leaf = p.locator(`[data-card=dendro] g[data-group="${c.id}"]`);
    await leaf.locator("circle").hover(); out.push(await tipText(p));
    await leaf.locator("circle").click(); await chip(p, "cluster").waitFor();
    out.push(await text(p, "[data-clear=cluster]"), await p.locator("[data-card=dendro] circle").evaluateAll((d) => d.map((e) => e.style.opacity).filter((o) => o === "0.3").length), await p.locator("[data-card=dendro] text").evaluateAll((t) => [...new Set(t.map((e) => getComputedStyle(e).opacity))]));
    await leaf.locator("circle").click(); await none(p, "cluster");
    await fake(p, (g) => { g.snapshot.tree = { name: "x", value: 3, cluster: 0 }; return g; }); await p.reload(); await p.getByText("There is only one group of prompts so far, so there is nothing to compare.").waitFor();
    out.push(await p.getByText("${noun()}").count());
    return same(out, [true, `${c.label} ${plural(c.n, "prompt")} · click to focus`, c.label, s.clusters.length - 1, ["1"], 0]);
  });
  await check("2.9 under 50 prompts: the cards that need 50 say so", async () => {
    const p = await slide("vocabulary"); await fake(p, (g) => { g.snapshot = first(g, 20); return g; }); await p.reload();
    const say = "This chart needs about 50 prompts to say anything; you have 20.", out = [];
    await p.locator("[data-card=net] .hint").waitFor(); out.push(await p.locator("[data-slide=vocabulary]").getByText(say).count());
    await p.evaluate(() => { location.hash = "#/gallery/structure"; }); await p.waitForFunction(() => document.querySelector("[data-dot][aria-current]")?.dataset.dot === "structure");
    out.push(await p.locator("[data-slide=structure]").getByText(say).count());
    return same(out, [2, 3]);
  });
  await check("2.10 text only: a word, a group name and a phrase with markup stay text in the chart, the chip and the tooltip", async () => {
    const p = await slide("vocabulary"), evil = "<b>&\"", old = (await real(p)).snapshot.terms[0].w;
    await fake(p, (g) => {
      const s = g.snapshot, edit = (w) => (w === old ? evil : w);
      s.terms[0].w = evil; s.network.nodes.forEach((n) => { n.w = edit(n.w); }); s.network.edges.forEach((e) => { e.a = edit(e.a); e.b = edit(e.b); }); s.bigrams.forEach((b) => { b.a = edit(b.a); b.b = edit(b.b); }); s.clusters[0].label = evil; return g;
    });
    await p.reload(); await p.locator("[data-card=cloud] text[data-word]").first().waitFor();
    const w = p.locator("[data-card=cloud] text[data-word]").filter({ hasText: evil }); await w.hover(); const tip = await tipText(p);
    await w.click(); await chip(p, "word").waitFor();
    return same([tip.startsWith(evil), await text(p, "[data-clear=word]"), await p.locator("[data-card=cloud] b, [data-card=net] b, [data-clear] b, [data-chart-tip] b").count()], [true, "word: " + evil, 0]);
  });
  await check("2.10 a change of theme recolours the words, the bubbles and the dots without a reload", async () => {
    const p = await slide("structure"), colour = (sel) => p.locator(sel).first().evaluate((e) => getComputedStyle(e).fill);
    const day = [await colour("[data-card=pack] circle[data-depth='2'][data-group='0']"), await colour("[data-card=map] circle[data-row]")];
    await p.emulateMedia({ colorScheme: "dark" }); await p.waitForFunction((d) => getComputedStyle(document.querySelector("[data-card=pack] circle[data-depth='2'][data-group='0']")).fill !== d, day[0]);
    const night = [await colour("[data-card=pack] circle[data-depth='2'][data-group='0']"), await colour("[data-card=map] circle[data-row]")];
    return same(day.map((d, i) => d !== night[i]), [true, true]);
  });
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look of Vocabulary and Structure at ${width} x ${height}, ${colorScheme}: chart text is 12px (the cloud 13 to 46px), nothing under 12px, no sideways scroll, a tooltip stays inside the window, the names fit`, async () => {
    const out = [];
    for (const id of ["vocabulary", "structure"]) {
      const p = await slide(id, "#/gallery/" + id, { viewport: { width, height }, colorScheme }); await p.waitForTimeout(400);
      const r = await p.evaluate((i) => {
        const main = document.querySelector("main"), slideEl = document.querySelector(`[data-slide=${i}]`);
        const sizes = new Set([...slideEl.querySelectorAll("[data-card]:not([data-card=cloud]) svg text")].map((t) => getComputedStyle(t).fontSize));
        const cloud = [...slideEl.querySelectorAll("[data-card=cloud] svg text")].map((t) => parseFloat(getComputedStyle(t).fontSize));
        const small = [...slideEl.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
        const wide = [...slideEl.querySelectorAll("[data-card] svg")].filter((s) => s.getBoundingClientRect().right > s.closest("[data-card]").getBoundingClientRect().right + 1).length;
        return [[...sizes].sort(), cloud.every((x) => x >= 13 && x <= 46.01), small, main.scrollWidth <= main.clientWidth, wide];
      }, id);
      const target = p.locator(id === "vocabulary" ? "[data-card=net] circle" : "[data-card=map] circle[data-row]").nth(1); await target.hover({ force: true });
      const tip = await p.locator("[data-chart-tip]").boundingBox();
      out.push([...r, tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= width && tip.y + tip.height <= height]);
    }
    return same(out, [[["12px"], true, 0, true, 0, true], [["12px"], true, 0, true, 0, true]]);
  });
}
