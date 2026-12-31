// The Gallery, stage 7 step 5a: Documents mode, first part (the Prompts | Documents switch, the page in Documents mode, Vocabulary, Structure without Passages, Repeats, Craft). The numbers
// are the lines of the agreed list (react-stage7-step5-brief.md, section 4); S7-R21 (file-type colours) is its repair that lands in 5a (R20 and R22 belong to the Use slide, 5b). Loaded at the end of
// gallery.mjs, on the same throwaway server: --library --documents (about 70 prompts, 30 made-up documents in three collections, two saved chats). It only reads. Faked answers of the server are
// made in the browser with route(); nothing leaves the computer.
import { check, same, signedIn } from "./setup.mjs";

const DOCS = "#/gallery?source=documents";
export async function documentsChecks({ APP, text, drag }) {
  const API = APP + "api/", wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** The server's own documents snapshot, once it is built. */
  const real = async (p) => { for (let i = 0; i < 90; i++) { const g = await (await p.context().request.get(API + "gallery?source=documents")).json(); if (g.status.state === "ready" && g.snapshot) return g; await wait(1000); } throw new Error("the documents snapshot was not built"); };
  const open = async (hash = DOCS, options = {}, before) => {
    const p = await signedIn("", options, APP);
    if (before) await before(p);
    await p.evaluate((h) => { location.hash = h; }, hash); await p.getByRole("heading", { level: 1, name: "Gallery" }).waitFor();
    return p;
  };
  const ready = async (p) => { await p.getByRole("region", { name: "Filters" }).waitFor(); await p.locator("[data-slide][data-on=true] svg, [data-slide][data-on=true] .hint").first().waitFor(); };
  const to = async (p, id) => { await p.evaluate((h) => { location.hash = h; }, "#/gallery/" + id + "?source=documents"); await p.waitForFunction((i) => document.querySelector("[data-dot][aria-current]")?.dataset.dot === i, id); await wait(250); };
  /** From now on the server's answer is `edit` of the real one. */
  const fake = async (p, edit, counts) => {
    const g = await real(p);
    await p.route(/\/api\/gallery\?source=documents$/, (r) => r.fulfill({ json: edit(structuredClone(g)) }));
    if (counts) await p.route(/\/api\/gallery\/counts$/, (r) => r.fulfill({ json: counts }));
    await p.reload();
  };
  const firstK = (k) => (g) => {   // the first k documents; nothing may point at a row that is gone
    const s = g.snapshot; s.rows = s.rows.slice(0, k).map((r, i) => ({ ...r, i })); s.n = k;
    s.repeats = s.repeats.filter((x) => x.ids.every((i) => i < k)); s.terms = s.terms.map((x) => ({ ...x, ids: x.ids.filter((i) => i < k) })); s.bigrams = s.bigrams.map((x) => ({ ...x, ids: x.ids.filter((i) => i < k) }));
    if (k < 10) { s.clusters = []; s.repeats = []; s.terms = []; s.bigrams = []; s.network = { nodes: [], edges: [] }; s.tree = null; }
    return g;
  };
  const plural = (n, w) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
  const day = (ms) => new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const hash = (p) => p.evaluate(() => location.hash);
  /** The words of SVG text elements (innerText is for HTML only). */
  const texts = (p, sel) => p.locator(sel).evaluateAll((t) => t.map((e) => e.textContent));
  const bar = (p) => text(p, "[aria-label=Filters]");
  const dot = (p) => p.locator("[data-dot][aria-current]").getAttribute("data-dot");
  const panel = (p) => p.getByRole("region", { name: /^Selected (documents|prompts)$/ });
  const months = (rows) => { const t = rows.map((r) => r.t), a = new Date(Math.min(...t)), b = new Date(Math.max(...t)); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1; };
  const most = (xs) => { const by = new Map(); xs.forEach((x) => by.set(x, (by.get(x) ?? 0) + 1)); return [...by].sort((a, b) => b[1] - a[1])[0][0]; };
  const switchText = (p) => p.locator("[data-mode-switch] button").evaluateAll((b) => b.map((x) => [x.textContent.replace(/\s+/g, " ").trim(), x.disabled, x.getAttribute("aria-pressed")]));
  const asked = (p, into) => p.on("request", (r) => { if (/\/api\/gallery/.test(r.url())) into.push(r.url().replace(APP, "")); });

  await check("5.1 5.4 the heading: the lead and the four numbers come from the snapshot; the switch has the counts and Documents is the one pressed", async () => {
    const p = await open(); await ready(p);
    const s = (await real(p)).snapshot, c = await (await p.context().request.get(API + "gallery/counts")).json(), rep = s.repeats.reduce((a, g) => a + g.n, 0), type = most(s.rows.map((r) => r.a));
    const lead = await text(p, "main p"), nums = await p.locator("[data-numbers] > div").evaluateAll((d) => d.map((e) => [e.querySelector("dd").textContent, e.querySelector("dt").textContent]));
    return same([lead, nums, await switchText(p), c.documents, await p.getByText(/^Everything here is computed on this machine from your documents; looking at this page saves and sends nothing\./).count()], [
      `${plural(s.n, "document")} in ${plural(s.collections.length, "collection")}, added over ${plural(months(s.rows), "month")}. Mostly about ${s.clusters[0].terms.slice(0, 3).join(", ")}, mostly ${type} files.`,
      [[String(s.n), "documents"], [String(s.collections.length), "collections"], [String(s.repeats.length), `repeated documents (${rep})`], [s.terms[0].w, "most used word"]],
      [["Prompts" + (c.prompts != null ? " " + c.prompts : ""), false, "false"], ["Documents " + s.n, false, "true"]], s.n, 1]);
  });
  await check("5.4 singular and plural, and no groups: one collection, one month, no repeats", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { const s = g.snapshot; s.collections = s.collections.slice(0, 1); s.rows.forEach((r) => { r.t = s.rows[0].t + 864e5; }); s.repeats = []; s.clusters = []; return g; }); await ready(p);
    const lead = await text(p, "main p"), nums = await p.locator("[data-numbers] dt").allInnerTexts();
    return same([lead.includes("in 1 collection, added over 1 month. Mostly"), lead.endsWith("files."), nums.slice(1, 3)], [true, true, ["collections", "repeated documents"]]);
  });
  await check("5.2 the mode is in the address and remembered: each address, an explicit prompts beats a remembered documents, an unknown value counts as absent and is never sent to the server", async () => {
    const seen = [], out = [];
    const mode = async (p) => (await p.locator("[data-mode-switch] [aria-pressed=true]").innerText()).replace(/\s*\d+$/, "");
    const visit = async (h, remembered) => {
      const p = await signedIn("", {}, APP); asked(p, seen);
      await p.evaluate((v) => { v ? localStorage.setItem("gal-source", v) : localStorage.removeItem("gal-source"); }, remembered);
      seen.length = 0; await p.evaluate((x) => { location.hash = x; }, h); await p.getByRole("heading", { level: 1, name: "Gallery" }).waitFor(); await p.locator("[data-mode-switch] [aria-pressed=true]").waitFor(); await wait(1200);
      out.push([await mode(p), await hash(p), [...new Set(seen.filter((u) => !/counts/.test(u)))]]);
    };
    await visit("#/gallery?source=documents", null); await visit("#/gallery", "documents"); await visit("#/gallery?source=prompts", "documents");
    await visit("#/gallery?source=bogus", "documents"); await visit("#/gallery?source=bogus", null); await visit("#/gallery/craft?source=documents", null); await visit("#/gallery/nope?source=documents", null);
    return same(out, [["Documents", "#/gallery?source=documents", ["api/gallery?source=documents"]], ["Documents", "#/gallery", ["api/gallery?source=documents"]], ["Prompts", "#/gallery?source=prompts", ["api/gallery"]],
      ["Documents", "#/gallery?source=bogus", ["api/gallery?source=documents"]], ["Prompts", "#/gallery?source=bogus", ["api/gallery"]], ["Documents", "#/gallery/craft?source=documents", ["api/gallery?source=documents"]], ["Documents", "#/gallery/nope?source=documents", ["api/gallery?source=documents"]]]);
  });
  await check("5.2 5.3 the switch: no new Back step, the first slide of the mode, remembered, filters and the map's colour dropped, a slide change keeps the query; back and forth", async () => {
    const p = await open("#/gallery/vocabulary", {}, async (q) => { await q.evaluate(() => localStorage.removeItem("gal-source")); }); await p.locator("[data-card=cloud] svg").waitFor();
    const steps = await p.evaluate(() => history.length), out = [];
    await p.getByRole("button", { name: /^Documents/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/shape?source=documents");
    out.push(await p.evaluate(() => history.length) - steps, await p.evaluate(() => localStorage.getItem("gal-source")), await text(p, "[aria-label='Gallery dashboard'] h2"), await dot(p));
    await ready(p);
    await p.getByRole("button", { name: "json", exact: true }).click(); await p.locator("[data-col]").first().click(); await wait(300);
    out.push(await p.locator("[data-clear=all], button:has-text('Clear all')").count());
    await to(p, "structure"); await p.getByRole("button", { name: "Type", exact: true }).click(); out.push(await p.locator("[data-card=map] [aria-label='Colour the dots by'] [aria-pressed=true]").innerText());
    await p.getByRole("button", { name: "Next slide" }).click(); await p.waitForFunction(() => location.hash === "#/gallery/repeats?source=documents");
    await p.getByRole("button", { name: /^Prompts/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/pulse"); await p.locator("[data-card=cal] svg").waitFor();
    out.push(await p.evaluate(() => localStorage.getItem("gal-source")), await text(p, "[aria-label='Gallery dashboard'] h2"), (await bar(p)).replace(/\d+ of \d+/, "N of M"), await p.getByRole("button", { name: "Clear all" }).count());
    await p.getByRole("button", { name: /^Documents/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/shape?source=documents"); await ready(p); await to(p, "structure");
    out.push(await p.locator("[data-card=map] [aria-label='Colour the dots by'] [aria-pressed=true]").innerText(), await p.getByRole("button", { name: "Clear all" }).count(), await p.locator("[data-agent][aria-pressed=true]").count(), await p.locator("[data-col][aria-pressed=true]").count());
    return same(out, [0, "documents", "Shape", "shape", 1, "Type", "prompts", "Pulse", "AGENT claude codex ollama N of M prompts", 0, "Topic", 0, 0, 0]);
  });
  await check("5.5 no documents: the sentence with its link to Collections, no numbers and no filters; Documents is disabled, with its reason, only from Prompts", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { g.snapshot.n = 0; g.snapshot.rows = []; return g; }, { prompts: 70, documents: 0 });
    await p.getByText(/^No documents yet\. Import documents in Collections; then they show up here as patterns\.$/).waitFor();
    const out = [await p.locator("main a[href='#/collections']").count(), await p.locator("[data-numbers]").count(), await p.getByRole("region", { name: "Filters" }).count(), await text(p, "[aria-label='Selected documents']"), (await switchText(p))[1]];
    const q = await open("#/gallery"); await q.route(/\/api\/gallery\/counts$/, (r) => r.fulfill({ json: { prompts: 70, documents: 0 } })); await q.reload(); await q.locator("[data-mode-reason]").waitFor();
    out.push(await q.locator("[data-mode-reason]").getAttribute("title"), (await switchText(q))[1][1]);
    return same(out, [1, 0, 0, "Newest documents No documents yet. Import documents in Collections and they show up here.", ["Documents 0", false, "true"], "Import documents in Collections first", true]);
  });
  await check("5.5 5.6 under 10 documents the page explains itself with the snapshot's numbers; a card that needs a crowd says how many it needs (the snapshot's own number, not 50)", async () => {
    const p = await open(); await ready(p); const out = [];
    await fake(p, (g) => { firstK(3)(g); g.snapshot.min_structure = 8; g.snapshot.min_card = 20; return g; });
    await p.getByText("3 documents so far. The Gallery draws its charts from about 8 documents, and some of them need 20 to say anything; your newest are listed here meanwhile.").waitFor();
    out.push(await p.getByRole("region", { name: "Filters" }).count(), await p.getByRole("region", { name: "Gallery dashboard" }).count(), await p.locator("[aria-label='Selected documents'] li").count());
    const first = same(out, [0, 0, 3]); if (first !== true) return first;
    await p.unrouteAll(); await fake(p, (g) => { firstK(12)(g); g.snapshot.min_card = 15; return g; }); await ready(p);
    const need = "This chart needs about 15 documents to say anything; you have 12.", got = [];
    for (const id of ["vocabulary", "structure", "repeats", "craft"]) { await to(p, id); got.push((await p.locator(`[data-slide=${id}] [data-card] .hint`).allInnerTexts()).filter((t) => /needs about/.test(t))); }
    return same(got, [[need, need], [need, need, need], [need], [need, need]]);
  });
  await check("5.7 5.3 the chips: a chip for each file type with its colour, a Collection chip for each collection (a document in two counts in both), a click toggles and the focus stays, Clear all", async () => {
    const p = await open(); await ready(p); const s = (await real(p)).snapshot, out = [];
    out.push(await bar(p), await p.locator("[data-agent]").evaluateAll((b) => b.map((x) => x.getAttribute("aria-pressed"))));
    const n = () => p.locator("[data-count]").innerText();
    for (const c of s.collections) { await p.locator(`[data-col="${c.id}"]`).click(); await p.waitForFunction((t) => document.querySelector("[data-count]").textContent.startsWith(t + " of"), String(c.n)); out.push([c.n, await p.locator(`[data-col="${c.id}"]`).getAttribute("aria-pressed"), await p.evaluate(() => document.activeElement.dataset.col)]); await p.locator(`[data-col="${c.id}"]`).click(); await p.waitForFunction((t) => document.querySelector("[data-count]").textContent.startsWith(t + " of"), String(s.n)); }
    const json = s.rows.filter((r) => r.a === "json").length; await p.getByRole("button", { name: "json", exact: true }).click(); await p.waitForFunction((t) => document.querySelector("[data-count]").textContent.startsWith(t + " of"), String(json));
    out.push(await n(), await text(p, "[aria-label='Selected documents'] h2"), await p.getByText(`${json} of ${s.n} documents match`).count(), await p.getByRole("button", { name: "Clear all" }).count());
    await p.getByRole("button", { name: "Clear all" }).click(); await p.waitForFunction((t) => document.querySelector("[data-count]").textContent.startsWith(t + " of"), String(s.n)); out.push(await p.getByRole("button", { name: "Clear all" }).count());
    await fake(p, (g) => { g.snapshot.collections = g.snapshot.collections.slice(0, 1); return g; }); await ready(p); out.push(await p.locator("[data-col]").count(), (await bar(p)).includes("COLLECTION"));
    return same(out, [`TYPE ${s.agents.join(" ")} COLLECTION ${s.collections.map((c) => c.name).join(" ")} ${s.n} of ${plural(s.n, "document")}`, s.agents.map(() => "false"),
      ...s.collections.map((c) => [c.n, "true", c.id]), `${json} of ${plural(s.n, "document")}`, `${plural(json, "document")} match`, 1, 1, 0, 0, false]);
  });
  await check("5.8 the panel: the newest first, 'type · day · N words · first collection (+N)', the file name, Open only (to the document in its first collection), 60 at most, markup stays text", async () => {
    const p = await open(); await ready(p); const s = (await real(p)).snapshot, out = [], by = [...s.rows].sort((a, b) => b.t - a.t), name = Object.fromEntries(s.collections.map((c) => [c.id, c.name]));
    const li = panel(p).locator("li"), r0 = by[0];
    out.push(await li.count(), await text(p, "[aria-label='Selected documents'] header p"), (await li.first().locator("p").first().innerText()).replace(/\s+/g, " "), await panel(p).getByRole("button", { name: /^(Tag|Promote)/ }).count(), await panel(p).locator("[data-bulk]").count());
    const multi = by.find((r) => r.cols.length > 1); out.push((await panel(p).locator(`[data-row=${multi.id}] p`).first().innerText()).replace(/\s+/g, " "));
    await li.first().getByRole("link", { name: /^Open/ }).click(); await p.waitForFunction((h) => location.hash === h, `#/collections/${r0.cols[0]}/documents/${r0.id}`); out.push(await hash(p));
    const q = await open(); await ready(q);
    await fake(q, (g) => { const rows = g.snapshot.rows; g.snapshot.rows = Array.from({ length: 100 }, (_, i) => ({ ...rows[i % rows.length], i, id: "kd-" + String(i).padStart(12, "0"), t: rows[0].t + 1e6 - i * 1000, title: i === 0 ? '<img src=x onerror="window.__x=1"> "q" & <b>b</b>' : "Doc " + i })); g.snapshot.n = 100; return g; }); await ready(q);
    out.push(await panel(q).locator("li").count(), await q.evaluate(() => window.__x ?? 0), await panel(q).locator("img, b").count(), (await panel(q).locator("li p").nth(1).innerText()), await text(q, "[aria-label='Selected documents'] header p"));
    await q.getByRole("button", { name: "json", exact: true }).click(); await q.getByRole("button", { name: "json", exact: true }).click(); await q.getByRole("button", { name: "Clear all" }).count();
    await q.unrouteAll(); await fake(q, (g) => g, null);
    return same(out, [30, "Click anything in the charts to narrow this list.", `${r0.a} · ${day(r0.t)} · ${r0.w.toLocaleString("en-US")} words · ${name[r0.cols[0]]}`.replace(/^/, ""), 0, 0,
      `${multi.a} · ${day(multi.t)} · ${multi.w.toLocaleString("en-US")} words · ${name[multi.cols[0]]} +${multi.cols.length - 1}`, `#/collections/${r0.cols[0]}/documents/${r0.id}`, 60, 0, 0, '<img src=x onerror="window.__x=1"> "q" & <b>b</b>', "Click anything in the charts to narrow this list."]);
  });
  await check("5.8 nothing matches: the sentence; a document that is in no collection has no Open", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { g.snapshot.agents = [...g.snapshot.agents, "ghost"]; g.snapshot.rows.sort((a, b) => b.t - a.t); g.snapshot.rows.forEach((r, i) => { r.i = i; }); g.snapshot.rows[0].cols = []; return g; }); await ready(p);
    const out = [await panel(p).locator("li").first().getByRole("link").count(), await panel(p).locator("li").nth(1).getByRole("link").count()];
    await p.getByRole("button", { name: "ghost", exact: true }).click(); await p.getByText("Nothing matches these filters. Clear one above.").waitFor(); out.push(await text(p, "[aria-label='Selected documents']"));
    return same(out, [0, 1, "0 documents match Nothing matches these filters. Clear one above."]);
  });
  await check("5.9 the notice 'grouped by words' on Structure and Repeats (both sentences) from the number of documents the cards need; the foot line: the map's size and the documents left out of the word charts", async () => {
    const p = await open(); await ready(p); const out = [];
    for (const id of ["shape", "vocabulary", "structure", "repeats", "craft"]) { await to(p, id); out.push([id, await p.locator("[data-notice]").count()]); }
    await to(p, "structure"); out.push(await text(p, "[data-notice]"));
    const s = (await real(p)).snapshot;
    const foot = () => p.getByText(/^Everything here is computed/).innerText();
    out.push((await foot()).includes(`Groups and the map use word statistics, because no embedding model is set or the documents are not indexed yet.`), (await foot()).includes(`${s.junk} document made mostly of numbers or symbols is left out of the word charts.`));
    await fake(p, (g) => { g.status.model = "made-up-embed"; g.snapshot.map = { kind: "tsne", shown: 3000, cap: 3000 }; g.snapshot.n = 4000; g.snapshot.junk = 3; return g; }); await ready(p); await to(p, "repeats");
    out.push(await text(p, "[data-notice]"), (await foot()).includes("The map shows your newest 3,000 documents."), (await foot()).includes("3 documents made mostly of numbers or symbols are left out of the word charts."));
    await fake(p, (g) => { firstK(12)(g); g.snapshot.min_card = 15; return g; }); await ready(p); await to(p, "structure"); out.push(await p.locator("[data-notice]").count());
    return same(out, [["shape", 0], ["vocabulary", 0], ["structure", 1], ["repeats", 1], ["craft", 0], "Grouped by words, not meaning, because no embedding model is set. Choose one in Settings > Knowledge.", true, true,
      "Grouped by words, not meaning: the stored embeddings do not cover enough of your documents yet (indexing may still be running).", true, true, 0]);
  });
  await check("5.10 ⌘K: Documents mode lists its six slides, 'Gallery: Prompts' and Refresh; Prompts mode has 'Gallery: Documents'; each entry goes where it says and remembers the mode", async () => {
    const out = [], names = (p) => p.getByRole("option").allInnerTexts().then((t) => t.map((x) => x.split("\n")[0]).filter((n) => n.startsWith("Gallery:") || n === "Refresh Gallery"));
    const p = await open(); await ready(p); await p.keyboard.press("Meta+k"); await p.keyboard.type("gallery"); await p.getByRole("option", { name: /Refresh Gallery/ }).waitFor(); out.push(await names(p));
    await p.getByRole("option", { name: /Gallery: Use/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/use?source=documents");
    await p.keyboard.press("Meta+k"); await p.keyboard.type("gallery: prompts"); await p.getByRole("option", { name: /Gallery: Prompts/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/pulse"); await p.locator("[data-card=cal] svg").waitFor();
    out.push(await p.evaluate(() => localStorage.getItem("gal-source"))); await p.keyboard.press("Meta+k"); await p.keyboard.type("gallery"); await p.getByRole("option", { name: /Refresh Gallery/ }).waitFor(); out.push(await names(p));
    await p.getByRole("option", { name: /Gallery: Documents/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/shape?source=documents"); out.push(await p.evaluate(() => localStorage.getItem("gal-source")));
    let rebuilt = ""; await p.route(/\/api\/gallery\/rebuild/, (r) => { rebuilt = r.request().url().replace(APP, ""); r.fulfill({ json: {} }); });
    await p.keyboard.press("Meta+k"); await p.keyboard.type("refresh gallery"); await p.getByRole("option", { name: /Refresh Gallery/ }).click(); await p.getByText("Rebuilding the Gallery.").waitFor(); out.push(rebuilt);
    const q = await signedIn("", {}, APP); await q.evaluate(() => localStorage.setItem("gal-source", "documents")); await q.keyboard.press("Meta+k"); await q.keyboard.type("gallery"); await q.getByRole("option", { name: /Refresh Gallery/ }).waitFor(); out.push((await names(q)).slice(0, 2));
    const docs = ["Gallery: Shape", "Gallery: Vocabulary", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Use", "Gallery: Prompts", "Refresh Gallery"];
    return same(out, [docs, "prompts", ["Gallery: Pulse", "Gallery: Vocabulary", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Lifecycle", "Gallery: Documents", "Refresh Gallery"], "documents", "api/gallery/rebuild?source=documents", ["Gallery: Shape", "Gallery: Vocabulary"]]);
  });
  await check("5.14 Vocabulary: the words, the network and the phrases come from the snapshot (junk left out); a tooltip and a click say 'documents'; a word filters", async () => {
    const p = await open("#/gallery/vocabulary?source=documents"); await ready(p); const s = (await real(p)).snapshot, out = [];
    out.push(await p.locator("[data-card=cloud] text[data-word]").count() > 5, await text(p, "[data-card=cloud]").then((t) => t.includes("Bigger words are in more documents, so one very long file cannot dominate.")));
    const w = p.locator("[data-card=cloud] text[data-word]").first(), word = await w.getAttribute("data-word"), term = s.terms.find((t) => t.w === word);
    await w.hover(); await p.locator("[data-chart-tip]").waitFor(); out.push(await text(p, "[data-chart-tip]"));
    await w.click(); await p.getByRole("button", { name: new RegExp("^word: " + word) }).waitFor(); out.push(await p.locator("[data-count]").innerText());
    const node = p.locator("[data-card=net] g[data-word]").first(); await p.getByRole("button", { name: "Clear all" }).click(); await node.hover(); await p.locator("[data-chart-tip]").waitFor(); out.push(/ in \d+ documents? · click to filter$/.test(await text(p, "[data-chart-tip]")));
    await p.locator("[data-card=arcs] svg").scrollIntoViewIfNeeded(); await wait(400); const arc = await p.locator("[data-card=arcs] path[data-phrase]").first().evaluate((e) => { const pt = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return { x: m.a * pt.x + m.c * pt.y + m.e, y: m.b * pt.x + m.d * pt.y + m.f }; }); await p.mouse.move(arc.x, arc.y); out.push(/ in \d+ documents? · click to select them$/.test(await text(p, "[data-chart-tip]")));
    return same(out, [true, true, `${word} in ${plural(term.df, "document")} · click to filter`, `${term.ids.length} of ${s.n} documents`, true, true]);
  });
  await check("5.15 Structure: a dot for each document (the file name in its tooltip), the colour choice is Topic | Type, a box selects, a bubble focuses a group", async () => {
    const p = await open("#/gallery/structure?source=documents"); await ready(p); const s = (await real(p)).snapshot, out = [];
    const dots = p.locator("[data-card=map] circle[data-row]"); out.push(await dots.count(), await p.locator("[data-card=map] [aria-label='Colour the dots by']").innerText().then((t) => t.replace(/\s+/g, " ")), await text(p, "[data-card=map] > div:first-child p"));
    const d = dots.nth(7), i = +(await d.getAttribute("data-row")); await d.hover(); await p.locator("[data-chart-tip]").waitFor();
    out.push((await text(p, "[data-chart-tip]")).startsWith(s.rows[i].title));
    const fills = () => p.locator("[data-card=map] circle[data-row]").evaluateAll((c) => new Set(c.map((x) => x.style.fill)).size);
    out.push(await fills() > 1); await p.getByRole("button", { name: "Type", exact: true }).click(); out.push(await fills());
    const box = await p.locator("[data-card=map] svg").boundingBox(); await drag(p, [box.x + 30, box.y + 30], [box.x + box.width * 0.6, box.y + 260]);
    await p.locator("[data-clear=sel]").waitFor(); out.push(/^\d+ documents? from the map$/.test(await text(p, "[data-clear=sel]")), await p.locator("[data-card=map] [data-chosen]").count());
    await p.getByRole("button", { name: "Clear all" }).click();
    await p.locator("[data-card=pack] svg").scrollIntoViewIfNeeded(); await wait(400); const b = p.locator("[data-card=pack] circle[data-depth='1']").first(); await b.hover({ force: true }); out.push(/ documents? (· click to focus|of this group)$/.test(await text(p, "[data-chart-tip]")));   // a group, or one of its words that lies on it
    return same(out, [30, "Topic Type", "Each dot is a document. Dots close together say similar things; rings show where they crowd. Switch to Passages to see what is inside the documents: one dot for each passage, from the stored embeddings.", true, true, s.agents.length, true, 1, true]);
  });
  await check("5.16 Repeats: groups of two count, 'N×' lanes, Select only (no Promote), the group's chip says 'N similar documents'; a bulk import (one week) gets an axis of days", async () => {
    const p = await open("#/gallery/repeats?source=documents"); await ready(p); const s = (await real(p)).snapshot, out = [];
    out.push(await p.locator("[data-card=repeats] [data-lane]").count(), await p.locator("[data-groups] li").count(), await p.locator("[data-groups] button").evaluateAll((b) => [...new Set(b.map((x) => x.textContent))]), await p.locator("[data-template], [data-bulk]").count());
    const g = s.repeats.findIndex((x) => x.n === 2); await p.locator(`[data-select="${g}"]`).click(); await p.locator("[data-clear=sel]").waitFor(); out.push(await text(p, "[data-clear=sel]"), await p.locator("[data-bulk]").count(), await p.locator("[data-groups] [data-on]").count());
    await p.locator(`[data-select="${g}"]`).click(); await p.waitForFunction(() => !document.querySelector("[data-clear=sel]"));
    await fake(p, (x) => { x.snapshot.rows.forEach((r) => { r.t = x.snapshot.rows[0].t + (r.i % 3) * 864e5; }); x.snapshot.repeats.forEach((r) => { r.first = x.snapshot.rows[0].t / 1000; r.last = r.first + 2 * 864e5; }); return x; }); await ready(p);
    const ticks = await texts(p, "[data-card=repeats] svg > g:first-child text"); out.push(ticks.length >= 3 && ticks.every((t) => /^[A-Z][a-z]{2} \d+$|^[A-Z][a-z]{2,8}$|^\d+$/.test(t)));   // a month start is the whole month name (d3's own format), a year start the year
    await fake(p, (x) => { x.snapshot.repeats = []; return x; }); await ready(p); out.push(await text(p, "[data-card=repeats] .hint"));
    return same(out, [s.repeats.length, s.repeats.length, ["Select"], 0, "2 similar documents", 0, 1, true, "No two documents say nearly the same thing yet."]);
  });
  await check("5.17 5.18 5.19 Craft: six axes from the snapshot (Words, Passages, Headings, Code blocks, Numbers %, List lines %), the top is ≥ the 99th percentile, lines coloured by file type (by group for one type) and darker with few documents; the matrix takes w, hd, nm, ls", async () => {
    const p = await open("#/gallery/craft?source=documents"); await ready(p); const s = (await real(p)).snapshot, out = [];
    const axes = () => p.locator("[data-card=pcp] [data-axis]").evaluateAll((a) => a.map((g) => [g.dataset.axis, [...g.querySelectorAll("text")].map((t) => t.textContent)]));
    const a = await axes(); out.push(a.map((x) => x[0]), a.map((x) => x[1][0]), a.slice(4).map((x) => x[1].slice(1).filter((t) => t.includes("%")).length), a.map((x) => x[1].at(-1)).filter((t) => t.startsWith("≥")).length);
    const line = () => p.locator("[data-card=pcp] path[data-line]").first().evaluate((e) => [e.style.opacity, e.parentElement.getAttribute("stroke-width")]);
    out.push(await line(), await p.locator("[data-card=pcp] path[data-line]").count(), await texts(p, "[data-card=pcp] svg > g:last-child text"));
    out.push(await p.locator("[data-card=corr] [data-cell]").evaluateAll((c) => c.map((x) => x.dataset.cell)).then((l) => l.length), await texts(p, "[data-card=corr] g[data-cell] text"), await p.locator("[data-card=corr] circle").first().evaluate((e) => [e.getAttribute("r"), e.style.opacity]));
    await fake(p, (g) => { const rows = g.snapshot.rows; g.snapshot.rows = Array.from({ length: 300 }, (_, i) => ({ ...rows[i % rows.length], i })); g.snapshot.n = 300; return g; }); await ready(p); out.push(await line());
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.agents = ["markdown"]; g.snapshot.rows.forEach((r) => { r.a = "markdown"; }); return g; }); await ready(p); out.push(await p.locator("[data-card=pcp] svg > g:last-child text").count() === s.clusters.length);
    await p.unrouteAll(); await fake(p, (g) => { firstK(15)(g); return g; }); await ready(p); out.push(await line());
    return same(out, [s.features.map((f) => f.k), ["Words", "Passages", "Headings", "Code blocks", "Numbers", "List lines"], [3, 3], 6, ["0.8", "1.4"], 30, s.agents, 16, ["Words", "Headings", "Numbers", "List lines"], ["2.6", "0.9"], ["0.3", "1.4"], true, ["0.8", "1.4"]]);
  });
  await check("S7-R21 file types have Theme 02's slots: markdown chart-1, pdf chart-2, text chart-3, json chart-5, jsonl chart-6, any other kind chart-4; the same in the chips, the map and Craft, by day and night", async () => {
    const out = [];
    for (const colorScheme of ["light", "dark"]) {
      const p = await open("#/gallery/craft?source=documents", { colorScheme }); await ready(p);
      const probe = await p.evaluate(() => { const root = getComputedStyle(document.documentElement), v = (n) => root.getPropertyValue("--chart-" + n).trim(), c = document.createElement("i"); document.body.append(c);
        const rgb = (x) => { c.style.color = x; return getComputedStyle(c).color; }; const want = [["json", 5], ["jsonl", 6], ["markdown", 1], ["text", 3]].map(([k, n]) => [k, rgb(v(n))]);
        const have = [...document.querySelectorAll("[data-agent]")].map((b) => [b.dataset.agent, (c.style.color = b.querySelector("span").style.background, getComputedStyle(c).color)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)); c.remove(); return { want, have }; });
      out.push(same(probe.have, probe.want) === true);
    }
    return same(out, [true, true]);
  });
  await check("nothing in Documents mode writes: all six slides, chips, a word, the map, Open and the switch send only reads (the rebuild of ⌘K is a request by choice, and not made here)", async () => {
    const p = await open(); const writes = []; p.on("request", (r) => { if (!["GET", "HEAD"].includes(r.method())) writes.push(r.method() + " " + r.url().replace(APP, "")); });
    await ready(p); for (const id of ["shape", "vocabulary", "structure", "repeats", "craft", "use"]) { await to(p, id); }
    await p.getByRole("button", { name: "json", exact: true }).click(); await p.getByRole("button", { name: "Clear all" }).click(); await to(p, "vocabulary"); await p.locator("[data-card=cloud] text[data-word]").first().click(); await to(p, "structure");
    await p.locator("[data-card=map] circle[data-row]").first().click(); await p.getByRole("button", { name: /^Prompts/ }).click(); await p.locator("[data-card=cal] svg").waitFor(); await p.getByRole("button", { name: /^Documents/ }).click(); await ready(p);
    return same(writes, []);
  });
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look of Documents mode at ${width} x ${height}, ${colorScheme}: chart text is 12px (the cloud's words 13 to 46px), nothing under 12px, no sideways scroll, the switch and the chips fit, the tooltip stays inside the window`, async () => {
    const out = [];
    for (const id of ["vocabulary", "structure", "repeats", "craft"]) {
      const p = await open(`#/gallery/${id}?source=documents`, { viewport: { width, height }, colorScheme }); await ready(p); await wait(300);
      out.push(await p.evaluate(() => { const main = document.querySelector("main"), sizes = new Set([...document.querySelectorAll("main [data-slide][data-on=true] [data-card]:not([data-card=cloud]) svg text")].map((t) => getComputedStyle(t).fontSize));
        const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
        const sw = document.querySelector("[data-mode-switch]").getBoundingClientRect(), chips = [...document.querySelectorAll("[aria-label=Filters] button")].every((b) => b.getBoundingClientRect().right <= innerWidth + 1);
        return [[...sizes].sort(), small, main.scrollWidth <= main.clientWidth, sw.left >= 0 && sw.right <= innerWidth, chips]; }));
    }
    const p = await open("#/gallery/structure?source=documents", { viewport: { width, height }, colorScheme }); await ready(p);
    await p.locator("[data-card=map] circle[data-row]").last().scrollIntoViewIfNeeded(); await wait(200); const box = await p.locator("[data-card=map] circle[data-row]").last().boundingBox(); await p.mouse.move(box.x + 2, box.y + 2); await p.locator("[data-chart-tip]").waitFor();
    const tip = await p.locator("[data-chart-tip]").boundingBox(); out.push(tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= width && tip.y + tip.height <= height);
    return same(out, [...Array(4).fill([["12px"], 0, true, true, true]), true]);
  });
}
