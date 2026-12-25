// The Lattice, stage 8 step 5a: the entities on the page (lines 5.1 to 5.13 of react-stage8-checklist.md, section C5a; L8-R20 to R24 and the Find window's kind word are its repairs).
// Loaded by lattice.mjs after the other parts, on the same throwaway server; it adds the entity layer first (test_server.py add-entities) and never runs by itself.
// What the page must show is counted HERE from the server's own answers (`kgraph`, `kgraph/entities`, `kgraph/entity/{id}`, `kgraph/kinds`) by a second, simple implementation. The real server
// answers Hide, Show, Undo, Restore and Delete (the data is checked to come back exactly); faked answers (route()) only for the empty layer, a failed read and text that looks like markup.
import { check, noisy, same } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = process.platform === "darwin" ? "Meta+Shift+S" : "Control+Shift+S";
const C = "[data-lattice-controls]", P = "[data-lattice-panel]", TOAST = "[data-slot=toast-popup]";

export async function entitiesChecks({ APP, server, open, ready, real, text, G, view, screen }) {
  const API = APP + "api/";
  await server("add-entities", "--port", "8391");
  const get = async (p, path) => (await p.context().request.get(API + path)).json();
  const page = async (options = {}, scheme, hash = "#/lattice") => { const p = await open(hash, options); if (scheme) await p.emulateMedia({ colorScheme: scheme }); await ready(p); await p.locator(C).waitFor(); await p.locator("[data-entities]").waitFor(); return p; };
  const nums = (p) => text(p, "[data-numbers]");
  const isOn = async (p, sel) => (await p.locator(`${C} ${sel}`).first().getAttribute("aria-checked")) === "true";
  const layer = (p) => get(p, "kgraph/entities");
  const snapOf = async (p) => (await real(p)).snapshot;
  const kindsOf = async (p) => (await get(p, "kgraph/kinds")).kinds;
  const entity = (L, name) => L.entities.find((e) => e.name === name);
  /** Second implementation: the lines the page can draw at the default filters (a mention needs its item in the picture) and the entities that have one. */
  const drawable = (s, L) => { const have = new Set(s.nodes.map((n) => n.id)), lines = L.edges.filter((e) => e.type === "related" || have.has(e.item)); return { lines: lines.length, entities: new Set(lines.flatMap((e) => (e.type === "mentions" ? [e.to] : [e.from, e.to]))).size }; };
  /** The layer as a set: a restored entity or line comes back in another place of the list, and a restored run has a new `updated`; the data is the same. */
  const norm = (L) => JSON.stringify({ e: L.entities.map((x) => JSON.stringify(x)).sort(), l: L.edges.map((x) => JSON.stringify(x)).sort(), b: L.batches.map(({ updated, ...b }) => JSON.stringify(b)).sort(), d: L.damaged });
  const state = async (p) => JSON.stringify((await layer(p)).batches.map((b) => [b.id, b.note, b.hidden, !!b.undone, b.entities, b.edges]));
  const shownKind = (kinds, slug) => { const k = kinds.find((x) => x.slug === slug); return k && !k.deleted ? slug : "other"; };
  /** Chooses a drawn entity by its name, as a click on its triangle would (the Search box lists only 8 hits, and "Koi" is a word in many titles). */
  const pickEntity = async (p, name) => { const id = entity(await layer(p), name).id; await G(p, "(g, id) => g.select(id)", id); await wait(500); };
  const finderOpen = async (p, q) => { await p.keyboard.press(KEY); const d = p.getByRole("dialog", { name: "Find an item in Lattice" }); await d.waitFor(); await d.getByRole("combobox").fill(q); await wait(250); return d; };
  const toastText = (p) => p.locator(TOAST).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const toastPress = (p, name) => p.locator(TOAST).getByRole("button", { name, exact: true }).click();

  await check("5.1 5.2 the entity layer joins the picture: entities, lines and the numbers are counted from the server's own answers (a mention whose item is gone is not drawn), the live region and the label say 'entities'", async () => {
    const p = await page(), s = await snapOf(p), L = await layer(p), want = drawable(s, L), out = [];
    const before = await nums(p), live = await text(p, "section[data-lattice-frame] [role=status][aria-live=polite]"), label = await p.locator("canvas").getAttribute("aria-label");
    await p.locator(`${C} [data-entities]`).click(); await wait(500);
    const off = await nums(p), conn = (t) => Number(/([\d,]+) connections/.exec(t)[1].replace(/,/g, ""));
    out.push(conn(before) - conn(off) === want.lines, /(\d+) entities/.exec(before)?.[1] === String(want.entities), /entities/.test(off));
    out.push(live.includes(`${want.entities} entities`), label.includes(`${want.entities} entities`), want.entities < L.entities.length);
    return same(out, [true, true, false, true, true, true]);
  });

  await check("5.3 the Entities switch: its number counts every entity of the layer; off takes the entities, their lines and the legend's Entity away; Deselect all and Select all set it and every kind box", async () => {
    const p = await page(), L = await layer(p), out = [];
    out.push(await text(p, `${C} [data-entities]`.replace("[data-entities]", "label:has([data-entities])")) === `Entities (made by an agent) ${L.entities.length}`, await isOn(p, "[data-entities]"), (await text(p, "[data-legend]")).includes("Entity"));
    await p.locator(`${C} [data-select-all]`).click(); await wait(400);
    out.push(await isOn(p, "[data-entities]"), await p.locator(`${C} [data-kind][aria-checked=true]`).count(), await text(p, "[data-lattice-none]").then((t) => t.startsWith("Nothing to show")));
    await p.locator(`${C} [data-select-all]`).click(); await wait(400);
    out.push(await isOn(p, "[data-entities]"), await p.locator(`${C} [data-kind][aria-checked=false]`).count(), (await nums(p)).includes("entities"));
    return same(out, [true, true, true, false, 0, true, true, 0, true]);
  });

  await check("5.3 no entities: the switch is disabled and unticked with the sentence and a link to Settings, and Select all leaves it off; no Entity kinds and no runs", async () => {
    const p = await open("#/lattice"); await p.context().route(/\/api\/kgraph\/entities$/, (r) => r.fulfill({ json: { entities: [], edges: [], batches: [], damaged: [] } })); await p.reload(); await ready(p); await p.locator(C).waitFor();
    const out = [await p.locator(`${C} [data-entities]`).isDisabled(), await isOn(p, "[data-entities]"), await text(p, "[data-entities-none]"), await p.locator(`${C} [data-entities-none] a`).getAttribute("href"),
      await p.locator(`${C} [data-entity-kinds] [data-kind]`).count(), await p.locator(`${C} [data-entity-runs]`).count(), (await text(p, "[data-legend]")).includes("Entity")];
    await p.locator(`${C} [data-select-all]`).click(); await wait(300); await p.locator(`${C} [data-select-all]`).click(); await wait(300);
    out.push(await isOn(p, "[data-entities]"), (await nums(p)).includes("entities"));
    return same(out, [true, false, "Nothing yet. An agent with a write token can add entities (people, tools, concepts), each with a quote from its source: see Settings > MCP and the setup guide.", "#/settings", 0, 0, false, false, false]);
  });

  await check("5.4 5.8 Entity kinds: only kinds that have entities, counted (a deleted kind counts under Other), the hint is the title; unticking a kind takes its entities and their lines away; the lines need only the Entities switch, not Explicit", async () => {
    const p = await page(), L = await layer(p), kinds = await kindsOf(p), out = [];
    const by = {}; for (const e of L.entities) by[shownKind(kinds, e.kind)] = (by[shownKind(kinds, e.kind)] || 0) + 1;
    const rows = await p.locator(`${C} [data-entity-kinds] label`).evaluateAll((l) => l.map((x) => [x.querySelector("[data-kind]").getAttribute("data-kind"), x.innerText.replace(/\s+/g, " ").trim(), x.querySelector("[title]")?.title || ""]));
    const want = kinds.filter((k) => !k.deleted && by[k.slug]).map((k) => [k.slug, `${k.label} ${by[k.slug]}`, k.hint]);
    out.push(rows, want);
    const s = await snapOf(p), d0 = drawable(s, L), t0 = await nums(p);
    await p.locator(`${C} [data-kind=process]`).click(); await wait(500);
    const gone = L.edges.filter((e) => { const to = entity(L, L.entities.find((x) => x.id === e.to)?.name); return to && shownKind(kinds, to.kind) === "process" && (e.type === "related" || s.nodes.some((n) => n.id === e.item)); }).length;
    const t1 = await nums(p), c = (t) => Number(/([\d,]+) connections/.exec(t)[1].replace(/,/g, ""));
    out.push(c(t0) - c(t1) >= gone && gone > 0, (await nums(p)).includes("entities"));
    await p.locator(`${C} [data-kind=process]`).click(); await wait(300);
    await p.locator(`${C} [data-line=explicit]`).click(); await wait(500);   // Explicit off: the lines made by an agent stay
    out.push(/(\d+) entities/.exec(await nums(p))?.[1] === String(d0.entities));
    return same(out, [want, want, true, true, true]);
  });

  await check("5.5 Entity runs: a row for every run, newest first, with its state, numbers, who and when and the right buttons; the damaged file line; Hide, Show, Undo, Restore and Delete with its Undo are answered by the real server and the data comes back exactly", async () => {
    const p = await page(), L = await layer(p), start = await state(p), out = [];
    const rows = await p.locator(`${C} [data-run-row]`).evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    out.push(rows.length === L.batches.length, rows.every((r, i) => r.includes(`${L.batches[i].entities} ${L.batches[i].entities === 1 ? "entity" : "entities"} · ${L.batches[i].edges} ${L.batches[i].edges === 1 ? "link" : "links"} · by `)));
    out.push(rows.some((r) => /^Wrong run \(undone\) UNDONE .* Restore Delete$/.test(r)), rows.some((r) => /^Draft pass \(hidden\) HIDDEN .* Show Undo Delete$/.test(r)), rows.some((r) => /^Run .* by local model: qwen2\.5:7b-instruct · .* Hide Undo Delete$/.test(r)));
    out.push(await text(p, "[data-damaged]"), (await text(p, "[data-entity-runs]")).includes("Delete is for good (with an Undo for a moment)."));
    const run = L.batches.find((b) => b.note === "Lantern notes pass"), row = (b) => p.locator(`${C} [data-run-row=${run.id}] [data-run=${b}]`);
    const n0 = await nums(p);
    await row("hide").click(); await wait(700);
    out.push((await get(p, "kgraph/entities")).batches.find((b) => b.id === run.id).hidden, await toastText(p), (await nums(p)) !== n0);
    await row("show").click(); await wait(700); out.push(await toastText(p), await nums(p) === n0);
    await row("undo").click(); await wait(700); out.push((await layer(p)).batches.find((b) => b.id === run.id).undone > 0, (await toastText(p)).startsWith("Undid “Lantern notes pass”: it is gone from the picture and from agents. Nothing was deleted."));
    await toastPress(p, "Restore"); await wait(700); out.push(await nums(p) === n0);
    await row("undo").click(); await wait(500); await row("reinstate").click(); await wait(700); out.push(await toastText(p), await nums(p) === n0);
    const draft = L.batches.find((b) => b.note === "Draft pass (hidden)");
    await p.locator(`${C} [data-run-row=${draft.id}] [data-run=delete]`).click();
    const q = p.getByRole("alertdialog"); await q.waitFor(); out.push((await q.innerText()).replace(/\s+/g, " "));
    await q.getByRole("button", { name: "Cancel" }).click(); await wait(400); out.push(await state(p) === start);
    await p.locator(`${C} [data-run-row=${draft.id}] [data-run=delete]`).click(); await p.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click(); await wait(800);
    out.push(await toastText(p), (await layer(p)).batches.some((b) => b.id === draft.id));
    await toastPress(p, "Undo"); await wait(800); out.push(await state(p) === start);
    return same(out, [true, true, true, true, true, "1 file in the entity folder could not be read and was left alone.", true, true, "Hidden “Lantern notes pass” from the picture.", true, "“Lantern notes pass” is shown again.", true, true, true, true, "“Lantern notes pass” is back.", true,
      "Delete this run? “Draft pass (hidden)” (2 entities, 2 links) will be deleted. You can undo it for a few seconds. Cancel Delete", true, "Deleted “Draft pass (hidden)”. Undo", false, true]);
  });

  await check("5.6 the explanation and 'Build with an agent (MCP)': the words, the starter prompt as text, Copy says 'Copied' only when it worked, the link to Settings > MCP", async () => {
    const p = await page({ permissions: ["clipboard-read", "clipboard-write"] }), out = [];
    out.push(await text(p, "[data-entities-what]"), (await text(p, "[data-agent]")).startsWith("Build with an agent (MCP) Connect Claude Code or another MCP client with a write token, then ask it to add entities."), (await text(p, "[data-starter]")).startsWith("Use the flowlystack MCP tools to add entities to my Lattice. First call graph_unprocessed"));
    const starter = await text(p, "[data-starter]");
    await p.locator("[data-agent]").getByRole("button", { name: "Copy" }).click(); await wait(400);
    out.push(await p.evaluate(() => navigator.clipboard.readText()).then((t) => t === starter), await p.locator("[data-agent] [role=status]").innerText(), await p.locator("[data-agent]").getByRole("link", { name: "Settings > MCP" }).getAttribute("href"));
    return same(out, ["Entities (optional): the people, tools and concepts found inside your items, drawn as triangles linked to the items that mention them. Add them with an agent or a local model; each item is read once.", true, true, true, "Copied", "#/settings"]);
  });

  await check("5.7 the picture: a triangle in its kind's colour (day and night), entity lines, the legend says 'Entity' and what the lines are, the tooltip says 'Name · entity (Kind)'", async () => {
    const out = [], L0 = await layer(await open("#/lattice"));
    for (const scheme of ["light", "dark"]) {
      const p = await page({}, scheme); await p.waitForFunction((s) => document.documentElement.classList.contains("dark") === (s === "dark"), scheme); await wait(500);
      const kinds = await kindsOf(p), sam = entity(await layer(p), "Sam Rivera"), k = kinds.find((x) => x.slug === sam.kind), want = k[scheme].replace("#", "").match(/../g).map((h) => parseInt(h, 16));
      const at = await screen(p, sam.id); const px = await p.evaluate(({ at }) => { const c = document.querySelector("canvas"), r = c.getBoundingClientRect(), d = devicePixelRatio, v = c.getContext("2d").getImageData(Math.round((at.x - r.x) * d), Math.round((at.y - r.y) * d + 2), 1, 1).data; return [v[0], v[1], v[2]]; }, { at });
      out.push(px.every((v, i) => Math.abs(v - want[i]) <= 3));
      if (scheme === "light") {
        const legend = await text(p, "[data-legend]"); out.push(legend.includes("Entity"), legend.includes("made by an agent: mentioned in, related to (each has a quote)"));
        const box = await p.locator("canvas").boundingBox(); await p.mouse.move(at.x, at.y); await wait(250);
        out.push(await text(p, "[data-lattice-tip]").catch(() => ""));
      }
    }
    return same(out, [true, true, true, "Sam Rivera · entity (Person)", true]);
  });

  await check("5.8 L8-R20 an entity with no drawn line is not drawn (its item is gone) though the switch counts it; a deleted kind shows as Other", async () => {
    const p = await page(), L = await layer(p), s = await snapOf(p), mira = entity(L, "Mira Okafor"), out = [];
    out.push(await G(p, "(g, id) => !!g.nodeAt(id)", mira.id) === false, s.nodes.some((n) => n.id === mira.item), await text(p, `${C} label:has([data-entities])`) === `Entities (made by an agent) ${L.entities.length}`);
    const weather = entity(L, "Pond weather"); await pickEntity(p, "Pond weather");
    out.push((await text(p, `${P} h2`)), (await text(p, `${P} [data-sub]`)).startsWith("Entity · Other (was Gadget, deleted) · made by an agent · 1 connection stored"), weather.name);
    return same(out, [true, false, true, "Pond weather", true, "Pond weather"]);
  });

  await check("5.9 the panel of an entity: kind, aliases, note, Focus on this and Delete entity (no Open, no Tag), the groups, and Sources counted from the server (the exact quotes, who, when, the run's note, the closing sentence)", async () => {
    const p = await page(), L = await layer(p), out = [], lantern = entity(L, "Lantern update"), ev = (await get(p, "kgraph/entity/" + lantern.id)).evidence;
    await pickEntity(p, "Lantern update"); await p.locator(`${P} [data-sources] li`).first().waitFor();
    out.push(await text(p, `${P} h2`), (await text(p, `${P} [data-sub]`)).replace(/\s+/g, " "), await text(p, `${P} [data-alias]`), await text(p, `${P} [data-note]`));
    out.push(await p.locator(`${P} [data-buttons] button, ${P} [data-buttons] a`).allInnerTexts());
    out.push(await p.locator(`${P} [data-source]`).count() === ev.length, await p.locator(`${P} [data-source] blockquote`).allInnerTexts().then((q) => q.join("|") === ev.map((x) => `“${x.quote}”`).join("|")));
    const first = await text(p, `${P} [data-source]`); out.push(first.includes("Mentioned in") && first.includes("by Claude Code via MCP · ") && first.includes("Lantern notes pass"), (await text(p, `${P} [data-sources]`)).endsWith("It shows what the agent claimed, not that the claim is right."));
    out.push(await p.locator(`${P} [data-group=mentioned_in]`).count(), await p.locator(`${P} [data-group=related_to] [data-pick]`).count());
    const rel = await text(p, `${P} [data-group=related_to]`); out.push(rel.includes("Release note") && rel.includes("is announced in"));
    const sam = entity(L, "Sam Rivera"); await pickEntity(p, "Sam Rivera"); await p.locator(`${P} [data-source]`).first().waitFor();
    const rel2 = await text(p, `${P} [data-sources]`); out.push(rel2.includes("by local model: qwen2.5:7b-instruct · ") && !rel2.includes("(local model)"), sam.name);
    // the panel of an item lists the entities in it, and a source button chooses its item
    await p.locator(`${P} [data-source] [data-pick]`).first().click(); await wait(500);
    out.push(await p.locator(`${P} [data-group=mentions_here]`).count(), (await text(p, `${P} [data-group=mentions_here]`)).startsWith("Entities in this item"));
    return same(out, ["Lantern update", "Entity · Product · made by an agent · 3 connections stored", "Also called the lantern release", "The release the lantern prompts plan and describe.", ["Focus on this", "Delete entity"], true, true, true, true, 1, 1, true, true, "Sam Rivera", 1, true]);
  });

  await check("5.9 the sources: 'Loading the sources…' while they are read, 'Could not read the sources (reason).' when they cannot be, text that looks like markup stays text", async () => noisy(async () => {
    const p = await page(), L = await layer(p), out = [], koi = entity(L, "Koi");
    await p.route(/\/api\/kgraph\/entity\//, async (r) => { await wait(600); r.fulfill({ status: 500, json: { detail: "the sources are not there" } }); });
    await pickEntity(p, "Koi"); out.push(await text(p, "[data-sources-loading]")); await p.locator("[data-sources-error]").waitFor(); out.push(await text(p, "[data-sources-error]"));
    await p.unroute(/\/api\/kgraph\/entity\//);
    await p.route(/\/api\/kgraph\/entity\//, (r) => r.fulfill({ json: { evidence: [{ type: "mentions", label: "", item: "nope", quote: "<b>bold</b> quote", source_gone: false, batch: "gb-x", by: "<i>me</i>", via: "mcp", when: Date.now() / 1000, run_note: "<u>note</u>", hidden: false, direction: "", other: null }] } }));
    await pickEntity(p, "Pond guide"); await p.locator(`${P} [data-source]`).first().waitFor();
    out.push(await text(p, `${P} [data-source]`), await p.locator(`${P} [data-source] b, ${P} [data-source] i, ${P} [data-source] u`).count(), koi.name);
    return same(out, ["Loading the sources…", "Could not read the sources (the sources are not there).", "“<b>bold</b> quote” Mentioned in nope by <i>me</i> via MCP · just now · <u>note</u>", 0, "Koi"]);
  }));

  await check("5.10 Delete entity: the question names the entity, Cancel keeps everything, Delete removes it and every link that touches it (counted from the server) and the toast's Undo brings back exactly the same data", async () => {
    const p = await page(), L0 = await layer(p), start = norm(L0), out = [], login = entity(L0, "Login test");
    const touching = L0.edges.filter((e) => e.to === login.id || e.from === login.id).length;
    await pickEntity(p, "Login test"); await p.locator(`${P} [data-act=delent]`).click();
    const q = p.getByRole("alertdialog"); await q.waitFor(); out.push((await q.innerText()).replace(/\s+/g, " "));
    await q.getByRole("button", { name: "Cancel" }).click(); await wait(400); out.push(norm(await layer(p)) === start);
    await p.locator(`${P} [data-act=delent]`).click(); await p.getByRole("alertdialog").getByRole("button", { name: "Delete entity" }).click(); await wait(900);
    const L1 = await layer(p); out.push(L1.entities.length === L0.entities.length - 1, L0.edges.length - L1.edges.length === touching, await toastText(p), await text(p, `${P} h2`));
    await toastPress(p, "Undo"); await wait(900);
    out.push(norm(await layer(p)) === start, (await nums(p)).includes("entities"));
    return same(out, ["Delete this entity? “Login test” and every link that touches it will be deleted from all runs. You can undo it for a few seconds. Cancel Delete entity", true, true, true, "Deleted “Login test”. Undo", "Nothing chosen", true, true]);
  });

  await check("5.11 5.12 choosing an entity that is hidden shows it again (the switch and its kind), from the Find window and from the Search box; both find an alias; the Find window says the kind ('Person'), not 'Entity'", async () => {
    const p = await page(), out = [];
    await p.locator(`${C} [data-entities]`).click(); await p.locator(`${C} [data-kind=concept]`).click(); await wait(400);
    out.push(await isOn(p, "[data-entities]"));
    let d = await finderOpen(p, "nishikigoi"); out.push((await d.getByRole("option").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()), await d.locator("[data-count]").innerText());
    await p.keyboard.press("Enter"); await wait(900);
    out.push(await isOn(p, "[data-entities]"), await isOn(p, "[data-kind=concept]"), await text(p, `${P} h2`), await G(p, "(g) => g.chosen()").then((id) => id !== null));
    d = await finderOpen(p, "Sam"); out.push((await d.getByRole("option").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim())[0]); await p.keyboard.press("Escape");
    await p.locator(`${C} [data-kind=person]`).click(); await wait(300);
    const box = p.locator("[data-search-box] input"); await box.fill("Sam Rivera"); await wait(300);
    out.push((await p.locator("[data-search-box] [role=option]").allInnerTexts()).map((t) => t.trim()).includes("Sam Rivera"));   // only the prompt that names him is listed: the entity is not drawn
    await box.fill("KOI 123"); await wait(300); out.push(await p.locator("[data-search-box] [role=option]").allInnerTexts().then((t) => t.map((x) => x.trim())));   // an alias
    return same(out, [false, ["Koi Concept"], "1 result", true, true, "Koi", true, "Sam Rivera Person", false, ["KOI-123"]]);
  });

  await check("5.13 L8-R24 #/lattice?focus=<id>: an entity or an item is chosen once the picture is ready and the address is cleaned; an unknown id says so; an entity with no line in the picture says so", async () => {
    const p0 = await page(), L = await layer(p0), s = await snapOf(p0), out = [], koi = entity(L, "Koi"), mira = entity(L, "Mira Okafor");
    const at = async (id) => { const p = await open("#/lattice?focus=" + encodeURIComponent(id)); await ready(p); await wait(1200); return p; };
    let p = await at(koi.id); out.push(await text(p, `${P} h2`), await p.evaluate(() => location.hash));
    p = await at(s.nodes.find((n) => n.t === "prompt").id); out.push((await text(p, `${P} h2`)) !== "Nothing chosen");
    p = await at("en-0000000000"); out.push(await toastText(p), await text(p, `${P} h2`), await p.evaluate(() => location.hash));
    p = await at(mira.id); out.push(await toastText(p), await text(p, `${P} h2`));
    return same(out, ["Koi", "#/lattice", true, "That item is not in the picture (it may be hidden, deleted or from an undone run).", "Nothing chosen", "#/lattice", "That entity has no connection in the picture with the current settings.", "Nothing chosen"]);
  });

  await check("5.7 the layout at 1180 x 560 and 400 wide: nothing runs past the edge, the runs and the agent group are reachable, by day and night", async () => {
    const out = [];
    for (const [w, h, scheme] of [[1180, 560, "light"], [400, 800, "dark"]]) {
      const p = await page({ viewport: { width: w, height: h } }, scheme);
      out.push(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await p.evaluate((sel) => { const c = document.querySelector(sel); return c.scrollWidth <= c.clientWidth + 1; }, C));
      await p.locator(`${C} [data-agent]`).scrollIntoViewIfNeeded(); out.push(await p.locator(`${C} [data-agent]`).isVisible());
    }
    return same(out, [true, true, true, true, true, true]);
  });
}
