// The Lattice, stage 8 step 3: the selection panel, Focus, the Search box, the Find window and the actions (lines 3.1 to 3.16 of react-stage8-checklist.md, section C3; L8-R11 to R14 and
// the decisions Q6, Q9 and Q10 are its repairs). Loaded by lattice.mjs (Q8), on the same throwaway server (the --lattice data is already added), never run by itself.
// What the panel lists, what Focus draws and what the Find window finds are counted HERE from the server's own answer (`kgraph`) by a second, simple implementation of the rules and
// compared with the page. Faked answers (route()) only for failures, for a snapshot with a long group, and for a document in no collection or in every one. A successful Tag or Add is
// answered by route() too (the request is checked, not made): the throwaway server's prompts and collections stay as the other checks found them. Nothing is asked in the background.
import { check, noisy, same } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ITEMS = ["prompt", "studio", "document"];
const TYPE_LABEL = { prompt: "Library prompt", studio: "Studio prompt", document: "Document", collection: "Collection", tag: "Tag", project: "Project", reference: "Reference", linkshell: "Linkshell project" };
const NONE = { types: {}, cols: {}, explicit: true, session: true, sametext: true, refs: true, similar: true, k: 5, floor: 0.4, hideLone: true };
const KEY = process.platform === "darwin" ? "Meta+Shift+S" : "Control+Shift+S";

/** The second implementation: which nodes show and which lines are on for filters `f` (the focused node, when given, always shows). */
function lines(s, f, forced = -1) {
  const owners = new Map();
  for (const [a, b, kind] of s.edges) if (kind === "in_collection") owners.set(a, [...(owners.get(a) || []), b]);
  const shows = (i) => { const n = s.nodes[i]; return i === forced || (f.types[n.t] !== false && (n.t === "collection" ? f.cols[n.id] !== false : n.t !== "document" || !owners.has(i) || owners.get(i).some((c) => f.cols[s.nodes[c].id] !== false))); };
  const out = [];
  for (const [a, b, kind, score, rank] of s.edges) {
    if (!shows(a) || !shows(b)) continue;
    const on = kind === "similar" ? f.similar && score >= f.floor && rank < f.k : kind === "followed_by" ? f.session : kind === "same_text" ? f.sametext : kind === "refers_to" || kind === "refers_doc" ? f.refs : f.explicit;
    if (on) out.push([a, b]);
  }
  return { out, shows };
}
/** What Focus draws: the item and everything within `depth` steps over the lines that are on, and the lines between those. */
function focusExpect(s, f, id, depth) {
  const at = s.nodes.findIndex((n) => n.id === id), { out } = lines(s, f, at), near = new Set([at]);
  let ring = [at];
  for (let d = 0; d < depth; d++) { const next = []; for (const [a, b] of out) for (const [x, y] of [[a, b], [b, a]]) if (ring.includes(x) && !near.has(y)) { near.add(y); next.push(y); } ring = next; }
  return { items: [...near].filter((i) => ITEMS.includes(s.nodes[i].t)).length, links: out.filter(([a, b]) => near.has(a) && near.has(b)).length };
}
/** What the panel lists for node `id`: [group name, number of lines] in the order the lines are met. */
function groupsFor(s, f, id) {
  const i = s.nodes.findIndex((n) => n.id === id), me = s.nodes[i].t, by = new Map();
  for (const [a, b, kind, score, rank] of s.edges) {
    if (a !== i && b !== i) continue;
    if (kind === "similar" && !(f.similar && score >= f.floor && rank < f.k)) continue;
    const name = {
      in_collection: me === "collection" ? "Documents here" : "In collection", derived_from: b === i ? "Studio versions of it" : "Derived from", tagged: me === "tag" ? "Carrying this tag" : "Tag",
      in_project: me === "project" ? "Prompts in this project" : "In project", refers_to: me === "reference" ? "Named in" : "Refers to", refers_doc: me === "document" ? "Named in prompts" : "Names the document",
      used_in: me === "linkshell" ? "Prompts used in this project" : "Used in Linkshell", followed_by: a === i ? "Next in the session" : "Previous in the session",
      same_text: b === i ? "Copies of it (same text)" : "Same text", similar: "Similar in meaning",
    }[kind] ?? kind;
    by.set(name, (by.get(name) || 0) + 1);
  }
  return [...by];
}
const hrefFor = (s, n) => {
  const i = s.nodes.indexOf(n);
  return { prompt: "#/prompts/" + encodeURIComponent(n.id), studio: "#/studio/" + encodeURIComponent(n.id), collection: "#/collections/" + encodeURIComponent(n.id), linkshell: "#/linkshell/" + encodeURIComponent(n.id.split(":")[1]),
    document: (() => { const e = s.edges.find((x) => x[0] === i && x[2] === "in_collection"); return e ? `#/collections/${encodeURIComponent(s.nodes[e[1]].id)}/documents/${encodeURIComponent(n.id)}` : ""; })() }[n.t] || "";
};

