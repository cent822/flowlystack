// The Lattice, stage 8 step 2: the controls card and the filters (lines 2.1 to 2.13 of react-stage8-checklist.md, section C2; L8-R6 to R10 are its repairs).
// Loaded by lattice.mjs (Q7), on the same throwaway server (the --lattice data is already added). What should be drawn is counted HERE from the server's own answer
// (`kgraph`), by a second, simple implementation of the rules, and compared with the numbers on the page. Faked answers (route()) only for a snapshot with no Similar lines
// and for the other two notes. Pure functions of subset.ts cannot be imported by node (extension-less imports), so they are proved through the page.
import { check, same } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ITEMS = ["prompt", "studio", "document"], ORDER = ["prompt", "studio", "document", "collection", "tag", "project", "reference", "linkshell"];
const TYPE_LABEL = { prompt: "Library prompts", studio: "Studio prompts", document: "Documents", collection: "Collections", tag: "Tags", project: "Projects", reference: "References", linkshell: "Linkshell projects" };
const NONE = { types: {}, cols: {}, explicit: true, session: true, sametext: true, refs: true, similar: true, k: 5, floor: 0.4, hideLone: true };

/** What should be drawn for `f`, from the server's own answer: the second implementation. */
function expectFor(s, f) {
  const owners = new Map();
  for (const [a, b, kind] of s.edges) if (kind === "in_collection") owners.set(a, [...(owners.get(a) || []), b]);
  const shows = (n, i) => f.types[n.t] !== false && (n.t === "collection" ? f.cols[n.id] !== false : n.t !== "document" || !owners.has(i) || owners.get(i).some((c) => f.cols[s.nodes[c].id] !== false));
  const deg = new Map(); let links = 0;
  for (const [a, b, kind, score, rank] of s.edges) {
    if (!shows(s.nodes[a], a) || !shows(s.nodes[b], b)) continue;
    const on = kind === "similar" ? f.similar && score >= f.floor && rank < f.k : kind === "followed_by" ? f.session : kind === "same_text" ? f.sametext : kind === "refers_to" || kind === "refers_doc" ? f.refs : f.explicit;
    if (!on) continue;
    links++; deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1);
  }
  let items = 0, lone = 0;
  s.nodes.forEach((n, i) => { if (!shows(n, i)) return; const d = deg.get(i) || 0; if (!d && ITEMS.includes(n.t)) lone++; if (d || (!f.hideLone && ITEMS.includes(n.t))) if (ITEMS.includes(n.t)) items++; });
  return { items, links, lone };
}

