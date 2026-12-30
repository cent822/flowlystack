// The Lattice, stage 8 step 4: the Layout row, the Layout picker, the five layouts, the note, the layout kept for the visit and the 4,200-node timing cases (lines 4.1 to 4.12 of
// react-stage8-checklist.md, section C4; L8-R15 to R19 are its repairs). Loaded by lattice.mjs (Q7), on the same throwaway server (the --lattice data is already added), never run by itself.
// Where each layout puts the nodes is judged HERE from the server's own answer (`kgraph`) by simple properties of its own (Clusters group by project, Fans put the hub in the middle of its ring,
// Concentric puts the most connected node at the centre, Tree rings grow with the steps away): the exact coordinates are the node-only file's business (lattice-layouts.mjs).
import { place } from "../src/pages/lattice/engine/layouts.ts";
import { PAIRS } from "../src/pages/lattice/colours.ts";
import { check, same } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LAYOUT = { organic: ["Organic", "Spaces nodes by their connections. Good for seeing how things link."], clusters: ["Clusters", "Round groups, one per project or collection, items inside. Good for seeing what belongs together."],
  fans: ["Fans", "A project or collection in the middle, its items in rings around it. Good for counting what a hub holds."], tree: ["Tree", "The chosen item in the middle, everything it connects to in rings by steps away. Pick another item to make it the root. Good for following a chain of links."],
  concentric: ["Concentric", "The most connected nodes in the middle, then rings outward. Good for seeing what matters most."] };
