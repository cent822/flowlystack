// Linkshell, stage 9 step 2: the canvas, looking and moving (lines 2.1 to 2.18 of react-stage9-checklist.md, section C2; L9-R5 and R6 are its repairs).
// Loaded by library.mjs after the list's checks, on that file's throwaway server (it already holds the four --linkshell projects and the Lattice's "Lantern plan"). The real build.
// Step 3 made the canvas editable: the checks here that look at what a press does were adjusted, the editing itself is in linkshell-edit.mjs. Opening a project writes nothing but the view; every check that could write watches the requests. The Big plan (test_server.py add-linkshell-big) is added inside the timing check only
// and deleted again, so later checks see the old counts.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, problems, same, signedIn } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function linkshellCanvasChecks({ APP, server }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const projects = async (p) => (await api(p, "linkshell?page_size=200")).items;
  const idOf = async (p, name) => (await projects(p)).find((i) => i.name === name)?.id;
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const hash = (p) => p.evaluate(() => location.hash);
  // opens a project's canvas by its name; `writes` collects every request that is not a read
  const open = async (name, options = {}, tail = "") => {
    const p = await signedIn("?static", options, APP), id = await idOf(p, name), writes = [];
    await api(p, "linkshell/" + id + "/viewport", { method: "PUT", data: { x: 0, y: 0, k: 1 } });   // an earlier check may have moved it: the default is fitted
    p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/linkshell")) writes.push(r.method() + " " + r.url().replace(APP, "").replace(/ls-[0-9a-f]{12}/, "ID")); });
    await p.goto(APP + "#/linkshell/" + id + tail); await p.locator("[data-linkshell-project]").waitFor();
    if (!tail) await p.locator("[data-block]").first().waitFor();
    await wait(150); p.writes = writes; p.pid = id; return p;
  };
  const view = (p) => p.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector("[data-world]")).transform); return { x: +m.e.toFixed(2), y: +m.f.toFixed(2), k: +m.a.toFixed(4) }; });
  const card = (p, title) => p.locator("[data-block]").filter({ has: p.getByText(title, { exact: true }) });
  const titles = (p) => p.locator("[data-block]").evaluateAll((l) => l.map((e) => e.getAttribute("aria-label").replace(/^[A-Za-z]+: /, "").replace(/, (Done|Ready|To do|Skipped)$/, "")));
  const chosen = (p) => p.locator("[data-block][data-selected]").evaluateAll((l) => l.map((e) => e.getAttribute("aria-label").split(": ")[1].replace(/, (Done|Ready|To do|Skipped)$/, "")));
  const stage = (p) => p.locator("[data-stage]");
  const world = (p, wx, wy) => view(p).then(async (v) => { const b = await stage(p).boundingBox(); return [b.x + v.x + wx * v.k, b.y + v.y + wy * v.k]; });
  const key = async (p, k) => { await p.keyboard.press(k); await wait(60); };
  const glide = () => wait(480);
  const fitted = async (p) => { await key(p, "f"); await glide(); return view(p); };
  const ctl = (p, name) => p.getByRole("group", { name: "Zoom" }).getByRole("button", { name });
  const boxes = async (p, sel) => p.locator(sel).evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;

  await check("the plain arithmetic (node only): web/tests/linkshell-geometry.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/linkshell-geometry.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all ok\s*$/.test(r.stdout), true) === true || r.stdout.slice(-400);
  });
  await check("2.1 2.2 2.3 a project opens: the header with its numbers, the tabs, the breadcrumb; Follow is the real view and Outline keeps the header and says it is not rebuilt; nothing is written", async () => {
    const p = await open("Recipe app"), out = [], tail = () => p.getByRole("navigation", { name: "Breadcrumb" }).innerText().then((t) => t.split("\n").map((x) => x.trim()).filter((x) => x && x !== "/").join(" > "));
    out.push(await p.getByRole("heading", { level: 1 }).innerText(), await p.locator("[data-meta]").innerText(), await p.getByRole("navigation", { name: "View" }).locator("a").allInnerTexts(), await p.getByRole("navigation", { name: "View" }).locator("[aria-current=page]").innerText(), await tail(), await p.title().then(() => true));
    for (const [tab, at] of [["Follow", "/follow"], ["Outline", "/outline"]]) {
      await p.getByRole("link", { name: tab, exact: true }).click(); await p.waitForFunction((a) => location.hash.endsWith(a), at); await (at === "/follow" ? p.locator("[data-follow]") : p.getByText("This page is not rebuilt yet. Use the released app for it.")).waitFor(); await wait(100);   // Follow was built in step 5
      out.push((await hash(p)).endsWith(at), await p.getByRole("heading", { level: 1 }).innerText(), await p.locator("[data-stage]").count(), await p.getByText("For testing only").count(), await p.locator("main").evaluate((e) => e.querySelectorAll("button[aria-label=Export], nav[aria-label=View]").length), await tail());
    }
    await p.getByRole("link", { name: "Back", exact: true }).click(); await p.locator("[data-block]").first().waitFor(); out.push((await hash(p)) === "#/linkshell/" + p.pid, p.writes);
    return same(out, ["Recipe app", "· 8 blocks · 1 / 4 done · saved", ["Canvas", "Follow", "Outline"], "Canvas", "Workspace > Linkshell > Recipe app", true,
      true, "Recipe app", 0, 0, 2, "Workspace > Linkshell > Recipe app > Follow", true, "Recipe app", 0, 0, 2, "Workspace > Linkshell > Recipe app > Outline", true, []]);
  });
  await check("2.2 the numbers: no prompts yet, a singular block, and Back goes to the list as it was left", async () => {
    const p = await signedIn("?static#/linkshell?show=todo&sort=name&dir=asc", {}, APP), out = [];
    await p.locator("[data-name]").first().waitFor(); await p.getByRole("link", { name: "Blank plan", exact: true }).click(); await p.locator("[data-linkshell-project]").waitFor();
    out.push(await p.locator("[data-meta]").innerText(), await p.locator("[data-block]").count());
    await p.getByRole("link", { name: "Back", exact: true }).click(); await p.locator("[data-name]").first().waitFor(); out.push(await hash(p));
    return same(out, ["· 1 block · no prompts yet · saved", 1, "#/linkshell?show=todo&sort=name&dir=asc"]);
  });
  await check("2.1 an id the server does not know returns to the list with the message; so does a broken one; a second part that is not a view is the canvas", async () => {
    const out = [];
    for (const id of ["ls-000000000000", "bogus", encodeURIComponent("a/b?c 100% d")]) {
      const p = await signedIn("?static", {}, APP); await p.goto(APP + "#/linkshell/" + id); await p.locator("[data-name]").first().waitFor();
      out.push(await hash(p), await p.locator("[data-slot=toast-popup]").getByText("That project no longer exists.", { exact: true }).count());
    }
    const refused = problems.filter((m) => /status of 404/.test(m) && /\/api\/linkshell\//.test(m)); out.push(refused.length);
    for (const m of refused) problems.splice(problems.indexOf(m), 1);   // the three answers that were asked for
    const p = await open("Garden calendar", {}, "/nothing"); out.push(await p.locator("[data-block]").count());
    return same(out, ["#/linkshell", 1, "#/linkshell", 1, "#/linkshell", 1, 3, 4]);
  });
  await check("2.2 Export: the three downloads, named by the server", async () => {
    const p = await open("Recipe app"), out = [];
    await p.getByRole("button", { name: "Export" }).click(); await p.getByRole("menuitem").nth(2).waitFor(); out.push(await p.getByRole("menuitem").allInnerTexts()); await p.keyboard.press("Escape"); await p.getByRole("menu").waitFor({ state: "detached" });
    for (const name of ["Export Markdown", "Export JSON", "Export to share (zip)"]) { await p.getByRole("button", { name: "Export" }).click(); const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("menuitem", { name }).click()]); out.push(d.suggestedFilename().replace(p.pid, "ID")); }
    return same([out, p.writes], [[["Export Markdown", "Export JSON", "Export to share (zip)"], "ID.md", "ID.json", "recipe-app.zip"], []]);
  });

  await check("2.4 2.8 2.9 opening fits (zoom at most 125%); the grid steps with the zoom; the buttons and the number; the limits 20% and 200%", async () => {
    const p = await open("Recipe app"), out = [], grid = () => stage(p).evaluate((e) => e.style.backgroundSize);
    const v0 = await view(p); out.push(v0.k, await grid(), await ctl(p, /^Zoom 125%/).count());
    await ctl(p, "Zoom out").click(); await glide(); out.push((await view(p)).k, await grid(), await ctl(p, /^Zoom 100%/).count());
    await ctl(p, "Zoom in").click(); await ctl(p, "Zoom in").click(); await glide(); out.push((await view(p)).k);
    await p.getByRole("button", { name: /^Zoom \d+%, press for 100%/ }).click(); await glide(); out.push((await view(p)).k);
    for (let i = 0; i < 14; i++) await ctl(p, "Zoom out").click(); await wait(900); out.push((await view(p)).k, await grid(), await p.getByRole("button", { name: /^Zoom 20%/ }).count());
    await ctl(p, "Fit to screen").click(); await glide(); out.push(await view(p).then((v) => same(v, v0) === true || (near(v.k, v0.k, 0.001) && near(v.x, v0.x) && near(v.y, v0.y))));
    return same(out, [1.25, "22.5px 22.5px", 1, 1, "18px 18px", 1, 1.5625, 1, 0.2, "14.4px 14.4px", 1, true]);   // quick presses add up: 14 presses reach the limit
  });
  await check("2.8 the wheel pans; Ctrl with the wheel zooms round the pointer; the limits hold; a drag on the background, Space with a drag and the middle button pan", async () => {
    const p = await open("Recipe app"), out = [], v0 = await view(p), c = await stage(p).boundingBox(), mx = c.x + c.width / 2, my = c.y + c.height / 2;
    await p.mouse.move(mx, my); await p.mouse.wheel(40, 30); await wait(120); const v1 = await view(p); out.push(near(v1.x, v0.x - 40) && near(v1.y, v0.y - 30) && v1.k === v0.k);
    await p.keyboard.down("Control"); await p.mouse.wheel(0, -100); await wait(150); await p.keyboard.up("Control"); const v2 = await view(p); out.push(v2.k > v1.k);
    await p.keyboard.down("Control"); for (let i = 0; i < 40; i++) await p.mouse.wheel(0, -400); await wait(200); out.push((await view(p)).k); for (let i = 0; i < 60; i++) await p.mouse.wheel(0, 400); await wait(200); out.push((await view(p)).k); await p.keyboard.up("Control");
    await fitted(p); const v3 = await view(p), spot = [c.x + 60, c.y + c.height - 160];   // empty canvas
    await p.mouse.move(...spot); await p.mouse.down(); await p.mouse.move(spot[0] + 80, spot[1] - 50, { steps: 6 }); await p.mouse.up(); const v4 = await view(p); out.push(near(v4.x, v3.x + 80) && near(v4.y, v3.y - 50) && v4.k === v3.k);
    await p.mouse.move(...spot); await p.keyboard.down("Space"); await p.mouse.down(); await p.mouse.move(spot[0] - 30, spot[1] + 20, { steps: 4 }); await p.mouse.up(); await p.keyboard.up("Space"); const v5 = await view(p); out.push(near(v5.x, v4.x - 30) && near(v5.y, v4.y + 20));
    await p.mouse.move(...spot); await p.mouse.down({ button: "middle" }); await p.mouse.move(spot[0] + 25, spot[1] + 25, { steps: 4 }); await p.mouse.up({ button: "middle" }); const v6 = await view(p); out.push(near(v6.x, v5.x + 25) && near(v6.y, v5.y + 25));
    const b = await card(p, "Brief").boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 60, b.y + 20, { steps: 4 }); await p.mouse.up(); const v7 = await view(p), b1 = await card(p, "Brief").boundingBox(); out.push(near(v7.x, v6.x), near(b1.x - b.x, 37.5, 1), await chosen(p)); await key(p, "Meta+z"); out.push(near((await card(p, "Brief").boundingBox()).x, b.x));   // a drag that starts on a card moves the card (step 3) and chooses it; Undo puts it back, so nothing is left to save
    return same(out, [true, true, 2, 0.2, true, true, true, true, true, ["Brief"], true]);
  });
  await check("2.9 the view is remembered: PUT viewport 800 ms after the last move and when the tab is hidden; a reload finds it; a project never moved is fitted; no graph is sent", async () => {
    const p = await open("Garden calendar"), out = [], put = [], rev0 = (await api(p, "linkshell/" + (await idOf(p, "Garden calendar")))).graph.rev, sent = () => p.writes.filter((w) => w.includes("/viewport")).length;
    p.on("request", (r) => { if (r.method() === "PUT" && r.url().endsWith("/viewport")) put.push(r.postDataJSON()); });
    const v0 = await view(p); await wait(1100); out.push(sent());   // opening writes nothing
    await p.mouse.move(700, 500); await p.mouse.wheel(120, 60); await wait(300); out.push(sent()); await wait(800); out.push(sent(), put.length && near(put[0].x, v0.x - 120) && near(put[0].y, v0.y - 60) && near(put[0].k, v0.k, 0.001));
    await p.mouse.wheel(-50, 0); await wait(100); await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await wait(300); out.push(sent());
    const was = await view(p); await p.reload(); await p.locator("[data-block]").first().waitFor(); await wait(200); const now = await view(p); out.push(near(now.x, was.x, 0.1) && near(now.y, was.y, 0.1) && near(now.k, was.k, 0.001));
    out.push(p.writes.filter((w) => !w.includes("/viewport")));
    const g = await api(p, "linkshell/" + p.pid); out.push(g.graph.rev === rev0, g.graph.viewport.k > 0);
    return same(out, [0, 0, 1, true, 2, true, [], true, true]);
  });

  await check("2.5 the cards: each type with its title, chips, status and ports; the badge and the ⋯ are buttons (the Brief has a ⋯ too since step 4: its menu holds only Edit text and settings), the ports are dots; a click on the ⋯ chooses the card and opens its menu", async () => {
    const p = await open("Recipe app"), out = [], ofCard = (t) => card(p, t).evaluate((e) => ({ type: e.dataset.type, status: e.dataset.status ?? null, label: e.getAttribute("aria-label"), chips: [...e.querySelectorAll("span.inline-flex")].map((c) => c.innerText.trim()).filter(Boolean), ports: e.querySelectorAll("[data-port]").length, used: [...e.querySelectorAll("[data-used]")].map((x) => x.dataset.port).sort().join(""), buttons: e.querySelectorAll("button").length, w: e.offsetWidth, h: e.offsetHeight }));
    out.push(await titles(p));
    for (const t of ["Brief", "Design the data", "Write the API", "House style", "Layout ideas", "Ask Mira about the shopping list"]) out.push(await ofCard(t));
    await card(p, "Design the data").locator("svg").last().click({ force: true }); out.push(await chosen(p), p.writes);
    return same(out, [["Brief", "Design the data", "Write the API", "House style", "Ask Mira about the shopping list", "Layout ideas"],
      { type: "start", status: "done", label: "Brief: Brief, Done", chips: ["start"], ports: 4, used: "r", buttons: 2, w: 160, h: 70 },
      { type: "prompt", status: "done", label: "Prompt: Design the data, Done", chips: ["claude"], ports: 4, used: "lr", buttons: 2, w: 190, h: 88 },
      { type: "prompt", status: "skipped", label: "Prompt: Write the API, Skipped", chips: ["codex"], ports: 4, used: "lr", buttons: 2, w: 190, h: 88 },
      { type: "spec", status: null, label: "Spec: House style", chips: ["spec"], ports: 4, used: "r", buttons: 1, w: 190, h: 88 },
      { type: "reference", status: null, label: "Reference: Layout ideas", chips: ["2", "link"], ports: 4, used: "r", buttons: 1, w: 190, h: 88 },
      { type: "note", status: null, label: "Note: Ask Mira about the shopping list", chips: [], ports: 0, used: "", buttons: 1, w: 190, h: 88 }, ["Design the data"], []]);
  });
  await check("2.5 a Ready step, To do steps, and a Prompt with an attached Spec: the status, the 'N ctx' chip", async () => {
    const garden = await open("Garden calendar"), web = await open("Personal website"), out = [];
    out.push(await garden.locator("[data-type=prompt]").evaluateAll((l) => l.map((e) => e.dataset.status)), await garden.locator("[data-status=ready] [data-port]").count());
    out.push(await web.locator("[data-type=prompt]").evaluateAll((l) => l.map((e) => e.dataset.status)), await card(web, "Hero section").locator("span.inline-flex").allInnerTexts(), await card(web, "Design rules").locator("span.inline-flex").allInnerTexts());
    return same(out, [["ready", "todo", "todo"], 4, ["done", "done", "done", "done"], ["codex", "1 ctx"], ["spec"]]);
  });
  await check("2.5 ports: a side with a link is solid and always seen; the others show while the pointer is on the card or it is chosen", async () => {
    const p = await open("Recipe app"), out = [], seen = (t, s) => card(p, t).locator(`[data-port=${s}]`).evaluate((e) => getComputedStyle(e).display !== "none");
    out.push(await seen("Design the data", "r"), await seen("Design the data", "t"));
    await card(p, "Design the data").hover(); out.push(await seen("Design the data", "t"), await seen("Brief", "t"));
    await card(p, "Brief").click(); await p.mouse.move(5, 5); out.push(await seen("Brief", "t"));
    return same(out, [true, false, true, false, true]);
  });
  await check("2.6 the frames: title, counter, chevron; a collapsed one is a 34px row that hides its blocks and holds the links at its edge", async () => {
    const p = await open("Recipe app"), out = [], frames = await p.locator("[data-frame]").evaluateAll((l) => l.map((e) => ({ label: e.getAttribute("aria-label"), text: e.innerText.split("\n").filter(Boolean), h: parseFloat(e.style.height), collapsed: e.dataset.collapsed === "true", grip: e.querySelectorAll("svg").length, events: getComputedStyle(e).pointerEvents })));
    out.push(frames, await titles(p));
    return same(out, [[{ label: "Frame: Phase 1 · Plan, 1/2 done", text: ["Phase 1 · Plan", "1/2"], h: 190, collapsed: false, grip: 2, events: "none" },
      { label: "Frame: Phase 2 · Screens, 0/2 done, collapsed", text: ["Phase 2 · Screens", "0/2"], h: 34, collapsed: true, grip: 1, events: "none" }], ["Brief", "Design the data", "Write the API", "House style", "Ask Mira about the shopping list", "Layout ideas"]]);
  });
  await check("2.7 the links: every one is an order link, solid and the same; the selected one is thicker; one hidden inside a collapsed frame is not drawn; no dashed line anywhere", async () => {
    const p = await open("Recipe app"), out = [], look = () => p.locator("[data-link]").evaluateAll((l) => l.map((e) => { const s = getComputedStyle(e); return [s.strokeWidth, s.strokeDasharray, s.stroke, e.dataset.selected ?? null]; }));
    const first = await look(); out.push(first.length, new Set(first.map((x) => x.slice(0, 3).join("|"))).size, first[0][0], first[0][1]);
    const [x, y] = await p.locator("[data-hit]").nth(1).evaluate((e) => { const pt = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return [m.a * pt.x + m.c * pt.y + m.e, m.b * pt.x + m.d * pt.y + m.f]; });
    await p.mouse.click(x, y); const after = await look(); out.push(after.filter((l) => l[3]).length, after.find((l) => l[3])?.[0], await p.locator("[data-chosen]").innerText());
    out.push(await p.locator("[data-canvas] *").evaluateAll((l) => l.filter((e) => { const s = getComputedStyle(e); return (s.strokeDasharray !== "none" && s.strokeDasharray !== "") || /dashed|dotted/.test(s.borderTopStyle + s.borderBottomStyle + s.outlineStyle); }).length));
    return same(out, [5, 1, "1.5px", "none", 1, "3px", "Chosen: a link", 0]);
  });

  await check("2.10 choosing: a click, Shift adds and takes away, a box, ⌘A, Esc; a click on empty canvas chooses the frame under it or nothing; the outline is 2px orange, 1px away", async () => {
    const p = await open("Recipe app"), out = [], live = () => p.locator("[data-chosen]").innerText();
    await card(p, "Brief").click(); out.push(await chosen(p), await live(), await card(p, "Brief").evaluate((e) => { const s = getComputedStyle(e); return [s.outlineWidth, s.outlineOffset, s.outlineStyle, s.outlineColor]; }));
    await card(p, "House style").click({ modifiers: ["Shift"] }); out.push(await chosen(p), await live()); await card(p, "Brief").click({ modifiers: ["Shift"] }); out.push(await chosen(p));
    await card(p, "Layout ideas").click(); out.push(await chosen(p)); await key(p, "Escape"); await key(p, "Escape"); out.push(await chosen(p), await live());   // the first Esc closes the "Add after…" menu a click opened (step 3), the second clears the choice
    await key(p, "Meta+a"); out.push((await chosen(p)).length, await live()); await key(p, "Escape");
    const [fx, fy] = await world(p, 600, 60); await p.mouse.click(fx, fy); out.push(await p.locator("[data-frame][data-selected]").count(), await live());
    const [ox, oy] = await world(p, 900, 450); await p.mouse.click(ox, oy); out.push(await p.locator("[data-frame][data-selected]").count(), await live());
    await key(p, "Enter"); await key(p, "Delete"); await key(p, "ArrowRight"); out.push(await p.locator("[data-block]").count(), p.writes);
    return same(out, [["Brief"], "Chosen: Brief", ["2px", "1px", "solid", "rgb(242, 95, 41)"], ["Brief", "House style"], "Chosen: 2 blocks", ["House style"], ["Layout ideas"], [], "", 6, "Chosen: 6 blocks", 1, "Chosen: frame Phase 1 · Plan", 0, "", 6, []]);
  });
  await check("2.10 a box with Shift chooses the cards it touches; a click on the box's end chooses nothing more", async () => {
    const p = await open("Recipe app"), out = [], a = await card(p, "Layout ideas").boundingBox(), b = await card(p, "House style").boundingBox();
    const x0 = Math.min(a.x, b.x) - 12, y0 = Math.min(a.y, b.y) - 12, x1 = Math.max(a.x + a.width, b.x + b.width) + 12, y1 = Math.max(a.y + a.height, b.y + b.height) + 12;
    const want = []; for (const t of await titles(p)) { const c = await card(p, t).boundingBox(); if (c.x < x1 && c.x + c.width > x0 && c.y < y1 && c.y + c.height > y0) want.push(t); }
    await p.keyboard.down("Shift"); await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); out.push(await p.locator("[data-stage] > div[aria-hidden=true]").count());
    await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up(); await p.keyboard.up("Shift");
    out.push((await chosen(p)).sort(), want.sort(), want.length >= 2, await p.locator("[data-frame][data-selected]").count(), await p.locator("[data-stage] > div[aria-hidden=true]").count());
    return same([out[0], same(out[1], out[2]), out[3], out[4], out[5]], [1, true, true, 0, 0]);
  });
  await check("2.10 Tab and Shift+Tab walk the Prompts in run order, wrap, and bring a step on screen; F fits; Esc clears the choice and lets go of the focus", async () => {
    const p = await open("Personal website"), out = [], z0 = await view(p); await stage(p).focus();
    for (let i = 0; i < 5; i++) { await key(p, "Tab"); out.push((await chosen(p))[0]); }
    await key(p, "Shift+Tab"); out.push((await chosen(p))[0]);
    await p.mouse.move(800, 500); await p.mouse.wheel(3000, 0); await wait(150); await key(p, "Tab"); await glide(); const b = await card(p, (await chosen(p))[0]).boundingBox(), s = await stage(p).boundingBox(); out.push(b.x >= s.x && b.x + b.width <= s.x + s.width);
    await key(p, "f"); await glide(); out.push(same(await view(p), z0) === true || near((await view(p)).x, z0.x));
    await key(p, "Escape"); out.push(await chosen(p), await p.evaluate(() => document.activeElement === document.body)); await key(p, "Tab"); out.push(await p.evaluate(() => document.activeElement?.hasAttribute("data-stage")), await chosen(p));
    return same(out, ["Scaffold the page", "Write the styles", "Hero section", "Contact form", "Scaffold the page", "Contact form", true, true, [], true, false, []]);   // after Esc the focus is nowhere: Tab goes on to the next control, not into the steps
  });
  await check("2.13 what step 4 added is there and writes nothing by looking: the Project settings button; the ⋯ menu starts with \"Edit text and settings\", the \"Add after…\" menu ends with \"From Studio…\"; Enter on the chosen block opens its panel (no dialog); nothing is written", async () => {
    const p = await open("Recipe app"), out = [];
    out.push(await p.getByRole("button", { name: /Project settings/ }).count());
    await card(p, "Write the API").locator("[data-more]").click(); await wait(200); out.push((await p.locator("[data-popup-menu=card]").innerText()).split("\n")); await key(p, "Escape"); await wait(450);
    await card(p, "Write the API").click(); await wait(250); out.push((await p.locator("[data-popup-menu=add]").innerText()).split("\n")); await key(p, "Escape");
    await key(p, "Enter"); await wait(250); out.push(await p.getByRole("dialog").count(), await p.locator("[data-panel]").count(), await p.locator("[data-panel-title]").inputValue(), p.writes);
    return same(out, [1, ["Write the API", "Edit text and settings", "Duplicate", "Delete"], ["Add after Write the API", "Prompt", "Spec", "Reference", "From Studio…"], 0, 1, "Write the API", []]);
  });

  await check("2.11 2.12 the minimap and the legend: the words; bars by state, the chosen one marked, the view as a frame; a click and a drag jump", async () => {
    const p = await open("Recipe app"), out = [], mm = p.locator("[data-minimap]"), size = await mm.boundingBox(), c = await stage(p).boundingBox();
    out.push([size.width, size.height], Math.round(c.x + c.width - size.x - size.width), Math.round(c.y + c.height - size.y - size.height), await p.locator("[data-legend]").innerText().then((t) => t.split(/\s+/).join(" ")));
    out.push(await mm.locator("rect[data-status]").evaluateAll((l) => l.map((e) => e.dataset.status).sort()), await mm.locator("[data-view]").count());
    await card(p, "Layout ideas").click(); out.push(await mm.locator("rect[data-selected]").count());
    await fitted(p); await p.mouse.move(700, 500); await p.mouse.wheel(0, 0); await key(p, "Escape");
    for (let i = 0; i < 3; i++) await ctl(p, "Zoom in").click(); await glide(); const v0 = await view(p);
    await mm.click({ position: { x: 20, y: 20 } }); await wait(100); const v1 = await view(p);
    await mm.click({ position: { x: 120, y: 70 } }); await wait(100); const v2 = await view(p); out.push(v1.k === v0.k && v2.k === v0.k, v2.x < v1.x && v2.y < v1.y);
    const b = await mm.boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 100, b.y + 60, { steps: 5 }); await p.mouse.up(); const v3 = await view(p); out.push(v3.x < v1.x && v3.k === v0.k);
    return same(out, [[140, 92], 12, 12, "order done ready", ["done", "done", "skipped", "todo", "todo", "todo"], 1, 1, true, true, true]);
  });
  await check("2.14 motion: the zoom buttons glide; with 'reduce motion' they jump", async () => {
    const out = [];
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const p = await open("Recipe app", { reducedMotion }), k0 = (await view(p)).k;
      await ctl(p, "Zoom out").click(); await wait(40); const soon = (await view(p)).k; await wait(300); const later = (await view(p)).k;
      out.push([soon !== later, near(later, k0 / 1.25, 0.001), reducedMotion === "reduce" ? near(soon, later, 0.001) : soon > later]);
      await ctl(p, "Fit to screen").click(); await wait(40); const fit1 = (await view(p)).k; await wait(450); out.push(reducedMotion === "reduce" ? near(fit1, (await view(p)).k, 0.001) : fit1 !== (await view(p)).k);
    }
    return same(out, [[true, true, true], true, [false, true, true], true]);
  });
  await check("2.15 the canvas has a label and a focus stop; the polite region names the choice", async () => {
    const p = await open("Recipe app"), s = stage(p);
    await p.keyboard.press("Tab"); const out = [await s.getAttribute("role"), await s.getAttribute("tabindex"), await s.getAttribute("aria-label")];
    await card(p, "Brief").click(); out.push(await p.locator("[data-chosen]").getAttribute("aria-live"), await p.locator("[data-chosen]").innerText());
    await key(p, "Escape"); await key(p, "Escape"); await p.keyboard.press("Tab"); out.push(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")));   // the first Esc closes the menu a click opened; Esc lets go of the canvas, the next Tab reaches the zoom buttons
    return same(out, ["group", "0", "Linkshell canvas, 8 blocks, 6 links. Keys: Tab and Shift+Tab walk the steps in run order, F fits the plan, Escape clears the choice, Command or Control A chooses every block, Space with a drag pans.", "polite", "Chosen: Brief", "Zoom out"]);
  });

  await check("⌘K on a project: the other two views and Fit (on the canvas only); Fit works; Go to Canvas from Follow", async () => {
    const p = await open("Recipe app"), out = [], v0 = await view(p), ask = async (words) => { await p.keyboard.press("Meta+k"); const box = p.getByRole("dialog").getByRole("combobox"); await box.fill(words); return box; };
    const names = async (words) => { await ask(words); const t = await p.getByRole("dialog").getByRole("option").allInnerTexts(); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "detached" }); return t.map((x) => x.split("\n")[0]); };
    out.push(await names("go to"), await names("fit canvas"));
    await p.mouse.move(700, 500); await p.mouse.wheel(200, 100); await wait(150); out.push((await view(p)).x !== v0.x);
    await ask("fit canvas"); await p.keyboard.press("Enter"); await glide(); const v1 = await view(p); out.push(near(v1.x, v0.x) && near(v1.y, v0.y) && near(v1.k, v0.k, 0.001));
    await ask("go to follow"); await p.keyboard.press("Enter"); await p.locator("[data-follow]").waitFor(); out.push(await names("go to"), await names("fit canvas"));
    await ask("go to canvas"); await p.keyboard.press("Enter"); await p.locator("[data-block]").first().waitFor(); out.push((await hash(p)) === "#/linkshell/" + p.pid);
    return same(out, [["Go to Follow", "Go to Outline"], ["Fit canvas to screen"], true, true, ["Go to Canvas", "Go to Outline"], [], true]);
  });

  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`2.16 2.18 the look at ${width} x ${height}, ${colorScheme}: the name stays, the controls do not overlap or leave the canvas, nothing under 12px, no sideways scroll`, async () => {
    const p = await open("Recipe app", { viewport: { width, height }, colorScheme }), out = [];
    const name = await p.locator("[data-project-name]").boundingBox(), s = await stage(p).boundingBox(), parts = await boxes(p, "[data-legend], [aria-label=Zoom], [data-minimap]");
    out.push(await p.locator("[data-project-name]").innerText(), name.width > 40, parts.length, parts.every((b, i) => parts.every((o, j) => i === j || !overlaps(b, o))), parts.every((b) => b[0] >= s.x && b[2] <= s.x + s.width && b[1] >= s.y && b[3] <= s.y + s.height));
    out.push(await p.locator("main").evaluate((m) => { const small = [...m.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest("svg")).length; return [small, m.scrollWidth <= m.clientWidth]; }));
    const header = await p.locator("[data-linkshell-project] > header").boundingBox(); out.push(header.height < (width < 640 ? 140 : 70), (await p.locator("[data-meta]").boundingBox()).width > 30);
    const cardLook = await card(p, "Brief").evaluate((e) => { const t = e.querySelector("span.grid"); return [getComputedStyle(e).backgroundColor, getComputedStyle(t).backgroundColor]; }); out.push(cardLook[0] !== cardLook[1]);
    return same(out, ["Recipe app", true, 3, true, true, [0, true], true, true, true]);
  });
  await check("2.18 a change of theme redraws nothing: the same card stays, only its colours change", async () => {
    const p = await open("Recipe app"), out = [];
    await card(p, "Brief").evaluate((e) => { e.__mark = 1; }); const before = await card(p, "Brief").evaluate((e) => getComputedStyle(e).backgroundColor + "|" + getComputedStyle(document.querySelector("[data-stage]")).backgroundColor);
    await p.emulateMedia({ colorScheme: "dark" }); await wait(300);
    const after = await card(p, "Brief").evaluate((e) => [e.__mark, getComputedStyle(e).backgroundColor + "|" + getComputedStyle(document.querySelector("[data-stage]")).backgroundColor]);
    return same([after[0], after[1] !== before], [1, true]);
  });

  await check("2.17 timing on a faked plan of 301 blocks, 378 links and 5 frames: first draw, pan and zoom not clearly worse than today's (0.6 s, 60 fps; one 248 ms long task)", async () => {
    await server("add-linkshell-big", "--port", "8391");
    const p = await signedIn("?static", {}, APP), id = await idOf(p, "Big plan"), out = [];
    try {
      await p.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: "longtask", buffered: true }); });
      const t0 = Date.now(); await p.goto(APP + "#/linkshell/" + id); await p.locator("[data-block]").nth(300).waitFor(); const first = Date.now() - t0;
      await wait(1500);
      out.push(await p.locator("[data-block]").count(), await p.locator("[data-link]").count(), await p.locator("[data-frame]").count(), (await view(p)).k > 0.2 && (await view(p)).k < 0.4);
      const long = await p.evaluate(() => window.__long), frames = async (act) => { await p.evaluate(() => { window.__f = []; let last = performance.now(); const tick = (t) => { window.__f.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); }); await act(); await p.evaluate(() => cancelAnimationFrame(window.__raf)); const f = await p.evaluate(() => window.__f); return { fps: Math.round(f.length / (f.reduce((a, b) => a + b, 0) / 1000)), worst: Math.round(Math.max(...f)) }; };
      await p.mouse.move(800, 500);
      const pan = await frames(async () => { for (let i = 0; i < 60; i++) { await p.mouse.wheel(40, 30); await wait(16); } });
      const zoom = await frames(async () => { await p.keyboard.down("Control"); for (let i = 0; i < 40; i++) { await p.mouse.wheel(0, i < 20 ? 60 : -60); await wait(16); } await p.keyboard.up("Control"); });
      console.log(`     timing: first draw ${first} ms, long tasks ${JSON.stringify(long)}, pan ${pan.fps} fps (worst frame ${pan.worst} ms), zoom ${zoom.fps} fps (worst frame ${zoom.worst} ms); today: 600 ms, [248], 60 (67), 60 (17)`);
      out.push(first < 1500, Math.max(0, ...long) < 400, pan.fps >= 40, pan.worst <= 100, zoom.fps >= 50, zoom.worst <= 50);
    } finally { await gone(p, id); }
    return same(out, [301, 378, 5, true, true, true, true, true, true, true]);
  });
  await check("2.17 the Big plan is gone again: the list is back to its five projects", async () => {
    const p = await signedIn("?static", {}, APP); return same((await projects(p)).map((i) => i.name).sort(), ["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"]);
  });
}