export async function controlsChecks({ APP, open, ready, real, text, fake, G, view }) {
  const C = "[data-lattice-controls]", nums = (p) => text(p, "[data-numbers]");
  const said = (e) => `${e.items.toLocaleString("en-US")} items shown ${e.links.toLocaleString("en-US")} connections`;
  const page = async (options = {}, scheme) => { const p = await open("#/lattice", options); if (scheme) await p.emulateMedia({ colorScheme: scheme }); await ready(p); await p.locator(C).waitFor(); return p; };
  const box = (p, sel) => p.locator(`${C} ${sel}`).first();
  const isOn = async (p, sel) => (await box(p, sel).getAttribute("aria-checked")) === "true";
  const tick = async (p, sel, on) => { if ((await isOn(p, sel)) !== on) { await box(p, sel).click(); await wait(350); } };
  const slide = async (p, which, key, n) => { const t = p.locator(`${C} [data-slider=${which}] input[type=range]`); await t.focus(); for (let i = 0; i < n; i++) await p.keyboard.press(key); await wait(350); };
  const shown = async (p, f) => same(await nums(p), said(expectFor((await real(p)).snapshot, f)));
  const typeSel = (t) => `[data-type=${t}]`, colSel = (id) => `[data-col="${id}"]`;
  const verdict = (bad) => (bad.length ? { bad } : true), want = (bad, why, r) => { if (r !== true) bad.push([why, r]); };
  const clone = (f, edit) => { const x = structuredClone(f); edit(x); return x; };

  await check("2.1 Show: a checkbox for each type that is in the snapshot, in the legend's order, with its mark, its plural name and its number; each one off takes its type and its lines out (counted from the server's answer)", async () => {
    const p = await page(), s = (await real(p)).snapshot, bad = [], LEG = { prompt: "Library prompt", studio: "Studio prompt", document: "Document", collection: "Collection", tag: "Tag", project: "Project", reference: "Reference", linkshell: "Linkshell project" };
    const rows = await p.locator(`${C} [data-type]`).evaluateAll((els) => els.map((e) => [e.dataset.type, e.closest("label").innerText.replace(/\s+/g, " ").trim(), e.closest("label").querySelector("svg") !== null, e.getAttribute("aria-checked")]));
    want(bad, "rows", same(rows, ORDER.filter((t) => s.counts[t]).map((t) => [t, `${TYPE_LABEL[t]} ${s.counts[t]}`, true, "true"])));
    for (const t of ORDER.filter((t) => s.counts[t])) {
      await tick(p, typeSel(t), false);
      want(bad, "off " + t, await shown(p, clone(NONE, (x) => { x.types[t] = false; })));
      want(bad, "legend " + t, !(await text(p, "[data-legend]")).includes(LEG[t]) || { legend: await text(p, "[data-legend]") });
      await tick(p, typeSel(t), true);
    }
    return verdict(bad);
  });
  await check("2.2 Collections: a row for each collection with its name (cut with …, the whole name as a title), its number of documents and an Only button; a collection takes its documents with it, a document in two stays while either is ticked; Only keeps one and ticks Collections and Documents", async () => {
    const p = await page(), s = (await real(p)).snapshot, cols = s.nodes.filter((n) => n.t === "collection"), bad = [];
    const rows = await p.locator(`${C} [data-col]`).evaluateAll((els) => els.map((e) => [e.dataset.col, e.closest("label").querySelector("[title]")?.getAttribute("title"), e.closest("label").querySelector(".num").innerText]));
    const owned = (id) => s.edges.filter((e) => e[2] === "in_collection" && s.nodes[e[1]].id === id).length;
    want(bad, "rows", same(rows, cols.map((c) => [c.id, c.n, String(owned(c.id))])));
    want(bad, "only labels", same(await p.locator(`${C} [data-only]`).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))), cols.map((c) => `Show only ${c.n}`)));
    want(bad, "a long name is cut", same(await p.locator(`${C} [data-col]`).evaluateAll((els) => els.some((e) => { const t = e.closest("label").querySelector(".truncate"); return t.scrollWidth > t.clientWidth; })), true));
    const two = s.edges.filter((e) => e[2] === "in_collection").map((e) => e[0]).filter((a, i, all) => all.indexOf(a) !== i);
    want(bad, "a document in two collections", two.length >= 1 || { two });
    for (const c of cols) { await tick(p, colSel(c.id), false); want(bad, "off " + c.n, await shown(p, clone(NONE, (x) => { x.cols[c.id] = false; }))); await tick(p, colSel(c.id), true); }
    for (const c of cols) {
      await tick(p, typeSel("document"), false); await box(p, `[data-only="${c.id}"]`).click(); await wait(400);
      want(bad, "only " + c.n, await shown(p, clone(NONE, (x) => { for (const o of cols) x.cols[o.id] = o.id === c.id; })));
      want(bad, "types ticked by Only", same([await isOn(p, typeSel("document")), await isOn(p, typeSel("collection")), (await Promise.all(cols.map((o) => isOn(p, colSel(o.id))))).join()], [true, true, cols.map((o) => o.id === c.id).join()]));
    }
    return verdict(bad);
  });
  await check("2.3 L8-R6 the Collections hint is wrapped inside the card at 1600, 1180 and 400 wide", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await page({ viewport: { width, height } });
      out.push(await p.evaluate((c) => { const card = document.querySelector(c).getBoundingClientRect(), h = [...document.querySelectorAll(`${c} [data-collections] p`)].pop(), r = h.getBoundingClientRect(); return [h.innerText, r.right <= card.right + 0.5, h.scrollWidth <= h.clientWidth, r.height > 30, [...document.querySelectorAll(`${c} *`)].every((e) => e.getBoundingClientRect().right <= card.right + 1 || getComputedStyle(e).position === "absolute")]; }, C));
    }
    const hint = "Pick which collections to draw. A collection takes its documents with it; one that is also in another picked collection stays.";
    return same(out, [[hint, true, true, true, true], [hint, true, true, true, true], [hint, true, true, true, true]]);
  });
  await check("2.4 L8-R7 Connections: five switches with today's words (the last says 'estimated'); each one off takes its lines out, counted from the server's answer, and its entry out of the legend", async () => {
    const p = await page(), out = [];
    out.push(await p.locator(`${C} [data-line]`).evaluateAll((els) => els.map((e) => e.closest("label").innerText.replace(/\s+/g, " ").trim())));
    for (const k of ["explicit", "session", "refs", "sametext", "similar"]) { await tick(p, `[data-line=${k}]`, false); out.push(await shown(p, clone(NONE, (x) => { x[k] = false; }))); if (k === "session") out.push(!/next prompt in a session/.test(await text(p, "[data-legend]"))); if (k === "sametext") out.push(!/same text/.test(await text(p, "[data-legend]"))); await tick(p, `[data-line=${k}]`, true); }
    return same(out, [["Explicit (collection, tag, project, derived from)", "Session order (next prompt of a session)", "Shared references (files, links, ticket ids)", "Same text (identical prompts)", "Similar in meaning (estimated)"], true, true, true, true, true, true, true]);
  });
  await check("2.5 Similar lines: Closest per item 1 to 12 (opens at 5) and Minimum score 0.20 to 0.80 (opens at 0.40) with their values; the arrow keys move a slider by its step; the lines drawn are the stored ones under that rank and over that score; the note says words, meaning or nothing yet; no Similar lines, no group", async () => {
    const p = await page(), out = [];
    const attrs = (w) => p.locator(`${C} [data-slider=${w}] input[type=range]`).evaluate((e) => [e.min, e.max, e.step, e.value, e.getAttribute("aria-label")]);
    out.push(await attrs("k"), await attrs("floor"), await text(p, `${C} [data-out=k]`), await text(p, `${C} [data-out=floor]`));
    await slide(p, "k", "ArrowRight", 2); out.push(await text(p, `${C} [data-out=k]`), await shown(p, clone(NONE, (x) => { x.k = 7; })));
    await slide(p, "k", "Home", 1); out.push(await text(p, `${C} [data-out=k]`), await shown(p, clone(NONE, (x) => { x.k = 1; })));
    await slide(p, "k", "End", 1); out.push(await text(p, `${C} [data-out=k]`), await shown(p, clone(NONE, (x) => { x.k = 12; })));
    await slide(p, "k", "Home", 1); await slide(p, "k", "ArrowRight", 4);
    await slide(p, "floor", "ArrowRight", 4); out.push(await text(p, `${C} [data-out=floor]`), await shown(p, clone(NONE, (x) => { x.k = 5; x.floor = 0.6; })));
    await slide(p, "floor", "End", 1); out.push(await text(p, `${C} [data-out=floor]`), await shown(p, clone(NONE, (x) => { x.k = 5; x.floor = 0.8; })));
    await slide(p, "floor", "Home", 1); out.push(await text(p, `${C} [data-out=floor]`), await shown(p, clone(NONE, (x) => { x.k = 5; x.floor = 0.2; })));
    out.push(await text(p, "[data-sim-note]"));
    await fake(p, (g) => { g.snapshot.method = "embeddings"; return g; }); await p.reload(); await p.locator(C).waitFor(); out.push(await text(p, "[data-sim-note]"));
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.method = "none"; return g; }, 2); await p.reload(); await p.locator(C).waitFor(); out.push(await text(p, "[data-sim-note]"));
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.edge_counts = {}; g.snapshot.edges = g.snapshot.edges.filter((e) => e[2] !== "similar"); return g; }, 3); await p.reload(); await p.locator(C).waitFor(); out.push(await p.locator(`${C} [data-similar]`).count());
    return same(out, [["1", "12", "1", "5", "Closest per item"], ["0.2", "0.8", "0.05", "0.4", "Minimum score"], "5", "0.40", "7", true, "1", true, "12", true, "0.60", true, "0.80", true, "0.20", true,
      "Estimated from shared words (there are no stored vectors for most items: no embedding model is set, or indexing is not finished). These lines are guesses, not facts.", "Estimated from meaning (the stored embeddings). These lines are guesses, not facts.", "Nothing to compare yet.", 0]);
  });
  await check("2.6 Hide items with no connection: ticked at first; the number of items hidden after it only when there are some ('(2)' with Similar off, counted from the server's answer); unticked they are drawn", async () => {
    const p = await page(), s = (await real(p)).snapshot, bad = [], label = () => text(p, `${C} label:has([data-lone])`);
    want(bad, "first", same([await isOn(p, "[data-lone]"), await label()], [true, "Hide items with no connection"]));
    await tick(p, "[data-line=similar]", false);
    const f = clone(NONE, (x) => { x.similar = false; }), e = expectFor(s, f);
    want(bad, "some lone", e.lone > 0 || { e });
    want(bad, "number", same(await label(), `Hide items with no connection (${e.lone})`));
    want(bad, "counts", await shown(p, f));
    await tick(p, "[data-lone]", false);
    want(bad, "drawn", await shown(p, clone(f, (x) => { x.hideLone = false; })));
    want(bad, "drawn more", same((await nums(p)).startsWith(`${e.items + e.lone} items`), true));
    return verdict(bad);
  });
  await check("2.7 L8-R9 Select all / Deselect all: 'Deselect all' while anything is ticked, 'Select all' when nothing is; it sets every type, every collection and the five switches, and the sliders and Hide items stay; from every kind of mixed state", async () => {
    const p = await page(), out = [], all = () => text(p, "[data-select-all]"), state = async () => (await Promise.all([...ORDER.map((t) => p.locator(`${C} ${typeSel(t)}`).count().then((n) => (n ? isOn(p, typeSel(t)) : null))), ...["explicit", "session", "refs", "sametext", "similar"].map((k) => isOn(p, `[data-line=${k}]`))])).filter((x) => x !== null);
    out.push(await all());
    await slide(p, "k", "ArrowRight", 4); await slide(p, "floor", "ArrowRight", 3); await tick(p, "[data-lone]", false);
    await tick(p, "[data-line=sametext]", false); await tick(p, typeSel("tag"), false);                       // a mixed state
    out.push(await all()); await box(p, "[data-select-all]").click(); await wait(400);
    out.push(await all(), (await state()).every((x) => !x), await text(p, "[data-numbers]"), await p.locator("[data-lattice-none]").count(), await text(p, "[data-lattice-none]"));
    await box(p, "[data-select-all]").click(); await wait(400);
    out.push(await all(), (await state()).every(Boolean), await shown(p, clone(NONE, (x) => { x.k = 9; x.floor = 0.55; x.hideLone = false; })), await text(p, `${C} [data-out=k]`), await text(p, `${C} [data-out=floor]`), await isOn(p, "[data-lone]"));
    // only one switch ticked: still "Deselect all"; every box unticked by hand: "Select all"
    await box(p, "[data-select-all]").click(); await wait(300); await tick(p, "[data-line=similar]", true); out.push(await all());
    await tick(p, "[data-line=similar]", false); out.push(await all());
    await box(p, "[data-select-all]").click(); await wait(300); out.push(await all(), await box(p, "[data-select-all]").getAttribute("title"));
    return same(out, ["Deselect all", "Deselect all", "Select all", true, "0 items shown 0 connections", 1, "Nothing to show with these choices. Tick something in the controls, or press Select all.", "Deselect all", true, true, "9", "0.55", false,
      "Deselect all", "Select all", "Deselect all", "Untick every filter below, then tick only what you want to see"]);
  });
  await check("2.8 Re-layout puts every node back and Recenter fits the view; Refresh asks the server for one new build and loads again (once)", async () => {
    const p = await page(), out = [];
    const s = (await real(p)).snapshot, ids = s.nodes.filter((n) => n.t === "prompt").slice(0, 25).map((n) => n.id);
    const spots = () => G(p, "(g, ids) => ids.map((id) => { const n = g.nodeAt(id); return n ? [Math.round(n.x), Math.round(n.y)] : null; })", ids);
    for (let i = 0; i < 40 && await G(p, "(g) => g.moving()"); i++) await wait(500);
    const before = await spots(), k0 = (await G(p, "(g) => g.transform()")).k;
    await p.getByRole("button", { name: "Re-layout", exact: true }).click(); await wait(500);
    for (let i = 0; i < 40 && await G(p, "(g) => g.moving()"); i++) await wait(500); await wait(1200);
    const after = await spots(); out.push(before.filter((b, i) => b && after[i] && (Math.abs(b[0] - after[i][0]) > 1 || Math.abs(b[1] - after[i][1]) > 1)).length > ids.length / 2);
    await p.locator(`${view} [aria-label="Zoom in"]`).click(); await wait(300); await p.locator(`${view} [aria-label="Zoom in"]`).click(); await wait(500);
    const zoomed = (await G(p, "(g) => g.transform()")).k; await p.getByRole("button", { name: "Recenter", exact: true }).click(); await wait(1000);
    const fitted = (await G(p, "(g) => g.transform()")).k; out.push(zoomed > fitted * 1.5, fitted > 0.1);
    let rebuilt = 0; await p.route(/\/api\/kgraph\/rebuild$/, (r) => { rebuilt++; r.continue(); });
    let loads = 0; await p.route(/\/api\/kgraph$/, (r) => { loads++; r.continue(); });
    await p.getByRole("button", { name: "Refresh", exact: true }).click(); await wait(2500);
    out.push(rebuilt, loads >= 1 && loads <= 3, await p.getByRole("button", { name: "Refresh", exact: true }).isEnabled(), await p.locator(`${view} canvas`).count());
    return same(out, [true, true, true, 1, true, true, 1]);
  });
  await check("2.9 L8-R10 nothing left to draw says so; and after Deselect all, ticking Documents (with Explicit) draws the documents again (all collections are ticked again)", async () => {
    const p = await page(), s = (await real(p)).snapshot, out = [];
    await box(p, "[data-select-all]").click(); await wait(400); out.push(await p.locator("[data-lattice-none]").isVisible());
    await tick(p, typeSel("document"), true); await tick(p, "[data-line=explicit]", true);
    out.push(await shown(p, clone(NONE, (x) => { for (const t of ORDER) x.types[t] = t === "document"; x.similar = x.session = x.refs = x.sametext = false; })));
    await tick(p, typeSel("collection"), true);
    out.push(await shown(p, clone(NONE, (x) => { for (const t of ORDER) x.types[t] = t === "document" || t === "collection"; x.similar = x.session = x.refs = x.sametext = false; })), (await nums(p)).startsWith("0 items") === false);
    out.push((await Promise.all(s.nodes.filter((n) => n.t === "collection").map((c) => isOn(p, colSel(c.id))))).join());
    await box(p, "[data-select-all]").click(); await wait(300); await tick(p, typeSel("collection"), true);
    out.push((await Promise.all(s.nodes.filter((n) => n.t === "collection").map((c) => isOn(p, colSel(c.id))))).join());
    await tick(p, colSel(s.nodes.find((n) => n.t === "collection").id), false); await tick(p, typeSel("document"), false); await tick(p, typeSel("document"), true);
    out.push((await Promise.all(s.nodes.filter((n) => n.t === "collection").map((c) => isOn(p, colSel(c.id))))).join());   // one collection still ticked: nothing is re-ticked
    return same(out, [true, true, true, true, "true,true,true", "true,true,true", "false,true,true"]);
  });
  await check("2.10 a filter change keeps the nodes that stay where they were (the picture does not shuffle), and the view is not fitted again", async () => {
    const p = await page(), s = (await real(p)).snapshot, tags = new Set(s.nodes.filter((n) => n.t === "reference" || n.t === "linkshell").map((n) => n.id));
    const ids = s.nodes.filter((n) => n.t === "prompt" && !tags.has(n.id)).slice(0, 30).map((n) => n.id);
    for (let i = 0; i < 40 && await G(p, "(g) => g.moving()"); i++) await wait(500); await wait(800);
    const spots = () => G(p, "(g, ids) => ids.map((id) => { const n = g.nodeAt(id); return n ? [n.x, n.y] : null; })", ids), t0 = await G(p, "(g) => g.transform()"), a = await spots();
    await tick(p, typeSel("reference"), false); await tick(p, typeSel("linkshell"), false);
    for (let i = 0; i < 40 && await G(p, "(g) => g.moving()"); i++) await wait(500); await wait(800);
    const b = await spots(), t1 = await G(p, "(g) => g.transform()");
    const worst = Math.max(...a.map((x, i) => (x && b[i] ? Math.hypot(x[0] - b[i][0], x[1] - b[i][1]) : 0)));
    return same([worst < 60 || { worst }, JSON.stringify(t0) === JSON.stringify(t1), a.filter(Boolean).length > 20], [true, true, true]);
  });
  await check("2.11 the filters last for the visit (away to the Trash and back), are not in the address, and a reload forgets them", async () => {
    const p = await page(), out = [], url = p.url();
    await tick(p, "[data-line=sametext]", false); await tick(p, typeSel("tag"), false); await slide(p, "k", "ArrowRight", 3);
    const before = await nums(p);
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { location.hash = "#/lattice"; }); await p.locator(C).waitFor(); await wait(800);
    out.push(await nums(p) === before, await isOn(p, "[data-line=sametext]"), await isOn(p, typeSel("tag")), await text(p, `${C} [data-out=k]`), p.url() === url, !/sametext|tag|k=/.test(p.url()));
    await p.reload(); await p.locator(C).waitFor(); await ready(p);
    out.push(await isOn(p, "[data-line=sametext]"), await isOn(p, typeSel("tag")), await text(p, `${C} [data-out=k]`));
    return same(out, [true, false, false, "8", true, true, true, true, "5"]);
  });
  await check("2.12 the controls scroll inside their card (never the page) at 1600 x 900 and 1180 x 560, and below 1100px the card comes after the picture at its full height; nothing scrolls sideways", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await page({ viewport: { width, height } });
      out.push(await p.evaluate((c) => { const card = document.querySelector(c), r = card.getBoundingClientRect(), f = document.querySelector("[data-lattice-frame]").getBoundingClientRect(), v = card.querySelector("[data-slot=scroll-area-viewport]"), m = document.querySelector("main");
        return [m.scrollWidth <= m.clientWidth, v.scrollHeight > v.clientHeight + 1, Math.abs(r.height - f.height) < 3 || r.y > f.y, Math.abs(r.bottom - f.bottom) < 3 || r.y > f.y, r.y > f.y]; }, C));
    }
    return same(out, [[true, true, true, true, false], [true, true, true, true, false], [true, false, true, true, true]]);
  });
  await check("2.13 keyboard: Tab goes through the card in reading order (Select all, Layout, Search, Edit colours, types, each collection and its Only, the five switches, the link under Entities, the two sliders, Hide items, Edit kinds, Copy and its link, Build with a local model, the three buttons), Space ticks, the arrows move a slider, the focus ring shows", async () => {
    const p = await page(), s = (await real(p)).snapshot, cols = s.nodes.filter((n) => n.t === "collection");
    await box(p, "[data-select-all]").focus();
    const seen = ["all"], who = () => p.evaluate(() => { const e = document.activeElement; return e.dataset.selectAll !== undefined ? "all" : e.dataset.layoutButton !== undefined ? "layout" : e.closest("[data-search-box]") ? "search" : e.dataset.type || (e.dataset.col && "col:" + e.dataset.col) || (e.dataset.only && "only:" + e.dataset.only) || (e.dataset.line && "line:" + e.dataset.line) || (e.closest("[data-slider]") && "slider:" + e.closest("[data-slider]").dataset.slider) || (e.dataset.lone !== undefined && "lone") || e.innerText; });
    const want = ["all", "layout", "search", "Edit colours", ...ORDER.filter((t) => s.counts[t]), ...cols.flatMap((c) => ["col:" + c.id, "only:" + c.id]), "line:explicit", "line:session", "line:refs", "line:sametext", "line:similar", "Settings > MCP", "slider:k", "slider:floor", "lone", "Edit kinds", "Copy", "Settings > MCP", "Build with a local model", "Re-layout", "Recenter", "Refresh"];   // with no entities (this server has none yet): the link in the sentence under the Entities switch, and the agent group (step 5a)
    for (let i = 1; i < want.length; i++) { await p.keyboard.press("Tab"); seen.push(await who()); }
    const ring = await p.evaluate(() => { document.querySelector('[data-lattice-controls] [data-type=tag]').focus(); return getComputedStyle(document.querySelector('[data-lattice-controls] [data-type=tag]')).outlineStyle; });
    await p.keyboard.press("Space"); await wait(300); const off = await isOn(p, typeSel("tag")); await p.keyboard.press("Space"); await wait(300);
    await slide(p, "k", "ArrowRight", 2);
    return same([seen, ring !== "none", off, await isOn(p, typeSel("tag")), await text(p, `${C} [data-out=k]`)], [want, true, false, true, "7"]);
  });
  await check("2.7 2.12 by night: the card reads and works (text and ticks are drawn against the card, Select all flips, the numbers follow)", async () => {
    const p = await page({}, "dark"); await p.waitForFunction(() => document.documentElement.classList.contains("dark"));
    const out = await p.evaluate((c) => { const card = document.querySelector(c), bg = getComputedStyle(card).backgroundColor, t = getComputedStyle(card.querySelector("label")).color, k = getComputedStyle(card.querySelector("[data-type]")).borderColor; return [bg !== t, bg !== k, bg]; }, C);
    await box(p, "[data-select-all]").click(); await wait(300);
    return same([out[0], out[1], await text(p, "[data-select-all]"), await nums(p)], [true, true, "Select all", "0 items shown 0 connections"]);
  });
}