const NAMES = Object.keys(LAYOUT);
const INTRO = "How the board arranges your items. Pick one and the nodes move into place.";
const verdict = (bad) => (bad.length ? { bad } : true), ok = (bad, why, v) => { if (v !== true) bad.push([why, v]); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A made-up, repeatable answer of the server: 4,200 nodes and about 28,000 lines (the timing case of 4.11). Seeded, nothing random. */
function bigAnswer(N = 4200) {
  let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const nodes = [], edges = [], add = (id, t, n) => { nodes.push({ id, t, n, d: 0 }); return nodes.length - 1; };
  const NP = 60, NC = 12, NT = 80, NR = 60, ND = 300, NS = 60;
  const proj = Array.from({ length: NP }, (_, i) => add("project:p" + i, "project", "project " + i)), cols = Array.from({ length: NC }, (_, i) => add("col-" + i, "collection", "collection " + i));
  const tags = Array.from({ length: NT }, (_, i) => add("tag:t" + i, "tag", "tag " + i)), refs = Array.from({ length: NR }, (_, i) => add("ref:file:f" + i, "reference", "src/file" + i + ".ts"));
  const ls = Array.from({ length: 3 }, (_, i) => add("linkshell:ls-" + i, "linkshell", "Linkshell " + i)), docs = Array.from({ length: ND }, (_, i) => add("kd-" + i, "document", "doc-" + i + ".md"));
  const studio = Array.from({ length: NS }, (_, i) => add("ps-" + i, "studio", "Studio prompt " + i)), prompts = [];
  while (nodes.length < N) { const i = prompts.length; prompts.push(add("2026" + String(i).padStart(5, "0") + "-lib", "prompt", "Prompt number " + i + ".")); }
  prompts.forEach((p, i) => {
    if (rnd() < 0.85) edges.push([p, proj[Math.floor(rnd() * NP * rnd() ** 0.5)], "in_project", 1, 0]);
    if (i % 4) edges.push([prompts[i - 1], p, "followed_by", 1, 0]);
    if (rnd() < 0.5) edges.push([p, tags[Math.floor(rnd() * NT)], "tagged", 1, 0]);
    if (rnd() < 0.12) edges.push([p, refs[Math.floor(rnd() * NR)], "refers_to", 1, 0]);
    if (rnd() < 0.02) edges.push([p, prompts[Math.floor(rnd() * prompts.length)], "same_text", 1, 0]);
  });
  docs.forEach((d, i) => edges.push([d, cols[i % NC], "in_collection", 1, 0]));
  ls.forEach((l, i) => { for (let k = 0; k < 4; k++) edges.push([prompts[i * 50 + k], l, "used_in", 1, 0]); });
  studio.forEach((p, i) => edges.push([p, tags[i % NT], "tagged", 1, 0]));
  const sim = [...prompts, ...docs, ...studio];
  for (const a of sim) for (let r = 0; r < 5; r++) { const b = sim[Math.floor(rnd() * sim.length)]; if (a !== b) edges.push([a, b, "similar", +(0.4 + rnd() * 0.55).toFixed(2), r]); }
  for (const [a, b] of edges) { nodes[a].d++; nodes[b].d++; }
  const counts = {}, ec = {}; for (const n of nodes) counts[n.t] = (counts[n.t] || 0) + 1; for (const e of edges) ec[e[2]] = (ec[e[2]] || 0) + 1;
  return { status: { state: "ready", stale: false, error: "", built_at: 1900000000, method: "tfidf-svd" }, snapshot: { algo: 4, n_items: prompts.length + docs.length + studio.length, capped: 0, method: "tfidf-svd", note: "", nodes, edges, counts, edge_counts: ec, orphans: 0, scores: { p10: 0.4, p50: 0.6, p90: 0.9, p99: 1 }, model: "" } };
}

export async function pickerChecks({ APP, open, ready, real, text, fake, G, view, screen }) {
  const B = "[data-layout-button]", D = "[data-layout-dialog]", opt = (n) => `[data-layout-option=${n}]`, NOTE = "[data-layout-note]", C = "[data-lattice-controls]";
  const page = async (options = {}, scheme, query) => { const p = await open("#/lattice", options, query); if (scheme) await p.emulateMedia({ colorScheme: scheme }); await ready(p); await p.locator(B).waitFor(); return p; };
  const openDialog = async (p) => { await p.locator(B).click(); await p.locator(D).waitFor(); await wait(300); };
  const pickVia = async (p, name) => { await openDialog(p); await p.locator(opt(name)).click(); await p.locator(D).waitFor({ state: "hidden" }); };
  const focused = (p) => p.evaluate(() => document.activeElement?.getAttribute("data-layout-option") ?? (document.activeElement?.hasAttribute("data-layout-close") ? "close" : document.activeElement?.tagName + " " + document.activeElement?.outerHTML.slice(0, 160)));
  const label = (p) => p.locator("canvas").getAttribute("aria-label");
  const snapOf = async (p) => (await real(p)).snapshot;
  const where = (p, ids) => G(p, "(g, ids) => ids.map((id) => { const n = g.nodeAt(id); return n ? [n.x, n.y] : null; })", ids);
  /** Waits until the places have stopped moving (a glide takes 550 ms); returns how long that took from now. */
  const still = async (p, ids, max = 6000) => {
    const t0 = Date.now(); let prev = await where(p, ids), calm = 0;
    while (Date.now() - t0 < max) { await wait(120); const now = await where(p, ids); let mv = 0; now.forEach((q, i) => { if (q && prev[i]) mv = Math.max(mv, Math.abs(q[0] - prev[i][0]) + Math.abs(q[1] - prev[i][1])); }); prev = now; calm = mv < 0.05 ? calm + 1 : 0; if (calm >= 3) return Date.now() - t0 - 360; }
    throw new Error("the picture did not settle");
  };
  const idsOf = (s, types) => s.nodes.filter((n) => types.includes(n.t)).map((n) => n.id);
  /** Items of each project (from the server's own lines): project id -> [item ids]. */
  const membersOf = (s) => { const m = new Map(); for (const [a, b, k] of s.edges) if (k === "in_project") (m.get(s.nodes[b].id) || m.set(s.nodes[b].id, []).get(s.nodes[b].id)).push(s.nodes[a].id); return m; };
  /** The share of items that sit nearer their own project than any other project (0 to 1), for projects with at least 4 drawn items. */
  async function grouping(p, s) {
    const m = membersOf(s), hubs = [...m.keys()], all = [...hubs, ...[...m.values()].flat()], at = await where(p, all), pos = new Map(all.map((id, i) => [id, at[i]]));
    let good = 0, total = 0;
    for (const h of hubs) { if (!pos.get(h)) continue; for (const it of m.get(h)) { const q = pos.get(it); if (!q) continue; total++; const own = dist(q, pos.get(h)); if (hubs.every((o) => o === h || !pos.get(o) || dist(q, pos.get(o)) > own)) good++; } }
    return total ? good / total : 0;
  }
  const rec = (p, sel, attr) => p.locator(sel).evaluateAll((els, a) => els.map((e) => e.getAttribute(a)), attr);

  await check("4.1 the Layout row: second in the card (Filters, Layout, Search, Show), the heading and one button with the current name and a chevron, nothing under it, no 'not rebuilt yet' line", async () => {
    const p = await page(); const out = [];
    out.push(await text(p, `${B}`), await p.locator(B).getAttribute("aria-haspopup"), await p.locator(B).getAttribute("title"), await p.locator(NOTE).count(), await text(p, "[data-layout-row] h3"), await p.locator(`${B} svg`).count());
    const tops = await p.evaluate((C) => [document.querySelector(`${C} h2`), document.querySelector(`${C} [data-layout-row]`), document.querySelector(`${C} [data-search-box]`), [...document.querySelectorAll(`${C} h3`)].find((e) => e.textContent === "Show")].map((e) => e.getBoundingClientRect().top), C);
    out.push(tops.every((t, i) => !i || t > tops[i - 1]), await p.locator("[data-later]").count());   // the card's old last line is gone (step 5b)
    const h = await p.locator(`${B}`).evaluate((e) => Math.round(e.getBoundingClientRect().height));
    await p.locator("[data-select-all]").focus(); await p.keyboard.press("Tab"); out.push(await p.evaluate(() => document.activeElement.hasAttribute("data-layout-button"))); await p.keyboard.press("Tab"); out.push(await p.evaluate(() => !!document.activeElement.closest("[data-search-box]")));
    return same([...out, h <= 30], ["Organic", "dialog", "Choose a layout", 0, "Layout", 1, true, 0, true, true, true]);
  });
  await check("4.2 the picker: title, intro, five options with today's lines, a tick and the focus on the current one, a Close button, a radio group", async () => {
    const p = await page(); await openDialog(p);
    const r = await p.evaluate((D) => { const d = document.querySelector(D); return { title: d.querySelector("[data-slot=dialog-title]").textContent, intro: d.querySelector("[data-slot=dialog-description]").textContent, group: d.querySelector("[role=radiogroup]") ? 1 : 0,
      opts: [...d.querySelectorAll("[role=radio]")].map((o) => [o.getAttribute("data-layout-option"), o.querySelector("b").textContent, o.querySelector("b").nextElementSibling.textContent, o.getAttribute("aria-checked"), o.tabIndex, !!o.querySelector("svg.lucide-check")]), close: d.querySelector("[data-layout-close]").textContent }; }, D);
    return same([r.title, r.intro, r.group, r.opts, r.close, await focused(p)], ["Layout", INTRO, 1, NAMES.map((n, i) => [n, LAYOUT[n][0], LAYOUT[n][1], i ? "false" : "true", i ? -1 : 0, !i]), "Close", "organic"]);
  });
  await check("4.2 keys: arrows move and wrap, Home and End do nothing, Tab goes to Close and back, Enter and Space pick, 1 to 5 pick, 0 6 7 and other keys keep it open, Esc, outside click and Close change nothing", async () => {
    const p = await page(); const out = [], key = async (k) => { await p.keyboard.press(k); for (let i = 0; i < 15 && await p.evaluate(() => document.activeElement?.hasAttribute("data-base-ui-focus-guard")); i++) await wait(100); return focused(p); };   // Tab from Close passes a focus guard first: let the focus settle
    await openDialog(p);
    out.push(await key("ArrowDown"), await key("ArrowDown"), await key("ArrowUp"), await key("ArrowRight"), await key("ArrowLeft"), await key("Home"), await key("End"));   // clusters fans clusters fans clusters clusters clusters
    await key("ArrowUp"); out.push(await key("ArrowUp"));   // organic, then wraps to concentric
    out.push(await key("Tab"), await key("Tab"));   // Close, then the option that was last focused (the roving tab stop)
    for (const k of ["0", "6", "7", "a"]) await p.keyboard.press(k);
    out.push(await p.locator(D).count());
    await p.keyboard.press("Escape"); await p.locator(D).waitFor({ state: "hidden" }); out.push(await text(p, B));
    await openDialog(p); await p.mouse.click(6, 6); await p.locator(D).waitFor({ state: "hidden" }); out.push(await text(p, B));
    await openDialog(p); await p.locator("[data-layout-close]").click(); await p.locator(D).waitFor({ state: "hidden" }); out.push(await text(p, B));
    return same(out, ["clusters", "fans", "clusters", "fans", "clusters", "clusters", "clusters", "concentric", "close", "concentric", 1, "Organic", "Organic", "Organic"]);
  });
  await check("4.2 Enter, Space and the keys 1 to 5 pick and close, and the nodes move: each name appears on the button and in the canvas label", async () => {
    const p = await page(); const out = [];
    for (const [how, name] of [["3", "fans"], ["Enter", "tree"], ["Space", "concentric"], ["2", "clusters"], ["1", "organic"], ["5", "concentric"], ["4", "tree"]]) {
      await openDialog(p);
      if (how === "Enter" || how === "Space") { await p.locator(opt(name)).focus(); await p.keyboard.press(how === "Space" ? "Space" : "Enter"); } else await p.keyboard.press(how);
      await p.locator(D).waitFor({ state: "hidden" }); await wait(250);
      out.push([await text(p, B), (await label(p)).includes(`${LAYOUT[name][0]} layout:`)]);
    }
    return same(out, ["fans", "tree", "concentric", "clusters", "organic", "concentric", "tree"].map((n) => [LAYOUT[n][0], true]));
  });
  await check("L8-R16 no ring on the Layout button after a mouse pick; a ring and the focus back on it after the keyboard", async () => {
    const p = await page(); const state = () => p.evaluate((B) => { const b = document.querySelector(B); return [document.activeElement === b, b.matches(":focus-visible")]; }, B);
    await pickVia(p, "clusters"); await wait(600); const mouse = await state();
    await p.locator(B).focus(); await p.keyboard.press("Enter"); await p.locator(D).waitFor(); await p.keyboard.press("Escape"); await p.locator(D).waitFor({ state: "hidden" }); await wait(600);
    return same([mouse[1], await state()], [false, [true, true]]);
  });
  await check("4.3 the five pictures: 31 dots and 47 lines each, in the Lattice's table (25 prompts, 3 projects, 3 references), the Tree's 17 cross lines faint, the groups and middles where each layout puts them, day and night", async () => {
    const bad = [], colours = [];
    for (const scheme of ["light", "dark"]) {
      const p = await page({}, scheme); await openDialog(p);
      const pics = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-thumb]")].map((s) => [s.getAttribute("data-thumb"), { dots: [...s.querySelectorAll("circle")].map((c) => [+c.getAttribute("cx"), +c.getAttribute("cy"), c.getAttribute("fill"), getComputedStyle(c).fill]),
        lines: [...s.querySelectorAll("line")].map((l) => [l.getAttribute("opacity"), l.getAttribute("stroke-width")]), stroke: getComputedStyle(s.querySelector("line")).stroke, back: getComputedStyle(s.parentElement).backgroundColor }])));
      ok(bad, scheme + " five pictures", same(Object.keys(pics), NAMES));
      for (const n of NAMES) {
        const q = pics[n], fills = q.dots.map((d) => d[2]);
        ok(bad, `${scheme} ${n} counts`, same([q.dots.length, q.lines.length, fills.filter((f) => f === PAIRS.prompt[scheme === "dark" ? 1 : 0]).length, fills.filter((f) => f === PAIRS.project[scheme === "dark" ? 1 : 0]).length, fills.filter((f) => f === PAIRS.reference[scheme === "dark" ? 1 : 0]).length, q.lines.filter((l) => l[0] === "0.12").length, q.lines.every((l) => l[1] === "0.7"), q.stroke !== q.back],
          [31, 47, 25, 3, 3, n === "tree" ? 17 : 0, true, true]));
      }
      const pt = (n, i) => pics[n].dots[i].slice(0, 2), mean = (pts) => [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
      const dots = (n, from, to) => pics[n].dots.slice(from, to).map((d) => d.slice(0, 2));   // project a is dot 0 with items 1..12, b is 13 with 14..21, c is 22 with 23..27
      for (const n of ["clusters", "fans"]) ok(bad, `${scheme} ${n} groups`, dist(mean(dots(n, 1, 13)), pt(n, 0)) < dist(mean(dots(n, 1, 13)), pt(n, 13)) && dist(mean(dots(n, 14, 22)), pt(n, 13)) < dist(mean(dots(n, 14, 22)), pt(n, 0)));
      ok(bad, scheme + " fans hub in the middle of its ring", dist(pt("fans", 0), mean(dots("fans", 1, 13))) < 6);
      const all = pics.concentric.dots.map((d) => d.slice(0, 2)), c = mean(all), far = all.map((q) => dist(q, c));
      ok(bad, scheme + " concentric middle node", far.indexOf(Math.min(...far)) === 0);
      ok(bad, scheme + " organic inside the frame", pics.organic.dots.every((d) => d[0] >= 0 && d[0] <= 132 && d[1] >= 0 && d[1] <= 88));
      colours.push(pics.organic.dots[1][3]);
    }
    ok(bad, "day and night dots differ", colours[0] !== colours[1] || colours);
    return verdict(bad);
  });
  await check("4.4 each layout places the nodes where it should, glides there (not a jump) and fits the view; Organic glides home to the places it kept", async () => {
    const p = await page({}, undefined, "?static"), s = await snapOf(p), hubs = idsOf(s, ["project", "collection"]), ids = s.nodes.map((n) => n.id), bad = [];
    const base = await where(p, ids), tf0 = await G(p, "(g) => g.transform()");
    for (const n of ["clusters", "fans", "tree", "concentric"]) {
      await pickVia(p, n); await wait(120);
      const mid = await where(p, ids); ok(bad, n + " glides (not a jump)", mid.some((q, i) => q && base[i] && dist(q, base[i]) > 1));
      const took = await still(p, ids); ok(bad, n + " settles within 1.5 s", took < 1500 || took); ok(bad, n + " button", (await text(p, B)) === LAYOUT[n][0]);
      if (n === "clusters" || n === "fans") ok(bad, n + " groups by project", (await grouping(p, s)) >= (n === "clusters" ? 0.9 : 0.8));
      if (n === "fans") { const at = await where(p, ids), m = membersOf(s); ok(bad, "fans first ring away from the hub", Math.min(...[...m].flatMap(([h, list]) => list.map((i) => { const a = at[ids.indexOf(h)], b = at[ids.indexOf(i)]; return a && b ? dist(a, b) : Infinity; }))) >= 12); }
      if (n === "concentric") { const top = await G(p, "(g, ids) => { const ns = ids.map((id) => g.nodeAt(id)).filter(Boolean), d = Math.max(...ns.map((x) => x.d)); return ns.filter((x) => x.d === d).map((x) => Math.hypot(x.x, x.y)); }", ids); ok(bad, "concentric: the most connected node in the middle", Math.min(...top) < 0.5); }
      if (n === "tree") { const root = await G(p, "(g) => g.root()"), at = await where(p, [root]); ok(bad, "tree: a hub is the root, in the middle", !!at[0] && Math.hypot(...at[0]) < 0.5 && hubs.includes(root)); }
      ok(bad, n + " fits the view", JSON.stringify(await G(p, "(g) => g.transform()")) !== JSON.stringify(tf0));
    }
    await pickVia(p, "organic"); const took = await still(p, ids); const back = await where(p, ids);
    ok(bad, "back to Organic glides home to the kept places", took < 1500 && back.every((q, i) => !q || !base[i] || dist(q, base[i]) < 1) || took);
    return verdict(bad);
  });
  await check("4.4 reduced motion: a layout change is a jump (the places are already final after 150 ms), and the Pause button stays hidden", async () => {
    const p = await page({ reducedMotion: "reduce" }, undefined, ""), s = await snapOf(p), ids = idsOf(s, ["prompt", "project"]);
    await pickVia(p, "fans"); await wait(150); const early = await where(p, ids); await wait(900); const late = await where(p, ids);
    return same([early.every((q, i) => !q || !late[i] || dist(q, late[i]) < 0.5), await p.locator("[data-lattice-motion]").count(), await text(p, B)], [true, 0, "Fans"]);
  });
  await check("4.5 4.6 L8-R17 the Tree's note and root: the best connected project or collection at first, then the chosen item; a name that ends with a full stop does not get a second one", async () => {
    const p = await page({}, undefined, "?static"), s = await snapOf(p), ids = idsOf(s, ["prompt", "studio", "document", "project", "collection"]), bad = [];
    await pickVia(p, "tree"); await still(p, ids);
    let root = await G(p, "(g) => g.root()");
    const say = (n) => `Root: ${n}${/[.!?…]$/.test(n) ? "" : "."} Pick another item to re-root.`, nameOf = (id) => s.nodes.find((n) => n.id === id).n;
    ok(bad, "default root is a hub", ["project", "collection"].includes(s.nodes.find((n) => n.id === root).t)); ok(bad, "default note", (await text(p, NOTE)) === say(nameOf(root)) || await text(p, NOTE));
    const named = s.nodes.filter((n) => n.t === "prompt" && n.n.endsWith(".")).slice(0, 3);
    ok(bad, "the test data has names that end with a full stop", named.length === 3);
    for (const n of named) {
      await p.locator("[data-search-box] input").fill(n.n); await wait(250); await p.keyboard.press("Enter"); await wait(300);
      const chosen = await G(p, "(g) => g.chosen()"); await still(p, ids);
      root = await G(p, "(g) => g.root()"); const at = await where(p, [chosen]), note = await text(p, NOTE);
      ok(bad, `re-rooted on ${n.n}`, root === chosen && Math.hypot(...at[0]) < 0.5 && note === say(nameOf(chosen)) && !note.includes("..") || [root, chosen, note]);
    }
    return verdict(bad);
  });
  await check("4.8 4.5 L8-R18 Focus is always Organic: the layout button keeps the chosen name, the note says why nothing changes and the label names the layout that is drawn; Back puts the arranged picture back as it was", async () => {
    const p = await page({}, undefined, "?static"), s = await snapOf(p), ids = idsOf(s, ["prompt", "project"]), out = [];
    const name = s.nodes.find((n) => n.t === "prompt").n;
    await pickVia(p, "clusters"); await still(p, ids); const before = await where(p, ids);
    await p.locator("[data-search-box] input").fill(name); await wait(250); await p.keyboard.press("Enter"); await wait(300);
    await p.locator("[data-act=focus]").click(); await wait(1500);
    out.push(await text(p, B), await text(p, NOTE), (await label(p)).includes("Organic layout:"), await p.locator("[data-focus-bar]").count());
    await pickVia(p, "tree"); await wait(400);
    out.push(await text(p, B), await text(p, NOTE), (await label(p)).includes("Organic layout:"));   // Tree with Focus: only the Focus line, no root
    await pickVia(p, "organic"); await wait(300); out.push(await p.locator(NOTE).count());   // Organic with Focus: nothing to say
    await pickVia(p, "clusters"); await wait(300);
    await p.locator("[data-focus-back]").click(); await still(p, ids); const after = await where(p, ids);
    out.push(await p.locator(NOTE).count(), (await label(p)).includes("Clusters layout:"), after.every((q, i) => !q || !before[i] || dist(q, before[i]) < 1.5) || "positions moved");
    return same(out, ["Clusters", "The focus view always uses Organic.", true, 1, "Tree", "The focus view always uses Organic.", true, 0, 0, true, true]);
  });
  await check("4.7 an arranged layout: a dragged node moves directly, Re-layout puts it back, and the groups hold with Similar off", async () => {
    const p = await page({}, undefined, "?static"), s = await snapOf(p), ids = idsOf(s, ["prompt", "project"]), out = [];
    await pickVia(p, "clusters"); await still(p, ids);
    const id = s.nodes.find((n) => n.t === "prompt" && n.d > 3).id, start = await where(p, [id]), tf = await G(p, "(g) => g.transform()"), sc = await screen(p, id);
    await p.mouse.move(sc.x, sc.y); await p.mouse.down(); await p.mouse.move(sc.x + 40, sc.y + 30, { steps: 6 }); await p.mouse.up(); await wait(300);
    const moved = await where(p, [id]);
    out.push(Math.abs(moved[0][0] - start[0][0] - 40 / tf.k) < 3 && Math.abs(moved[0][1] - start[0][1] - 30 / tf.k) < 3);
    await p.getByRole("button", { name: "Re-layout" }).click(); await still(p, ids); const back = await where(p, [id]);
    out.push(dist(back[0], start[0]) < 0.5);
    await p.locator(`${C} [data-line=similar]`).click(); await wait(500); await still(p, ids);
    out.push(await grouping(p, s) >= 0.9);
    return same(out, [true, true, true]);
  });
  await check("4.9 the layout is kept while the page is left and visited again (same places) and forgotten by a reload", async () => {
    const p = await page({}, undefined, "?static"), s = await snapOf(p), ids = idsOf(s, ["prompt", "project"]), out = [];
    await pickVia(p, "fans"); await still(p, ids); const before = await where(p, ids);
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { location.hash = "#/lattice"; }); await p.locator(B).waitFor(); await ready(p); await still(p, ids);
    const after = await where(p, ids); out.push(await text(p, B), (await label(p)).includes("Fans layout:"), after.every((q, i) => !q || !before[i] || dist(q, before[i]) < 1.5) || "places moved");
    await p.reload(); await p.locator(B).waitFor(); out.push(await text(p, B), (await label(p)).includes("Organic layout:"));
    return same(out, ["Fans", true, true, "Organic", true]);
  });
  await check("4.12 the dialog fits at 1180 x 560 and 400 x 500: inside the window, the five options scroll inside it, Close stays in view, the page does not scroll sideways", async () => {
    const out = [];
    for (const [w, h] of [[1180, 560], [400, 500]]) {
      const p = await page({ viewport: { width: w, height: h } }); await p.locator(B).scrollIntoViewIfNeeded(); await openDialog(p);
      out.push(await p.evaluate((D) => { const d = document.querySelector(D).getBoundingClientRect(), c = document.querySelector("[data-layout-close]").getBoundingClientRect(), sv = document.querySelector(`${D} [data-slot=scroll-area-viewport]`);
        return [d.top >= 0 && d.bottom <= innerHeight && d.left >= 0 && d.right <= innerWidth, sv.scrollHeight > sv.clientHeight, c.bottom <= innerHeight && c.top >= d.top, document.documentElement.scrollWidth <= innerWidth]; }, D));
    }
    return same(out, [[true, true, true, true], [true, true, true, true]]);
  });

  // ---- the big picture (4.11): 4,200 nodes, about 28,000 lines. Limits are "not clearly worse" than today's released app, measured the same way on this Mac (checklist, C4, line 4.11)
  const big = bigAnswer(), snapBig = big.snapshot, nodes = snapBig.nodes.map((n) => ({ id: n.id, t: n.t, d: n.d, r: 4 })), links = snapBig.edges.map(([a, b, k]) => ({ s: snapBig.nodes[a].id, t: snapBig.nodes[b].id, k }));
  await check("4.11 place() on 4,200 nodes: Clusters and Fans within 1.5 s (today 0.78 to 1.0 s), Tree within 100 ms (10 to 30 ms), Concentric within 50 ms (1 to 4 ms)", async () => {
    const root = nodes.find((n) => n.t === "prompt").id, t = {};
    for (const k of ["clusters", "fans", "tree", "concentric"]) { const x = []; for (let i = 0; i < 3; i++) { const t0 = performance.now(); place(k, { nodes, links, root }); x.push(performance.now() - t0); } t[k] = Math.min(...x); }
    console.log(`     place() best of 3: ${Object.entries(t).map(([k, v]) => `${k} ${Math.round(v)} ms`).join(", ")}`);
    return same([t.clusters < 1500, t.fans < 1500, t.tree < 100, t.concentric < 50], [true, true, true, true]);
  });
  await check("4.11 4.10 each layout on 4,200 nodes: settled within 1.5 times today's time (Clusters, Fans 3.2 s; Tree, Concentric, Organic 1.1 s), nothing blocks for 2 s, 50 fps and no long task once it is still, motion on", async () => {
    const p = await open("#/lattice", {}, ""); await ready(p);
    await p.route(/\/api\/kgraph$/, (r) => r.fulfill({ json: big }));
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { window.__lt = []; window.__f = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([e.startTime, e.duration]))).observe({ type: "longtask", buffered: true }); const f = () => { window.__f++; requestAnimationFrame(f); }; requestAnimationFrame(f);
      addEventListener("click", () => { window.__t0 = performance.now(); window.__l0 = window.__lt.length; }, true); location.hash = "#/lattice"; });
    await p.locator(view + " canvas").waitFor();
    const ids = snapBig.nodes.filter((_, i) => i % 11 === 0).map((n) => n.id);
    const watch = (max) => p.evaluate(async ([ids, max]) => {
      const g = document.querySelector("[data-lattice-view]").__graph, t0 = window.__t0 ?? performance.now(), l0 = window.__l0 ?? window.__lt.length, snap = () => ids.map((id) => { const n = g.nodeAt(id); return n ? n.x + n.y : 0; });
      let prev = snap(), calm = 0, last = performance.now(); const start = performance.now();
      while (performance.now() - start < max) { await new Promise((r) => setTimeout(r, 50)); const now = snap(); let mv = 0; now.forEach((v, i) => { mv = Math.max(mv, Math.abs(v - prev[i])); }); prev = now; if (mv > 0.05) { calm = 0; last = performance.now(); } else if (++calm >= 6) break; }
      const lt = window.__lt.slice(l0).map((x) => x[1]); return { ms: Math.round(last - t0), longest: Math.round(Math.max(0, ...lt)) };
    }, [ids, max]);
    const idle = () => p.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); const f0 = window.__f, l0 = window.__lt.length, t = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return { fps: (window.__f - f0) / ((performance.now() - t) / 1000), lt: window.__lt.length - l0 }; });
    await p.evaluate(() => { window.__t0 = 0; window.__l0 = 0; });
    const open0 = await watch(60000); const out = [], seen = [`organic settles ${Math.round(open0.ms / 1000)} s after the page was opened`];
    for (const [n, limit] of [["clusters", 3200], ["fans", 3200], ["tree", 1100], ["concentric", 1100], ["organic", 1100]]) {
      await p.locator(B).click(); await p.locator(D).waitFor(); await wait(200); await p.locator(opt(n)).click(); const w = await watch(60000), i = await idle();
      seen.push(`${n} ${w.ms} ms, longest ${w.longest} ms, ${i.fps.toFixed(0)} fps`);
      out.push([n, w.ms < limit, w.longest < 2000, i.fps >= 50, i.lt === 0]);
    }
    console.log("     big picture (4,200 nodes): " + seen.join("; "));
    return out.every((x) => x.slice(1).every(Boolean)) || out;
  });
  await check("4.13 a tick on the 4,200-node picture: the box shows its new state in the very next frame (under 150 ms), unticking and ticking again, in Fans and in Organic", async () => {
    const p = await open("#/lattice", {}, ""); await ready(p);
    await p.route(/\/api\/kgraph$/, (r) => r.fulfill({ json: big }));
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => {
      document.addEventListener("click", () => { const t0 = performance.now(); requestAnimationFrame(() => { window.__first = [Math.round(performance.now() - t0), document.querySelector("[data-lattice-controls] [data-type=prompt]").getAttribute("aria-checked")]; }); }, true);
      location.hash = "#/lattice";
    });
    await p.locator(view + " canvas").waitFor();
    const ids = snapBig.nodes.filter((_, i) => i % 11 === 0).map((n) => n.id), row = p.locator("[data-lattice-controls] [data-type=prompt]").first(), out = [], seen = [];
    const calm = () => p.evaluate(async (ids) => {   // the picture has stopped moving
      const g = document.querySelector("[data-lattice-view]").__graph, snap = () => ids.map((id) => { const n = g.nodeAt(id); return n ? n.x + n.y : 0; });
      let prev = snap(), still = 0; const start = performance.now();
      while (performance.now() - start < 60000 && still < 20) { await new Promise((r) => setTimeout(r, 100)); const now = snap(); still = now.every((v, i) => Math.abs(v - prev[i]) < 0.05) ? still + 1 : 0; prev = now; }
    }, ids);
    const click = async () => { await p.evaluate(() => { window.__first = null; }); await row.click(); await p.waitForFunction(() => window.__first !== null); return p.evaluate(() => window.__first); };
    for (const n of ["fans", "organic"]) {
      await p.locator(B).click(); await p.locator(D).waitFor(); await wait(200); await p.locator(opt(n)).click(); await calm();
      const off = await click(); await calm();
      const on = await click(); await calm();
      seen.push(`${n}: untick ${off[0]} ms, tick ${on[0]} ms`);
      out.push([n, off[0] < 150, off[1] === "false", on[0] < 150, on[1] === "true"]);
    }
    console.log("     first frame after a click: " + seen.join("; "));
    return out.every((x) => x.slice(1).every(Boolean)) || out;
  });
}
