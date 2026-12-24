// The Gallery, stage 7 step 1: frame, filters and Pulse (step 2, Vocabulary and Structure, is in gallery-words.mjs, step 3, Repeats, Craft and the actions, in gallery-repeats.mjs, step 4, Lifecycle, in gallery-lifecycle.mjs, step 5a, Documents mode, in gallery-documents.mjs, all loaded at the end). The numbers are the lines of the agreed list (react-stage7-checklist.md, section C),
// and S7-R1 to R5 are its repairs. Loaded by library.mjs (Q6): it uses that file's throwaway server (--library, about 70 prompts), real build.
// Faked answers of the server (a build in progress, a failure, a small Library) are made in the browser with route(); nothing leaves the computer.
import { check, noisy, same, signedIn, window_ } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function galleryChecks({ APP }) {
  const API = APP + "api/";
  /** The server's own answer, once the snapshot is built. */
  const real = async (p) => { for (let i = 0; i < 90; i++) { const g = await (await p.context().request.get(API + "gallery")).json(); if (g.status.state === "ready") return g; await wait(1000); } throw new Error("the Gallery was not built"); };
  const open = async (hash = "#/gallery", options = {}) => { const p = await signedIn(hash, options, APP); await p.getByRole("heading", { level: 1, name: "Gallery" }).waitFor(); return p; };
  const ready = async (p) => { await p.getByRole("region", { name: "Filters" }).waitFor(); await p.locator("[data-card=cal] svg").waitFor(); };
  /** From now on the server's answer is `edit` of the real one. */
  const fake = async (p, edit) => { const g = await real(p); await p.route(/\/api\/gallery$/, (r) => r.fulfill({ json: edit(structuredClone(g)) })); };
  const text = (p, s) => p.locator(s).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const bar = (p) => text(p, "[aria-label=Filters]");
  const dot = (p) => p.locator("[data-dot][aria-current]").getAttribute("data-dot");
  const first = (g, k) => ({ ...g.snapshot, rows: g.snapshot.rows.slice(0, k).map((r, i) => ({ ...r, i })), n: k, clusters: k < 10 ? [] : g.snapshot.clusters, repeats: [], terms: [] });
  const drag = async (p, from, to) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up(); };

  await check("1.1 1.10 the addresses: a slide for each name, an unknown one shows Pulse, the breadcrumb names the slide, the dots and ‹ › change it without a Back step", async () => {
    const p = await open("#/gallery/craft"); await ready(p);
    const out = [await text(p, "[aria-label='Gallery dashboard'] h2"), await text(p, "[aria-label=Breadcrumb]"), await p.locator("[data-dot]").count()];
    const steps = await p.evaluate(() => history.length);
    await p.getByRole("button", { name: "Lifecycle", exact: true }).click(); await p.waitForFunction(() => location.hash === "#/gallery/lifecycle");
    await p.getByRole("button", { name: "Previous slide" }).click(); await p.waitForFunction(() => location.hash === "#/gallery/craft");
    await p.getByRole("button", { name: "Next slide" }).click(); await p.waitForFunction(() => location.hash === "#/gallery/lifecycle");
    out.push((await p.evaluate(() => history.length)) === steps);
    await p.evaluate(() => { location.hash = "#/gallery/nope"; }); await p.waitForFunction(() => document.querySelector("[aria-label='Gallery dashboard'] h2")?.textContent === "Pulse");
    out.push(await p.evaluate(() => location.hash), await dot(p));
    return same(out, ["Craft", "Knowledge / Gallery / Craft", 6, true, "#/gallery/nope", "pulse"]);
  });
  await check("1.10 the first draw jumps to the slide in the address (the track has no transition when it appears); it slides afterwards; the other slides take no focus", async () => {
    const context = await window_(), r = await context.request.post(API + "auth/login", { data: { username: "tester", password: "koi-pond-test" } });
    if (!r.ok()) throw new Error("sign in failed");
    await context.addInitScript(() => {
      if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1");
      new MutationObserver(() => { const t = document.querySelector("[data-track]"); if (t && !window.__first) window.__first = [t.style.transform, getComputedStyle(t).transitionDuration]; }).observe(document, { childList: true, subtree: true });
    });
    const p = await context.newPage(); await p.goto(APP + "#/gallery/repeats"); await ready(p);
    const out = [await p.evaluate(() => window.__first)];
    await p.waitForTimeout(300);
    out.push(await p.locator("[data-track]").evaluate((e) => getComputedStyle(e).transitionDuration !== "0s"), await p.locator("[data-slide]:not([data-on=true])").evaluateAll((s) => s.every((e) => e.inert)));
    return same(out, [["translateX(-300%)", "0s"], true, true]);
  });
  await check("1.2 1.14 the heading, the lead, the four numbers and the foot line come from the snapshot", async () => {
    const p = await open(); await ready(p);
    const s = (await real(p)).snapshot, days = new Set(s.rows.map((r) => r.d)).size, rep = s.repeats.reduce((a, x) => a + x.n, 0);
    const lead = await text(p, "main p"), nums = await p.locator("[data-numbers] > div").evaluateAll((d) => d.map((e) => [e.querySelector("dd").textContent, e.querySelector("dt").textContent]));
    return same([lead.startsWith(`${s.n} prompts over `), lead.includes("You write most about " + s.clusters[0].terms.slice(0, 3).join(", ")), /mostly around \d+:00, mostly with \w+\.$/.test(lead), await p.getByText("// knowledge").count(), nums,
      (await p.getByText(/^Everything here is computed on this machine from your Library; looking at this page saves and sends nothing\./).count())],
    [true, true, true, 0, [[String(s.n), "prompts"], [String(days), "days with prompts"], [String(s.repeats.length), `repeated ideas (${rep} prompts)`], [s.terms[0].w, "most used word"]], 1]);
  });
  await check("1.3 S7-R1 S7-R2 a call that fails and a build that fails say so in a plain sentence, with the reason after it, and Try again", () => noisy(async () => {
    const p = await open(); await ready(p);
    await p.route(/\/api\/gallery$/, (r) => r.fulfill({ status: 500, body: "no" })); await p.reload();
    await p.getByText("Could not load the Gallery. Is the server running?").waitFor();
    const one = [await p.getByRole("button", { name: "Try again" }).count(), await p.getByRole("region", { name: "Filters" }).count()];
    await p.unroute(/\/api\/gallery$/); await p.getByRole("button", { name: "Try again" }).click(); await ready(p);
    await p.route(/\/api\/gallery$/, (r) => r.fulfill({ json: { status: { state: "error", error: "numpy exploded", stale: false }, snapshot: null } })); await p.reload();
    await p.getByText("The Gallery could not be built. The server said: numpy exploded").waitFor();
    const two = [await p.getByRole("button", { name: "Try again" }).count()];
    let rebuilt = 0; await p.route(/\/api\/gallery\/rebuild$/, (r) => { rebuilt++; r.fulfill({ json: {} }); });
    await p.unroute(/\/api\/gallery$/); await p.getByRole("button", { name: "Try again" }).click(); await ready(p);
    return same([one, two, rebuilt], [[1, 0], [1], 1]);
  }));
  await check("1.3 1.4 'Reading your prompts…' while there is no snapshot; a build in progress is asked again every 1.5 seconds, and looking away stops it", async () => {
    const p = await open(); await ready(p);
    const g = await real(p); let n = 0, calls = 0;
    await p.route(/\/api\/gallery$/, (r) => { calls++; n++; r.fulfill({ json: { status: { ...g.status, state: n < 3 ? "building" : "ready", stale: n < 3 }, snapshot: n === 1 ? null : g.snapshot } }); });
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    n = 0; calls = 0; await p.evaluate(() => { location.hash = "#/gallery"; });
    await p.getByText("Reading your prompts…").waitFor(); for (let i = 0; i < 80 && calls < 3; i++) await wait(100);
    await p.getByRole("region", { name: "Filters" }).waitFor({ timeout: 8000 });
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    const asked = calls; await wait(3500);
    return same([asked >= 3, calls === asked], [true, true]);
  });
  await check("1.5 1.6 1.7 no prompts, under 10, under 50: each says what it needs, with no charts where there are none", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { g.snapshot = { ...g.snapshot, n: 0, rows: [] }; return g; }); await p.reload();
    await p.getByText(/^No prompts yet\. Prompts you send to Claude, Codex or Open WebUI are captured in the Library/).waitFor();
    const none = [await p.locator("[data-numbers]").count(), await p.getByRole("region", { name: "Filters" }).count(), await p.getByRole("region", { name: "Gallery dashboard" }).count(), await text(p, "[aria-label='Selected prompts']")];
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot = first(g, 3); return g; }); await p.reload();
    await p.getByText("3 prompts so far. The Gallery draws its charts from about 10 prompts, and some of them need 50 to say anything; your newest are listed here meanwhile.").waitFor();
    const tiny = [await p.getByRole("region", { name: "Filters" }).count(), await p.getByRole("region", { name: "Gallery dashboard" }).count(), await p.locator("[aria-label='Selected prompts'] li").count()];
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot = first(g, 20); return g; }); await p.evaluate(() => { location.hash = "#/gallery/vocabulary"; }); await p.reload(); await p.locator("[data-card=net]").waitFor();
    const few = [await text(p, "[data-card=net]"), await text(p, "[data-card=cloud]")];
    return same([none, tiny, few], [[0, 0, 0, "Newest prompts No prompts yet. Prompts you send to Claude, Codex or Open WebUI are captured here once the hook is set up."], [0, 0, 3],
      ["Words that go together Words joined by a line often appear in the same prompt. Click a word to filter by it. This chart needs about 50 prompts to say anything; you have 20.",
        "Your words Bigger words are in more prompts. Greetings and filler are left out; Settings > Knowledge lets you add your own words to ignore. Not enough different words yet."]]);
  });
  await check("1.8 1.9 1.13 1.15 the filter bar and the panel: a chip toggles, the count and the panel follow, the focus stays on the chip, Clear all, 'N of M prompts match' is said", async () => {
    const p = await open(); await ready(p);
    const s = (await real(p)).snapshot, out = [];
    out.push(await bar(p), await text(p, "[aria-label='Selected prompts'] h2"), await text(p, "[aria-label='Selected prompts'] header p"), await p.locator("[aria-label='Selected prompts'] li").count());
    const agent = s.agents[1], of = s.rows.filter((r) => r.a === agent).length, chip = p.getByRole("button", { name: agent, exact: true });
    await chip.click(); await p.getByText(`${of} of ${s.n} prompts`, { exact: true }).waitFor();
    out.push(await chip.getAttribute("aria-pressed"), await p.evaluate(() => document.activeElement.dataset.agent), await text(p, "[aria-label='Selected prompts'] h2"), await p.getByText(`${of} of ${s.n} prompts match`).count(), await p.getByRole("button", { name: "Clear all" }).count());
    await p.getByRole("button", { name: "Clear all" }).click(); await p.getByText(`${s.n} of ${s.n} prompts`, { exact: true }).waitFor();
    out.push(await p.getByRole("button", { name: "Clear all" }).count(), await text(p, "[aria-label='Selected prompts'] h2"));
    return same(out, [`AGENT ${s.agents.join(" ")} ${s.n} of ${s.n} prompts`, "Newest prompts", "Click anything in the charts to narrow this list.", Math.min(60, s.n),
      "true", agent, `${of === 1 ? "1 prompt" : of + " prompts"} match`, 1, 1, 0, "Newest prompts"]);
  });
  await check("1.13 the panel: at most 60 rows, newest first, text only (markup in a title stays text), an empty result says so, Open goes to the prompt", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => {
      const rows = g.snapshot.rows;
      g.snapshot.rows = Array.from({ length: 100 }, (_, i) => ({ ...rows[i % rows.length], i, id: "p" + i, t: rows[0].t + 1e6 - i * 1000, title: i === 0 ? '<img src=x onerror="window.__x=1"> "q" & <b>b</b>' : "Row " + i }));
      g.snapshot.n = 100; g.snapshot.agents = [...g.snapshot.agents, "ghost"]; return g;
    });
    await p.reload(); await ready(p);
    const rows = p.locator("[aria-label='Selected prompts'] li"), one = await text(p, "[aria-label='Selected prompts'] li"), out = [await rows.count(), /^\w+ · [A-Z][a-z]{2} \d+, \d{4} <img src=x onerror="window.__x=1"> "q" & <b>b<\/b> Open Tag Promote$/.test(one), await p.evaluate(() => window.__x ?? 0),
      await p.locator("[aria-label='Selected prompts'] img, [aria-label='Selected prompts'] b").count(), await rows.nth(1).locator("a").getAttribute("href"), await text(p, "[aria-label='Selected prompts'] header p")];
    await p.getByRole("button", { name: "claude", exact: true }).click(); out.push(await text(p, "[aria-label='Selected prompts'] header p"));
    await p.getByRole("button", { name: "claude", exact: true }).click(); await p.getByRole("button", { name: "ghost", exact: true }).click(); out.push(await text(p, "[aria-label='Selected prompts']"));
    return same(out, [60, true, 0, 0, "#/prompts/p1", "Click anything in the charts to narrow this list.", "Showing the newest 60.", "0 prompts match Nothing matches these filters. Clear one above."]);
  });
  await check("1.11 the plain ← and → keys change slide and wrap round; not with a modifier, not in a field, not with a dialog open", async () => {
    const p = await open(); await ready(p); const out = [];
    await p.keyboard.press("ArrowRight"); out.push(await dot(p)); await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft"); out.push(await dot(p)); await p.keyboard.press("ArrowRight"); out.push(await dot(p));
    await p.keyboard.press("Shift+ArrowRight"); await p.keyboard.press("Alt+ArrowRight"); out.push(await dot(p));
    await p.keyboard.press("Meta+k"); await p.getByRole("dialog").waitFor(); await p.keyboard.press("ArrowRight"); out.push(await dot(p)); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "hidden" });
    return same(out, ["vocabulary", "lifecycle", "pulse", "pulse", "pulse"]);
  });
  await check("1.12 wide windows hold still and only the cards scroll; below 1100px one slide at a time and the page scrolls; nothing sideways", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1400, 900], [400, 850]]) {
      const p = await open("#/gallery", { viewport: { width, height } }); await ready(p);
      out.push(await p.evaluate(() => { const m = document.querySelector("main"), off = document.querySelector("[data-slide][data-on=false]");
        return [m.scrollWidth <= m.clientWidth, m.scrollHeight <= m.clientHeight + 1, off.getBoundingClientRect().height < 2, Math.round(document.querySelector("[data-card=cal]").getBoundingClientRect().width) > innerWidth - 600 - (innerWidth > 1100 ? 340 : 0)]; }));
    }
    return same(out, [[true, true, false, true], [true, true, false, true], [true, false, true, true]]);
  });
  await check("1.18 S7-R5 the calendar: a square a day; a drag across weeks (also one that starts on a square) picks a range, a click on empty space clears it; the tooltip", async () => {
    const p = await open(); await ready(p); const out = [], box = await p.locator("[data-card=cal] svg").boundingBox();
    await drag(p, [box.x + 60, box.y + 60], [box.x + 130, box.y + 60]);
    await p.locator("[data-clear=range]").waitFor();
    out.push(/^[A-Z][a-z]{2} \d+, \d{4} – [A-Z][a-z]{2} \d+, \d{4}$/.test(await text(p, "[data-clear=range]")), await p.locator("[data-card=cal] [data-chosen]").count(),
      await p.locator("[data-card=cal] rect[data-day]").evaluateAll((r) => r.some((x) => x.style.opacity === "0.3")), await p.locator("[data-card=cal] rect[data-day]").count() > 20);
    await p.mouse.click(box.x + box.width - 4, box.y + box.height - 4); await p.waitForFunction(() => !document.querySelector("[data-clear=range]"));
    await p.locator("[data-card=cal] rect[data-day]").nth(20).hover(); await p.locator("[data-chart-tip]").waitFor();
    out.push(/^[A-Z][a-z]{2} \d+, \d{4} \d+ prompts?$/.test(await text(p, "[data-chart-tip]")));
    return same(out, [true, 1, true, true, true]);
  });
  await check("1.19 S7-R5 the streamgraph: a band for each group; a drag across time (also on a band) picks a range; a click on a band focuses its group and keeps the range; no groups says so", async () => {
    const p = await open(); await ready(p); const out = [await p.locator("[data-card=stream] path[data-group]").count()], box = await p.locator("[data-card=stream] svg").boundingBox();
    await drag(p, [box.x + box.width * 0.3, box.y + 120], [box.x + box.width * 0.7, box.y + 120]);
    await p.locator("[data-clear=range]").waitFor(); out.push(await p.locator("[data-clear=cluster]").count());
    await p.mouse.click(box.x + box.width * 0.5, box.y + 120); await p.locator("[data-clear=cluster]").waitFor();
    out.push(await p.locator("[data-clear=range]").count(), (await p.locator("[data-card=stream] path[data-group]").evaluateAll((s) => s.filter((e) => e.style.opacity === "0.22").length)) === 7);
    await p.getByRole("button", { name: "Clear all" }).click();
    out.push(await p.locator("[data-card=stream] path[data-group]").first().evaluate((e) => e.style.opacity));
    await p.mouse.click(box.x + box.width * 0.5, box.y + 8);   // empty space with no range set changes nothing
    out.push(await p.locator("[data-clear]").count());
    await fake(p, (g) => { g.snapshot.clusters = []; g.snapshot.rows.forEach((r) => { r.c = 0; }); return g; }); await p.reload(); await p.getByText("No topic groups could be made from these prompts.").waitFor();
    return same(out, [8, 0, 1, true, "0.88", 0]);
  });
  await check("1.20 the ridgeline: a ridge for each agent, each to its own peak; a click on a ridge filters by that agent and a second click clears it", async () => {
    const p = await open(); await ready(p); const s = (await real(p)).snapshot;
    const path = p.locator("[data-card=ridge] path[data-agent]").first(), r = await path.boundingBox(), name = await path.getAttribute("data-agent");
    const x = r.x + r.width / 2, y = r.y + r.height - 3;
    await p.mouse.move(x, y); await p.locator("[data-chart-tip]").waitFor(); const tip = await text(p, "[data-chart-tip]");
    await p.mouse.click(x, y); await p.getByRole("button", { name, exact: true }).and(p.locator("[aria-pressed=true]")).waitFor();
    await p.mouse.click(x, y); await p.waitForFunction(() => !document.querySelector("[data-agent][aria-pressed=true]"));
    return same([await p.locator("[data-card=ridge] path[data-agent]").count(), new RegExp(`^${name} \\d+ prompts? · peak around \\d+:00$`).test(tip)], [s.agents.length, true]);
  });
  await check("1.21 1.22 the captions are today's words; the other five slides have their dots, titles, how lines and cards; no card says it is not rebuilt yet (Lifecycle came in step 4)", async () => {
    const p = await open(); await ready(p); const out = [];
    out.push(await text(p, "[data-how]"), await p.locator("[data-slide=pulse] [data-card]").evaluateAll((c) => c.map((e) => e.querySelector("p").textContent)));
    for (const id of ["vocabulary", "structure", "repeats", "craft", "lifecycle"]) {
      await p.evaluate((h) => { location.hash = h; }, "#/gallery/" + id); await p.waitForFunction((i) => document.querySelector("[data-dot][aria-current]")?.dataset.dot === i, id);
      out.push([await text(p, "[data-how]"), await p.locator(`[data-slide=${id}] [data-card]`).count(), await p.locator(`[data-slide=${id}] [data-card] .hint`).allInnerTexts().then((t) => t.filter((x) => /not rebuilt yet/.test(x)).length)]);
    }
    return same([out[0], out[1], out.slice(2).map((o) => o[2]), out.slice(2).map((o) => o[1]), out.slice(2).map((o) => o[0])], ["When and how you work. Drag across the calendar or the streamgraph to pick a time range.",
      ["Each square is a day; the more it stands out, the more prompts.", "Each colour is a group of similar prompts; thicker means more of them that month. Click a colour to focus.", "Higher means more prompts at that hour. Click a ridge to filter by agent."],
      [0, 0, 0, 0, 0], [3, 3, 1, 2, 3],
      ["What you write about. Click a word to see only the prompts that use it.", "How your prompts group by meaning. Drag a box on the map to select; click a bubble to focus a group.", "What you rewrite. Prompts that say nearly the same thing are good candidates for one template.",
        "How your prompts differ in style. Drag on an axis to select, for example long prompts with code.", "Which prompts grow up. Most are never touched after capture; this shows where the ones that are go."]]);
  });
  await check("1.16 a change of theme recolours the charts without a reload", async () => {
    const p = await open("#/gallery", { colorScheme: "light" }); await ready(p);
    const fill = () => p.locator("[data-card=stream] path[data-group='6']").evaluate((e) => getComputedStyle(e).fill), day = await fill();
    await p.emulateMedia({ colorScheme: "dark" }); await p.waitForFunction((d) => getComputedStyle(document.querySelector("[data-card=stream] path[data-group='6']")).fill !== d, day);
    return same([day, await fill()], ["rgb(142, 44, 90)", "rgb(242, 145, 165)"]);
  });
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: S7-R3 chart text is 12px (the words of the cloud are 13 to 46px), nothing under 12px, no sideways scroll, S7-R4 the tooltip stays inside the window`, async () => {
    const p = await open("#/gallery", { viewport: { width, height }, colorScheme }); await ready(p);
    const r = await p.evaluate(() => { const main = document.querySelector("main"), sizes = new Set([...document.querySelectorAll("main [data-card]:not([data-card=cloud]) svg text")].map((t) => getComputedStyle(t).fontSize));
      const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return [[...sizes].sort(), small, main.scrollWidth <= main.clientWidth]; });
    const box = await p.locator("[data-card=cal] rect[data-day]").last().boundingBox(); await p.mouse.move(box.x + 2, box.y + 2);
    const tip = await p.locator("[data-chart-tip]").boundingBox();
    return same([...r, tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= width && tip.y + tip.height <= height], [["12px"], 0, true, true]);
  });
  await check("⌘K has a slide for each name and 'Refresh Gallery', which asks for a rebuild and says so", async () => {
    const p = await open(); await ready(p); let rebuilt = 0;
    await p.route(/\/api\/gallery\/rebuild$/, (r) => { rebuilt++; r.fulfill({ json: {} }); });
    await p.keyboard.press("Meta+k"); await p.keyboard.type("gallery"); await p.getByRole("option", { name: /Refresh Gallery/ }).waitFor();
    const names = await p.getByRole("option").allInnerTexts().then((t) => t.map((x) => x.split("\n")[0]).filter((n) => n.startsWith("Gallery:")));
    await p.getByRole("option", { name: /Refresh Gallery/ }).click(); await p.getByText("Rebuilding the Gallery.").waitFor();
    await p.keyboard.press("Meta+k"); await p.keyboard.type("gallery: craft"); await p.getByRole("option", { name: /Gallery: Craft/ }).click(); await p.waitForFunction(() => location.hash === "#/gallery/craft");
    return same([names, rebuilt], [["Gallery: Pulse", "Gallery: Vocabulary", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Lifecycle", "Gallery: Documents"], 1]);
  });
  // step 2: Vocabulary and Structure (Q6: a second file, on the same server)
  await (await import("./gallery-words.mjs")).wordsChecks({ APP, open, ready, fake, real, text, bar, drag, first });
  // step 3: Repeats and Craft, and the actions (Q7: a third file, on the same server; it writes, and puts everything back)
  await (await import("./gallery-repeats.mjs")).repeatsChecks({ APP, open, ready, fake, real, text, bar, drag, first });
  // step 4: Lifecycle (Q7: a fourth file, on the same server; it only reads, except one Tag that it puts back)
  await (await import("./gallery-lifecycle.mjs")).lifecycleChecks({ APP, open, ready, fake, real, text });
  // step 5a: Documents mode, first part (Q10: a fifth file, on the same server, which has made-up documents: test_server.py --documents; it only reads)
  await (await import("./gallery-documents.mjs")).documentsChecks({ APP, text, drag });
  // step 5b: Documents mode, second part (Shape, Use, the passage map: a sixth file, on the same server; it only reads)
  await (await import("./gallery-documents-use.mjs")).useChecks({ APP, text, drag });
}