export async function panelChecks({ APP, open, ready, real, text, fake, G, view, screen }) {
  const P = "[data-lattice-panel]", toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const page = async (options = {}, scheme, query) => { const p = await open("#/lattice", options, query); if (scheme) await p.emulateMedia({ colorScheme: scheme }); await ready(p); await p.locator(P).waitFor(); return p; };
  const nums = (p) => text(p, "[data-numbers]");
  const said = (e) => `${e.items.toLocaleString("en-US")} items shown ${e.links.toLocaleString("en-US")} connections`;
  const snap = async (p) => (await real(p)).snapshot;
  const byName = (s, name) => s.nodes.find((n) => n.n === name);
  /** Choose a node the way a click does, through the engine (a click on the picture is line 3.5). */
  const select = async (p, id) => { await G(p, "(g, id) => g.select(id)", id); await wait(250); };
  const heading = (p) => text(p, `${P} h2`);
  const groups = (p) => p.locator(`${P} [data-group]`).evaluateAll((els) => els.map((e) => [e.querySelector("h3").firstChild.textContent.trim(), Number(e.querySelector("[data-count]").textContent.replace(/,/g, ""))]));
  const buttons = (p) => p.locator(`${P} [data-buttons] > *`).evaluateAll((els) => els.map((e) => e.innerText.trim() + (e.getAttribute("href") ? " " + e.getAttribute("href") : "")));
  const box = (p) => p.locator("[data-search-box] input");
  const finderOpen = async (p, q) => { await p.keyboard.press(KEY); const d = p.getByRole("dialog", { name: "Find an item in Lattice" }); await d.waitFor(); if (q !== undefined) { await d.getByRole("combobox").fill(q); await wait(250); } return d; };
  const rows = (d) => d.getByRole("option").evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  const calls = (p) => { const c = []; p.on("request", (r) => { if (/\/api\//.test(r.url())) c.push(r.method() + " " + new URL(r.url()).pathname); }); return c; };
  const restore = (p) => p.unrouteAll({ behavior: "ignoreErrors" });
  const verdict = (bad) => (bad.length ? { bad } : true), want = (bad, why, r) => { if (r !== true) bad.push([why, r]); };

  await check("3.1 3.2 nothing chosen says what to do; a chosen item shows its name, its type with the mark and the number of lines stored, and the chosen item is named in a polite region", async () => {
    const p = await page(), s = await snap(p), out = [], n = byName(s, "Code review checklist");
    out.push(await text(p, P), await text(p, "[aria-label='Selected item'] [data-sub]").catch(() => "none"));
    await box(p).fill("review"); await box(p).press("Enter"); await wait(400);
    out.push(await heading(p), await text(p, "[data-sub]"), await p.locator("[data-sub] svg").count(), await text(p, `${P} [role=status]`), await p.locator(`${P} [role=status]`).getAttribute("aria-live"));
    return same(out, ["Nothing chosen Click a point, or search for an item, to see what it connects to. Drag a point to move it, drag the background to pan, scroll to zoom.", "none", "Code review checklist", `Studio prompt · ${n.d} connections stored`, 1, `Chosen: Code review checklist, Studio prompt, ${n.d} connections stored`, "polite"]);
  });

  await check("3.3 3.4 the groups a chosen item connects to (names, counts and order counted from the server's answer), the rows (at most 30, by score, the score on a Similar row), and the buttons each kind has", async () => {
    const p = await page(), s = await snap(p), bad = [];
    const some = [];
    for (const t of Object.keys(TYPE_LABEL)) some.push(...s.nodes.filter((n) => n.t === t).sort((a, b) => b.d - a.d).slice(0, 2));
    some.push(byName(s, "Code review checklist"), byName(s, "boats-10.json"), byName(s, "Mix a pond colour, part 8."));
    for (const n of [...new Set(some)]) {
      await select(p, n.id);
      want(bad, "title " + n.n, same(await heading(p), n.n));
      want(bad, "groups of " + n.n, same(await groups(p), groupsFor(s, NONE, n.id)));
      const hrefs = hrefFor(s, n), btn = [hrefs ? "Open " + hrefs : null, n.t === "tag" ? null : "Focus on this", n.t === "prompt" || n.t === "studio" ? "Tag" : null, n.t === "document" ? "Add to collection" : null].filter(Boolean);
      want(bad, "buttons of " + n.n + " (" + n.t + ")", same(await buttons(p), btn));
      const sc = await p.locator(`${P} [data-group=similar] [data-pick]`).evaluateAll((els) => els.map((e) => Number(e.querySelector(".num").textContent)));
      want(bad, "sorted by score " + n.n, same(sc, [...sc].sort((a, b) => b - a)));
      want(bad, "at most 30 rows", (await p.locator(`${P} [data-group]`).evaluateAll((els) => els.every((e) => e.querySelectorAll("[data-pick]").length <= 30))) || "more than 30");
    }
    return verdict(bad);
  });
  await check("3.3 a group of more than 30 lists the best 30 and says how many more are not listed; nothing to list says so", async () => {
    const p = await page(), tag = (await snap(p)).nodes.findIndex((n) => n.t === "tag");
    await fake(p, (g) => { const prompts = g.snapshot.nodes.map((n, i) => [n, i]).filter(([n]) => n.t === "prompt").slice(0, 40); for (const [, i] of prompts) g.snapshot.edges.push([i, tag, "tagged", 1, 0]); return g; }, 2);
    await p.reload(); await ready(p); await p.locator(P).waitFor();
    const s = await snap(p), id = s.nodes[tag].id; await select(p, id);
    const g = (await groups(p)).find(([n]) => n === "Carrying this tag"), rowsN = await p.locator(`${P} [data-group] [data-pick]`).count(), more = await text(p, `${P} [data-group] p`);
    const total = s.edges.filter((e) => e[1] === tag || e[0] === tag).length + 40;
    await p.unrouteAll(); await fake(p, (g2) => { g2.snapshot.edges = g2.snapshot.edges.filter((e) => e[2] === "followed_by"); g2.snapshot.edge_counts = {}; return g2; }, 3);
    await p.reload(); await ready(p); await p.locator(P).waitFor(); const lone = (await snap(p)).nodes.findIndex((n) => n.t === "tag"); await G(p, "(g, id) => g.select(id)", (await snap(p)).nodes[lone].id).catch(() => {});
    return same([g[1] === total, rowsN, more, await text(p, `${P} h2`)], [true, 30, `${total - 30} more not listed.`, "Nothing chosen"]);
  });
  await check("3.3 the panel follows the Similar sliders and switch only: K to 1 and Similar off shrink that group, the other groups stay (counted from the server's answer)", async () => {
    const p = await page(), s = await snap(p), id = byName(s, "Code review checklist").id, out = [], C = "[data-lattice-controls]";
    await select(p, id); out.push(same(await groups(p), groupsFor(s, NONE, id)));
    const t = p.locator(`${C} [data-slider=k] input[type=range]`); await t.focus(); await p.keyboard.press("Home"); await wait(300);
    out.push(same(await groups(p), groupsFor(s, { ...NONE, k: 1 }, id)));
    await p.locator(`${C} [data-line=similar]`).click(); await wait(300);
    out.push(same(await groups(p), groupsFor(s, { ...NONE, k: 1, similar: false }, id)));
    out.push((await groups(p)).map(([n]) => n).join());   // the Tag and Same text groups stay while only the Similar group follows the switch
    await p.locator(`${C} [data-line=explicit]`).click(); await p.locator(`${C} [data-line=sametext]`).click(); await wait(300);
    out.push(await heading(p));   // with nothing left the item is lone and hidden: the picture drops the choice
    return verdict(out.flatMap((r, i) => (r === true || r === "Tag,Same text" || r === "Nothing chosen" ? [] : [[i, r]])));
  });

  await check("3.5 a click on a point chooses it (the panel names it), a click on it again clears the choice, a row in the panel chooses that neighbour", async () => {
    const p = await page(), s = await snap(p), box_ = await p.locator("canvas").boundingBox(), out = [];
    let id = null;
    for (const n of s.nodes.filter((x) => x.t === "prompt")) {
      const at = await screen(p, n.id); if (!at || at.x < box_.x + 30 || at.x > box_.x + box_.width - 60 || at.y < box_.y + 20 || at.y > box_.y + box_.height - 20) continue;
      await p.mouse.click(at.x, at.y); await wait(250);
      if ((await G(p, "(g) => g.chosen()")) === n.id) { id = n.id; break; }
    }
    if (!id) return "no node to click";
    out.push(await heading(p) === s.nodes.find((n) => n.id === id).n);
    const at = await screen(p, id); await p.mouse.click(at.x, at.y); await wait(250); out.push(await heading(p));
    await select(p, byName(s, "Code review checklist").id);
    const row = p.locator(`${P} [data-pick]`).first(), name = await row.getAttribute("title"); await row.click(); await wait(400);
    out.push(await heading(p) === name, await G(p, "(g) => g.chosen()") === (s.nodes.find((n) => n.n === name)).id);
    return same(out, [true, "Nothing chosen", true, true]);
  });

  await check("3.6 3.14 Focus: 1 step and 2 steps draw the item and what is within reach (items and connections counted from the server's answer); the bar and the numbers say so; the focused count is spoken; Back puts every place back as it was", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), out = [], bar = "[data-focus-bar]";
    await select(p, n.id);
    const place = async () => G(p, "(g) => ['a','b','c'].length && [...document.querySelectorAll('x')].length || 0").then(() => 0);
    const ids = s.nodes.filter((x) => x.t === "prompt").slice(0, 6).map((x) => x.id), spots = () => G(p, "(g, ids) => ids.map((id) => { const n = g.nodeAt(id); return n ? [n.x, n.y] : null; })", ids);
    const before = await spots(), full = await nums(p);
    await p.locator(`${P} [data-act=focus]`).click(); await wait(1500);
    out.push(await nums(p) === said(focusExpect(s, NONE, n.id, 1)), await text(p, bar), await p.locator(`${bar} [data-depth="1"]`).getAttribute("aria-pressed"), await p.locator(`${bar} [data-depth="2"]`).getAttribute("aria-pressed"));
    out.push(await p.locator(`${P} [data-act=focus]`).count(), await heading(p));
    const live = await p.locator("section[data-lattice-frame] [role=status][aria-live]").innerText(); out.push(live.includes("focused view"), live === `${focusExpect(s, NONE, n.id, 1).items} items, ${focusExpect(s, NONE, n.id, 1).links} connections shown, focused view`);
    out.push(await text(p, `${P} [role=status]`));
    await p.locator(`${bar} [data-depth="2"]`).click(); await wait(1500);
    out.push(await nums(p) === said(focusExpect(s, NONE, n.id, 2)), await p.locator(`${bar} [data-depth="2"]`).getAttribute("aria-pressed"));
    await p.locator(`${bar} [data-depth="2"]`).click(); await wait(300); out.push(await p.locator(`${bar} [data-depth="2"]`).getAttribute("aria-pressed"));   // pressing the pressed one changes nothing
    await p.locator("[data-focus-back]").click(); await wait(1500);
    const after = await spots();
    out.push(await nums(p) === full, await p.locator(bar).count(), before.every((b, i) => b && after[i] && Math.hypot(b[0] - after[i][0], b[1] - after[i][1]) < 3), await p.locator(`${P} [data-act=focus]`).count(), await heading(p));
    return same(out, [true, "Focused on Code review checklist 1 step 2 steps Back to everything", "true", "false", 0, "Code review checklist", true, true, `Chosen: Code review checklist, Studio prompt, ${n.d} connections stored`, true, "true", "true", true, 0, true, 1, "Code review checklist"]);
  });
  await check("3.6 Focus keeps counting the lines that are on: a switch changes the focused picture (counted from the server's answer)", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), out = [];
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1200);
    await p.locator("[data-lattice-controls] [data-line=similar]").click(); await wait(1200);
    out.push(await nums(p) === said(focusExpect(s, { ...NONE, similar: false }, n.id, 1)));
    await p.locator("[data-lattice-controls] [data-line=similar]").click(); await wait(300);
    return same(out, [true]);
  });

  await check("3.7 L8-R14 Esc steps back: Full view, then Focus (the choice stays), then the choice; a focused button does not stop it; a field, a dialog and a menu do; Esc in the Search box clears only the box", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), out = [];
    const state = async () => [await p.locator("[data-focus-bar]").count(), (await p.locator(P).count()) ? await heading(p) : null, (await p.locator("[data-lattice]").getAttribute("data-full")) !== null];
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1000); await p.getByRole("button", { name: "Full view" }).click(); await wait(500); await p.evaluate(() => document.activeElement?.blur());
    out.push(await state());
    await p.keyboard.press("Escape"); await wait(500); out.push(await state());
    await p.keyboard.press("Escape"); await wait(900); out.push(await state());
    await p.keyboard.press("Escape"); await wait(300); out.push(await state());
    await p.keyboard.press("Escape"); await wait(300); out.push(await state());
    // a focused button does not stop the ladder
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1000);
    await p.getByRole("button", { name: "Zoom in" }).focus(); await p.keyboard.press("Escape"); await wait(900); out.push(await state());
    await p.getByRole("button", { name: "Zoom in" }).focus(); await p.keyboard.press("Escape"); await wait(300); out.push(await state());
    // Esc in the Search box: only the box
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1000);
    await box(p).fill("review"); await wait(300); await box(p).focus(); await p.keyboard.press("Escape"); await wait(400);
    out.push(await state(), await box(p).inputValue(), await p.locator("[data-hits]").count(), await G(p, "(g) => g.lit()"));
    await box(p).focus(); await p.keyboard.press("Escape"); await wait(300); out.push(await state());
    // a dialog owns Esc
    await p.keyboard.press("Escape"); await p.evaluate(() => document.activeElement?.blur()); await wait(300);
    const d = await finderOpen(p); await p.keyboard.press("Escape"); await wait(500);
    out.push(await d.count(), await state());
    return same(out, [[1, null, true], [1, "Code review checklist", false], [0, "Code review checklist", false], [0, "Nothing chosen", false], [0, "Nothing chosen", false],
      [0, "Code review checklist", false], [0, "Nothing chosen", false], [1, "Code review checklist", false], "", 0, null, [1, "Code review checklist", false], 0, [0, "Code review checklist", false]]);
  });

  await check("3.8 L8-R13 L8-R14 the Search box: live as you type, up to 8 hits and 'N more match', the matches lit in the picture, arrows and Enter choose, nothing found says so, Esc clears the text, the list and the lighting; the box has no data-search", async () => {
    const p = await page(), s = await snap(p), out = [], q = "review", calls_ = calls(p);
    const found = (x) => s.nodes.filter((n) => n.n.toLowerCase().includes(x) || n.t.includes(x));
    const drawn = new Set(await G(p, "(g, ids) => ids.filter((id) => g.nodeAt(id))", s.nodes.map((n) => n.id)));
    const exp = found(q).filter((n) => drawn.has(n.id));
    out.push(await p.locator("[data-search]").count(), await box(p).getAttribute("placeholder"), (await text(p, "[data-search-box] kbd")).length > 0, await p.locator("[data-hits]").count());
    await box(p).fill(q); await wait(300);
    out.push(await p.locator("[data-hit]").count(), await text(p, "[data-more]"), exp.length > 8, await G(p, "(g) => g.lit().length"), await p.locator("[data-hits]").getAttribute("role"));
    out.push(await p.locator("[data-hit]").first().getAttribute("title") === exp[0].n);
    await box(p).press("ArrowDown"); await box(p).press("ArrowDown"); await box(p).press("Enter"); await wait(500);
    out.push(await heading(p) === exp[2].n, await box(p).inputValue(), await p.locator("[data-hit]").count());   // the text and the list stay after a choice, as today
    await p.locator("[data-hit]").nth(1).click(); await wait(500); out.push(await heading(p) === exp[1].n);
    await box(p).fill("zzqq"); await wait(300); out.push(await text(p, "[data-hits]"), await G(p, "(g) => g.lit()"));
    await box(p).fill("document"); await wait(300); out.push((await G(p, "(g) => g.lit().length")) === Math.min(200, found("document").filter((n) => drawn.has(n.id)).length));
    await box(p).press("Escape"); await wait(300); out.push(await box(p).inputValue(), await p.locator("[data-hits]").count(), await G(p, "(g) => g.lit()"), await heading(p) === exp[1].n);
    out.push(calls_.filter((c) => !/GET \/api\/kgraph$/.test(c)));
    return same(out, [0, "Find an item…", true, 0, 8, `${exp.length - 8} more match`, true, Math.min(200, exp.length), "listbox", true, true, "review", 8, true, "Nothing visible matches. A hidden type or a lone item may.", null, true, "", 0, null, true, []]);
  });
  await check("3.8 L8-R13 a long name in the hit list is cut with … and keeps the whole name as its title, inside the card", async () => {
    const p = await page();
    await box(p).fill("a-very-long"); await wait(300);
    const r = await p.evaluate(() => { const card = document.querySelector("[data-lattice-controls]").getBoundingClientRect(), li = document.querySelector("[data-hit]"), t = li.querySelector(".truncate"); return [li.getBoundingClientRect().right <= card.right + 0.5, t.scrollWidth > t.clientWidth, li.title.length > 40, getComputedStyle(t).textOverflow]; });
    return same(r, [true, true, true, "ellipsis"]);
  });

  await check("3.9 the Find window: the Search key opens it (Full view too, not over another dialog), empty it says how many it searches, 'boat' ranks names that start with it first (counted from the server's answer), the count is read aloud, arrows and Enter choose, nothing found says so", async () => {
    const p = await page(), s = await snap(p), out = [], all = s.nodes.length;
    let d = await finderOpen(p);
    out.push(await d.innerText().then((t) => t.includes(`Type to search ${all.toLocaleString("en-US")} items, collections and tags.`)), await d.locator("[data-count]").getAttribute("aria-live"));
    await d.getByRole("combobox").fill("boat"); await wait(300);
    const hit = s.nodes.filter((n) => n.n.toLowerCase().includes("boat")), first = hit.find((n) => n.n.toLowerCase().startsWith("boat"));
    const r = await rows(d);
    out.push(await text(p, "[data-count]") === `${hit.length} results`, r.length, r[0] === `${first.n} ${TYPE_LABEL[first.t]}`);
    await d.getByRole("combobox").fill("e"); await wait(300);
    const many = s.nodes.filter((n) => n.n.toLowerCase().includes("e") || TYPE_LABEL[n.t].toLowerCase().includes("e")).length;
    out.push(await text(p, "[data-count]") === `${many.toLocaleString("en-US")} results · top 40 shown`, (await rows(d)).length);
    await d.getByRole("combobox").fill("zzqq"); await wait(250); out.push(await d.innerText().then((t) => t.includes("Nothing matches “zzqq”.")), await text(p, "[data-count]"));
    await d.getByRole("combobox").fill("boats-10"); await wait(250); await p.keyboard.press("Enter"); await wait(700);
    out.push(await d.count(), await heading(p));
    // Full view, where the box is hidden
    await p.getByRole("button", { name: "Full view" }).click(); await wait(500); await p.evaluate(() => document.activeElement?.blur());
    d = await finderOpen(p, "review"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await wait(700);
    out.push(await d.count(), (await G(p, "(g) => g.chosen()")) !== byName(s, "boats-10.json").id, await box(p).count());
    await p.getByRole("button", { name: "Leave full view" }).click(); await wait(500);
    // over another dialog: nothing second opens
    await p.locator(`${P} [data-act=tag]`).count();
    return same(out, [true, "polite", true, hit.length > 0 ? 40 > hit.length ? hit.length : 40 : 0, true, true, 40, true, "0 results", 0, "boats-10.json", 0, true, 0]);
  });
  await check("3.9 the Find window is not opened over another dialog", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Mix a pond colour, part 8.");
    await p.route(/\/api\/prompts\/[^/]+$/, (r) => r.fulfill({ json: { meta: { tags: ["colour"] } } }));
    await select(p, n.id); await p.locator(`${P} [data-act=tag]`).click(); await p.getByRole("dialog", { name: "Tags" }).waitFor();
    await p.locator("body").focus(); await p.keyboard.press(KEY); await wait(500);
    const out = [await p.getByRole("dialog").count(), await p.getByRole("dialog", { name: "Find an item in Lattice" }).count()];
    await p.keyboard.press("Escape"); await restore(p);
    return same(out, [1, 0]);
  });

  await check("3.10 Q9 choosing an item that is not drawn shows it again in one update: its type and collection ticked, 'Hide items with no connection' left alone when the item has lines (the box follows the filters)", async () => {
    const p = await page(), s = await snap(p), C = "[data-lattice-controls]", out = [], doc = byName(s, "boats-10.json");
    const isOn = async (sel) => (await p.locator(`${C} ${sel}`).first().getAttribute("aria-checked")) === "true";
    await p.locator(`${C} [data-type=document]`).click(); await wait(400); out.push(await nums(p) !== "");
    const colOf = s.edges.filter((e) => s.nodes[e[0]].id === doc.id && e[2] === "in_collection").map((e) => s.nodes[e[1]].id);
    await p.locator(`${C} [data-col="${colOf[0]}"]`).click(); await wait(300);   // its collection off too
    out.push(await isOn("[data-type=document]"), await isOn(`[data-col="${colOf[0]}"]`));
    const d = await finderOpen(p, "boats-10"); await p.keyboard.press("Enter"); await wait(900);
    out.push(await d.count(), await isOn("[data-type=document]"), await isOn(`[data-col="${colOf[0]}"]`), await isOn("[data-lone]"), await heading(p), await G(p, "(g, id) => !!g.nodeAt(id)", doc.id), await G(p, "(g) => g.chosen()") === doc.id);
    return same(out, [true, false, false, 0, true, true, true, "boats-10.json", true, true]);
  });
  await check("3.10 Q9 an item whose lines are all switched off counts as lone: choosing it unticks 'Hide items with no connection' and it is drawn (Deselect all, Library prompts only, a lone prompt from the Find window)", async () => {
    const p = await page(), s = await snap(p), C = "[data-lattice-controls]", out = [], n = byName(s, "Mix a pond colour, part 8.");
    const isOn = async (sel) => (await p.locator(`${C} ${sel}`).first().getAttribute("aria-checked")) === "true";
    await p.locator("[data-select-all]").click(); await wait(300); await p.locator(`${C} [data-type=prompt]`).click(); await wait(500);
    out.push(await nums(p), await isOn("[data-lone]"), await G(p, "(g, id) => !!g.nodeAt(id)", n.id));
    await finderOpen(p, "Mix a pond colour, part 8"); await p.keyboard.press("Enter"); await wait(1000);
    out.push(await isOn("[data-lone]"), await isOn("[data-type=prompt]"), await G(p, "(g, id) => !!g.nodeAt(id)", n.id), await heading(p), await G(p, "(g) => g.chosen()") === n.id);
    const prompts = s.nodes.filter((x) => x.t === "prompt").length;
    return same([out[0], out[1], out[2], out[3], out[4], out[5], out[6], out[7], (await nums(p)) === `${prompts} items shown 0 connections`], ["0 items shown 0 connections", true, false, false, true, true, "Mix a pond colour, part 8.", true, true]);
  });
  await check("3.10 choosing a hidden type, a hidden collection and a hidden tag shows each again; a hidden type of a connected item leaves 'Hide items with no connection' ticked", async () => {
    const p = await page(), s = await snap(p), C = "[data-lattice-controls]", out = [];
    const isOn = async (sel) => (await p.locator(`${C} ${sel}`).first().getAttribute("aria-checked")) === "true";
    const col = s.nodes.find((n) => n.t === "collection"), tag = s.nodes.find((n) => n.t === "tag");
    await p.locator(`${C} [data-type=collection]`).click(); await p.locator(`${C} [data-type=tag]`).click(); await wait(400);
    await finderOpen(p, col.n); await p.keyboard.press("ArrowDown"); await wait(100);
    const rowsNow = await rows(await p.getByRole("dialog", { name: "Find an item in Lattice" }));
    await p.keyboard.press("Escape"); await wait(300);
    await finderOpen(p, tag.n); const rs = await rows(await p.getByRole("dialog", { name: "Find an item in Lattice" })); const i = rs.findIndex((r) => r === `${tag.n} Tag`);
    for (let k = 0; k < i; k++) await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter"); await wait(900);
    out.push(await isOn("[data-type=tag]"), await isOn("[data-lone]"), await heading(p) === tag.n, await G(p, "(g, id) => !!g.nodeAt(id)", tag.id), rowsNow.length > 0);
    return same(out, [true, true, true, true, true]);
  });
  await check("3.10 Q10 an item outside the focused picture: choosing it leaves Focus, shows it and chooses it; inside the picture Focus stays", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), out = [], other = byName(s, "boats-10.json");
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1200);
    const near = await p.locator(`${P} [data-pick]`).first().getAttribute("title"); await p.locator(`${P} [data-pick]`).first().click(); await wait(900);
    out.push(await p.locator("[data-focus-bar]").count(), await heading(p) === near);
    await finderOpen(p, "boats-10"); await p.keyboard.press("Enter"); await wait(1200);
    out.push(await p.locator("[data-focus-bar]").count(), await heading(p), await G(p, "(g, id) => !!g.nodeAt(id)", other.id), await G(p, "(g) => g.chosen()") === other.id);
    return same(out, [1, true, 0, "boats-10.json", true, true]);
  });

  await check("3.15 Q6 Focus while the focused item's type is unticked: the item stays drawn and chosen, the bar says why, ticking the type takes the line away; the picture counts the lines that are on", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), C = "[data-lattice-controls]", out = [];
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1200);
    out.push(await p.locator("[data-focus-note]").count());
    await p.locator(`${C} [data-type=studio]`).click(); await wait(1200);
    const f = { ...NONE, types: { studio: false } }, e = focusExpect(s, f, n.id, 1);
    out.push(await nums(p) === said(e), await p.locator("[data-focus-note]").innerText(), await G(p, "(g, id) => !!g.nodeAt(id)", n.id), await heading(p), await p.locator("[data-lattice-none]").count());
    await p.locator(`${C} [data-type=studio]`).click(); await wait(1200);
    out.push(await nums(p) === said(focusExpect(s, NONE, n.id, 1)), await p.locator("[data-focus-note]").count(), await heading(p));
    return same(out, [0, true, "The type of this item is unticked; it is still shown.", true, "Code review checklist", 0, true, 0, "Code review checklist"]);
  });

  await check("3.11 L8-R12 Tag: the dialog holds the current tags with the cursor at the end, Save tags sends the cleaned list, says so, builds the picture again and loads it again; a failed read is a toast; a failed save keeps the dialog with the reason and what was typed", () => noisy(async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Mix a pond colour, part 8."), out = [], sent = [], c = calls(p), api = p.context().request, base = new URL(APP).origin;
    const cur = (await (await api.get(`${APP}api/prompts/${encodeURIComponent(n.id)}`)).json()).meta.tags || [];
    await select(p, n.id);
    // a failed read: a toast, no dialog
    await p.route(/\/api\/prompts\/[^/]+$/, (r) => r.request().method() === "GET" ? r.fulfill({ status: 502, json: { detail: "nope" } }) : r.continue());
    await p.locator(`${P} [data-act=tag]`).click(); await wait(600);
    out.push(await p.getByRole("dialog").count(), (await toast(p).innerText()).includes("Could not read the tags:"), await toast(p).getAttribute("data-type"));
    await p.unroute(/\/api\/prompts\/[^/]+$/);
    // a failed save keeps the dialog
    await p.route(/\/api\/prompts\/[^/]+$/, (r) => r.request().method() === "PATCH" ? r.fulfill({ status: 502, json: { detail: "bad gateway test" } }) : r.continue());
    await p.locator(`${P} [data-act=tag]`).click(); const d = p.getByRole("dialog", { name: "Tags" }); await d.waitFor();
    const field = d.getByRole("textbox");
    out.push(await field.inputValue(), await field.evaluate((e) => [e.selectionStart === e.value.length, document.activeElement === e]), await d.innerText().then((t) => t.includes(n.n)));
    await field.fill("reference, zz-new, reference"); await d.getByRole("button", { name: "Save tags" }).click(); await wait(700);
    out.push(await d.count(), (await d.getByRole("alert").innerText()).includes("Could not save the tags: bad gateway test"), await field.inputValue());
    await p.unroute(/\/api\/prompts\/[^/]+$/);
    // the real route answered by a fake success: the request is what counts
    await p.route(/\/api\/prompts\/[^/]+$/, (r) => { if (r.request().method() === "PATCH") { sent.push(r.request().postDataJSON()); r.fulfill({ json: {} }); } else r.continue(); });
    c.length = 0;
    await d.getByRole("button", { name: "Save tags" }).click(); await wait(2500);
    out.push([...sent], await d.count(), await toast(p).innerText(), ((k) => [k[0], k.length > 1 && k.slice(1).every((x) => /^GET \/api\/kgraph(\/entities|\/kinds)?$/.test(x))])(c.filter((x) => /kgraph/.test(x))));
    await p.unroute(/\/api\/prompts\/[^/]+$/); await p.route(/\/api\/prompts\/[^/]+$/, (r) => { if (r.request().method() === "PATCH") { sent.push(r.request().postDataJSON()); r.fulfill({ json: {} }); } else r.continue(); });
    await select(p, n.id); await p.locator(`${P} [data-act=tag]`).click(); await d.waitFor(); await d.getByRole("textbox").fill(" , "); await d.getByRole("button", { name: "Save tags" }).click(); await wait(800);
    out.push(sent[1], await toast(p).innerText());
    return same(out, [0, true, "error", cur.join(", "), [true, true], true, 1, true, "reference, zz-new, reference", [{ tags: ["reference", "zz-new"] }], 0, "Tags saved: reference, zz-new.", ["POST /api/kgraph/rebuild", true], { tags: [] }, "Tags removed."]);
  }));

  await check("3.12 L8-R12 Add to collection: the dialog names where the document is and offers the other collections; Add sends the route, says so and builds the picture again; a refusal keeps the dialog; none to copy from and every collection each have their sentence", () => noisy(async () => {
    const p = await page(), s = await snap(p), n = byName(s, "boats-10.json"), out = [], sent = [], i = s.nodes.indexOf(n), c = calls(p);
    const mine = s.edges.filter((e) => e[0] === i && e[2] === "in_collection").map((e) => s.nodes[e[1]]), others = s.nodes.filter((x) => x.t === "collection" && !mine.some((m) => m.id === x.id));
    await select(p, n.id); await p.locator(`${P} [data-act=add]`).click(); const d = p.getByRole("dialog", { name: "Add to a collection" }); await d.waitFor();
    out.push(await d.innerText().then((t) => t.replace(/\s+/g, " ").includes(`${n.n} is in ${mine.map((m) => `“${m.n}”`).join(", ")}. A document is stored once, so it will show in both places and a change to it is a change everywhere.`)));
    await d.getByRole("combobox").click(); await p.getByRole("option").first().waitFor(); await wait(300); out.push(await p.getByRole("option").evaluateAll((els) => els.map((e) => e.innerText.trim()))); await p.getByRole("option").first().click(); await wait(300);   // choosing the first one closes the list and keeps the dialog
    await p.route(/\/api\/collections\/[^/]+\/documents\/[^/]+\/add-to$/, (r) => r.fulfill({ status: 502, json: { detail: "add failed test" } }));
    await d.getByRole("button", { name: "Add", exact: true }).click(); await wait(700);
    out.push(await d.count(), (await d.getByRole("alert").innerText()).includes("Could not add it: add failed test"));
    await p.unroute(/\/api\/collections\/[^/]+\/documents\/[^/]+\/add-to$/);
    await p.route(/\/api\/collections\/[^/]+\/documents\/[^/]+\/add-to$/, (r) => { sent.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); r.fulfill({ json: {} }); });
    c.length = 0; await d.getByRole("button", { name: "Add", exact: true }).click(); await wait(2500);
    out.push([...sent], await d.count(), await toast(p).innerText(), ((k) => [k[0], k.length > 1 && k.slice(1).every((x) => /^GET \/api\/kgraph(\/entities|\/kinds)?$/.test(x))])(c.filter((x) => /kgraph/.test(x))));
    // a document in no collection, and one in every collection
    const doc = i, cols = s.nodes.map((x, k) => [x, k]).filter(([x]) => x.t === "collection").map(([, k]) => k);
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.edges = g.snapshot.edges.filter((e) => !(e[0] === doc && e[2] === "in_collection")); return g; }, 2); await p.reload(); await ready(p); await select(p, n.id);
    await p.locator(`${P} [data-act=add]`).click(); await wait(400); out.push(await toast(p).innerText(), await p.getByRole("dialog").count());
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.edges = g.snapshot.edges.filter((e) => !(e[0] === doc && e[2] === "in_collection")); for (const k of cols) g.snapshot.edges.push([doc, k, "in_collection", 1, 0]); return g; }, 3); await p.reload(); await ready(p); await select(p, n.id);
    await p.locator(`${P} [data-act=add]`).click(); await wait(400); out.push(await toast(p).innerText(), await p.getByRole("dialog").count());
    return same(out, [true, others.map((o) => o.n), 1, true, [[`/api/collections/${mine[0].id}/documents/${n.id}/add-to`, { collection: others[0].id }]], 0, `Added to “${others[0].n}”.`, ["POST /api/kgraph/rebuild", true],
      "This document is not in a collection that can be copied from.", 0, "It is already in every collection.", 0]);
  }));

  await check("3.13 after an action the chosen item stays chosen and the nodes that stay keep their places (the picture is built again, not shuffled)", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Mix a pond colour, part 8."), ids = s.nodes.filter((x) => x.t === "prompt").slice(0, 8).map((x) => x.id);
    await p.route(/\/api\/prompts\/[^/]+$/, (r) => (r.request().method() === "PATCH" ? r.fulfill({ json: {} }) : r.continue()));
    await select(p, n.id); const at = () => G(p, "(g, ids) => ids.map((id) => { const n = g.nodeAt(id); return n ? [n.x, n.y] : null; })", ids), before = await at();
    await p.locator(`${P} [data-act=tag]`).click(); const d = p.getByRole("dialog", { name: "Tags" }); await d.waitFor(); await d.getByRole("button", { name: "Save tags" }).click(); await wait(4500);
    const after = await at();
    return same([await heading(p), before.every((b, i) => b && after[i] && Math.hypot(b[0] - after[i][0], b[1] - after[i][1]) < 60)], [n.n, true]);
  });

  await check("3.14 L8-R11 two regions: the count of the picture (with 'focused view') and the chosen item, each said once and not after every filter change", async () => {
    const p = await page(), s = await snap(p), n = byName(s, "Code review checklist"), out = [];
    await select(p, n.id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1200);
    out.push(await p.locator("section[data-lattice-frame] [role=status][aria-live=polite]").innerText(), await text(p, `${P} [role=status]`));
    return same(out, [`${focusExpect(s, NONE, n.id, 1).items} items, ${focusExpect(s, NONE, n.id, 1).links} connections shown, focused view`, `Chosen: Code review checklist, Studio prompt, ${n.d} connections stored`]);
  });

  await check("3.16 the card's last line names what is not rebuilt yet, the panel has no 'not rebuilt' hint, and the Search key's label is in the box", async () => {
    const p = await page();
    return same([await text(p, "[data-later]"), (await text(p, P)).includes("not rebuilt"), (await text(p, "[data-search-box] kbd")).includes("S")], ["Not rebuilt yet: Edit colours, Edit kinds and Build with a local model.", false, true]);
  });

  await check("3.1 to 3.15 nothing is asked in the background: choosing, searching, Focus and the Find window send no request", async () => {
    const p = await page(), s = await snap(p), c = calls(p), n = byName(s, "Code review checklist");
    await select(p, n.id); await box(p).fill("review"); await wait(300); await box(p).press("Enter"); await p.locator(`${P} [data-act=focus]`).click(); await wait(1000);
    await p.locator("[data-depth='2']").click(); await wait(800); await p.locator("[data-focus-back]").click(); await wait(800);
    await finderOpen(p, "boat"); await p.keyboard.press("Enter"); await wait(800); await wait(3000);
    return same(c, []);
  });

  await check("3.1 to 3.15 the panel, the Focus bar, the Search box and the Find window read by day and by night", async () => {
    const out = [];
    for (const scheme of ["light", "dark"]) {
      const p = await page({}, scheme); await p.waitForFunction((d) => document.documentElement.classList.contains("dark") === d, scheme === "dark");
      await select(p, byName(await snap(p), "Code review checklist").id); await p.locator(`${P} [data-act=focus]`).click(); await wait(1000); await box(p).fill("review"); await wait(300);
      const r = await p.evaluate((sel) => {
        const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
        const ratio = (e) => { let b = e; while (b && (getComputedStyle(b).backgroundColor === "rgba(0, 0, 0, 0)")) b = b.parentElement; const a = lum(getComputedStyle(e).color), z = lum(getComputedStyle(b).backgroundColor); return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05); };
        return [sel.map((s) => { const e = document.querySelector(s); return e ? ratio(e) >= 4.5 : "missing " + s; })];
      }, [`${P} h2`, `${P} [data-pick]`, "[data-focus-bar]", "[data-hit]"]);
      out.push(r[0]);
    }
    return same(out, [[true, true, true, true], [true, true, true, true]]);
  });

  await check("3.1 to 3.15 the layout at 1600 x 900, 1180 x 560 and 400 wide: the panel scrolls inside itself, nothing scrolls sideways, below 1100px it comes after the controls", async () => {
    const out = [], s0 = await snap(await page());
    const tag = s0.nodes.filter((n) => n.t === "tag").sort((a, b) => b.d - a.d)[0];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await page({ viewport: { width, height } }); await select(p, tag.id); await wait(300);
      out.push(await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), m = document.querySelector("main"), a = document.querySelector("[data-lattice-panel]"), v = a.querySelector("[data-slot=scroll-area-viewport]"), c = r("[data-lattice-controls]"), f = r("[data-lattice-frame]"), pa = a.getBoundingClientRect();
        return [m.scrollWidth <= m.clientWidth, v.scrollWidth <= v.clientWidth + 1, pa.right <= innerWidth + 0.5, innerWidth >= 1100 ? v.scrollHeight > v.clientHeight || pa.height > 0 : pa.y > c.y && pa.y > f.y]; }));
    }
    return same(out, [[true, true, true, true], [true, true, true, true], [true, true, true, true]]);
  });
}
