// The sidebar, its account menu, the top bar and the simple page switching.
import { URL_, aMade, check, noMade, press, same, signedIn } from "./setup.mjs";

const PAGES = { dashboard: "Dashboard", prompts: "Prompt Library", studio: "Prompt Studio", linkshell: "Linkshell", trash: "Trash", collections: "Collections", gallery: "Gallery", lattice: "Lattice", settings: "Settings", whatsnew: "What's new" };
const side = (p) => p.getByRole("complementary", { name: "Primary" });
const state = (p) => p.locator("aside").getAttribute("data-state");   // also while a dialog hides the rest from screen readers
const until = (p, want, timeout = 2000) => p.waitForFunction((s) => document.querySelector("aside").dataset.state === s, want, { timeout });
const account = (p) => p.getByRole("button", { name: /account and settings/i });
const menu = (p) => p.getByRole("menu");
const shown = (p) => p.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current=page]").innerText();   // the last part: where you are
const box = (l) => l.boundingBox();
const h1 = (id) => (id === "dashboard" ? "Your Claude Code, at a glance" : PAGES[id]);   // the Dashboard is headed by its agent
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const FAR = [1200, 400];   // in the page, away from the sidebar
const openByHover = async (p) => { await p.mouse.move(...FAR); await p.mouse.move(28, 300); await until(p, "peek"); await settled(p); };
const pin = (p) => press(p, "Pin sidebar open");
const narrow = { viewport: { width: 800, height: 800 } }, touch = { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } };
/** Milliseconds from now until the sidebar has the wanted state, measured in the page itself. */
const timed = (p, want, act) => p.evaluate((w) => { const t = performance.now(), el = document.querySelector("aside"); window.__t = new Promise((done) => { new MutationObserver((_, o) => { if (el.dataset.state === w) { o.disconnect(); done(performance.now() - t); } }).observe(el, { attributes: true }); }); }, want).then(act).then(() => p.evaluate(() => window.__t));

// ---- what is in it
await check("eight links in three groups, real addresses, the right page and exactly one mark each", async () => {
  const p = await signedIn();
  const groups = await side(p).getByRole("group").evaluateAll((g) => g.map((x) => [x.getAttribute("aria-label"), ...[...x.querySelectorAll("a")].map((a) => a.getAttribute("href").slice(2))]));
  const bad = [];
  for (const id of Object.keys(PAGES).slice(0, 8)) {
    await side(p).getByRole("link", { name: PAGES[id], exact: true }).click();
    await p.getByRole("heading", { level: 1, name: h1(id), exact: true }).waitFor();
    const marks = await side(p).locator("[aria-current=page]").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
    if (marks.length !== 1 || marks[0] !== "#/" + id || await shown(p) !== PAGES[id] || await p.title() !== "FlowlyStack") bad.push([id, marks, await shown(p)]);
  }
  return same([groups, bad], [[["Overview", "dashboard"], ["Workspace", "prompts", "studio", "linkshell", "trash"], ["Knowledge", "collections", "gallery", "lattice"]], []]);
});
await check("Settings and What's new open and mark no sidebar link", async () => {
  const p = await signedIn(), got = [];
  for (const id of ["settings", "whatsnew"]) { await p.goto(URL_ + "#/" + id); await p.getByRole("heading", { level: 1, name: PAGES[id] }).waitFor(); got.push(await shown(p), await side(p).locator("[aria-current]").count()); }
  return same(got, ["General", 0, "What's new", 0]);   // Settings names its open section, as today
});
await check("an empty or unknown address opens the Dashboard and stays as it is; deeper addresses open their page; Back and Forward work", async () => {
  const p = await signedIn("#/nothing"), got = [await shown(p), new URL(p.url()).hash], id = await aMade(p, { title: "Garden calendar", text: "Made up.", tags: [] });
  try {
    await p.goto(URL_ + "#/constructor"); got.push(await shown(p));
    await p.goto(URL_); got.push(await shown(p));
    await p.goto(URL_ + `#/studio/${id}?x=1`); await p.getByRole("navigation", { name: "Breadcrumb" }).getByText("Garden calendar").waitFor(); got.push(await shown(p));
    await p.goto(URL_ + "#/trash"); got.push(await shown(p));
    await p.goBack(); await p.getByRole("navigation", { name: "Breadcrumb" }).getByText("Garden calendar").waitFor(); got.push(await shown(p));
    await p.goForward(); got.push(await shown(p));
    return same(got, ["Dashboard", "#/nothing", "Dashboard", "Dashboard", "Garden calendar", "Trash", "Garden calendar", "Trash"]);
  } finally { await noMade(p, id); }
});
await check("Cmd or Ctrl and a click opens another tab, this one stays", async () => {
  const p = await signedIn();
  const [other] = await Promise.all([p.context().waitForEvent("page"), side(p).getByRole("link", { name: "Trash" }).click({ modifiers: ["ControlOrMeta"] })]);
  await other.waitForURL(/#\/trash$/);
  return same(await shown(p), "Dashboard");
});
await check("Search: in place, reachable, ready: its name, tooltip and key are announced, and Enter opens the command palette (more in palette.mjs)", async () => {
  const p = await signedIn(), s = p.getByRole("button", { name: "Search", exact: true });
  const got = [await s.getAttribute("title"), await s.getAttribute("aria-disabled"), await s.getAttribute("aria-keyshortcuts"), await p.getByText("not ready").count()];
  await p.keyboard.press("Tab");
  got.push(await s.evaluate((e) => e === document.activeElement), await s.locator("kbd").isVisible());
  await p.keyboard.press("Enter"); await p.getByRole("dialog", { name: "Command palette" }).waitFor();
  got.push(await p.getByRole("dialog").count(), p.url());
  return same(got, ["Go to a page or run an action (⌘K)", null, "Meta+K Control+K", 0, true, true, 1, URL_]);
});

// ---- opening and closing
await check("starts as the strip, also after a reload of a pinned one; names are read out in both states, tooltips only in the strip", async () => {
  const p = await signedIn(), link = side(p).getByRole("link", { name: "Trash" }), got = [await state(p), (await box(side(p))).width, await link.getAttribute("title")];
  await pin(p); await settled(p); got.push(await state(p), (await box(side(p))).width, await link.getAttribute("title"));
  await side(p).getByRole("link", { name: "Gallery" }).click(); got.push(await state(p));
  await p.reload(); await link.waitFor(); got.push(await state(p));
  return same(got, ["strip", 56, "Trash", "pinned", 232, null, "pinned", "strip"]);
});
await check("hover opens it over the page: nothing moves, the page is dimmed a little", async () => {
  const p = await signedIn(), icon = side(p).getByRole("link", { name: "Gallery" }).locator("svg"), place = async () => [await box(p.locator("main")), await box(icon)];
  const before = await place();
  await openByHover(p);
  const after = await place(), dim = await p.locator("[data-dim]").evaluate((e) => [getComputedStyle(e).opacity, getComputedStyle(e).backgroundColor]);
  return same([after, dim, (await box(side(p))).width], [before, ["1", "rgba(28, 43, 49, 0.16)"], 232]);
});
await check("timing: opens after about 120 ms, closes about 140 ms after leaving; a sweep and a short slip change nothing", async () => {
  const p = await signedIn(), got = [];
  await p.mouse.move(...FAR);
  const opened = await timed(p, "peek", () => p.mouse.move(28, 300)), closed = await timed(p, "strip", () => p.mouse.move(...FAR));
  await p.mouse.move(28, 300); await p.mouse.move(...FAR); await p.waitForTimeout(300); got.push(await state(p));   // sweep
  await openByHover(p); await p.mouse.move(...FAR); await p.mouse.move(28, 300); await p.waitForTimeout(300); got.push(await state(p));   // slip
  const ok = opened >= 115 && opened < 320 && closed >= 135 && closed < 340;
  return same([ok || [opened, closed], got], [true, ["strip", "peek"]]);
});
await check("slides: 200 ms to open, 120 ms to close; none with reduced motion", async () => {
  const p = await signedIn(), pace = () => side(p).evaluate((e) => getComputedStyle(e).transitionDuration.split(",")[0]), got = [await pace()];
  await openByHover(p); got.push(await pace());
  await p.emulateMedia({ reducedMotion: "reduce" });
  got.push(await side(p).evaluate((e) => getComputedStyle(e).transitionProperty));
  return same(got, ["0.12s", "0.2s", "none"]);
});
await check("a held mouse button is a drag: it opens only after the button is released", async () => {
  const p = await signedIn();
  await p.mouse.move(...FAR); await p.mouse.down(); await p.mouse.move(28, 300, { steps: 4 }); await p.waitForTimeout(300);
  const held = await state(p);
  await p.mouse.up(); await p.mouse.move(29, 301); await until(p, "peek");
  return same(held, "strip");
});
await check("a click on a link keeps it open until the pointer leaves", async () => {
  const p = await signedIn();
  await openByHover(p); await side(p).getByRole("link", { name: "Lattice" }).click(); await p.waitForTimeout(350);
  const after = [await state(p), await shown(p)];
  await p.mouse.move(...FAR); await until(p, "strip");
  return same(after, ["peek", "Lattice"]);
});
await check("keyboard: Tab into it opens it at once, every row has a ring that is not cut off, Tab out closes it", async () => {
  const p = await signedIn(), bad = [];
  for (let i = 0; i < 10; i++) {   // Search, eight links, account
    await p.keyboard.press("Tab");
    const r = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e), b = e.getBoundingClientRect(), a = document.querySelector("aside").getBoundingClientRect(); return { in: !!e.closest("aside"), ring: s.outlineStyle === "solid" && parseFloat(s.outlineWidth) === 2, room: b.left - a.left >= 4, state: document.querySelector("aside").dataset.state }; });
    if (!r.in || !r.ring || !r.room || r.state !== "peek") bad.push([i, r]);
  }
  await p.waitForTimeout(300); const stays = await state(p);
  await p.keyboard.press("Tab"); await until(p, "strip");
  return same([bad, stays, await p.evaluate(() => document.activeElement.getAttribute("aria-label"))], [[], "peek", "Pin sidebar open"]);
});
await check("Enter on a focused link opens the page and the sidebar stays open", async () => {
  const p = await signedIn();
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
  await p.getByRole("heading", { level: 1, name: "Prompt Library" }).waitFor(); await p.waitForTimeout(300);
  return same(await state(p), "peek");
});
await check("pin: beside the page, which gets narrower; the button says what it does; unpin goes back", async () => {
  const p = await signedIn(), b = p.locator("[data-pin]"), look = async () => [await b.getAttribute("aria-label"), await b.getAttribute("aria-expanded"), (await box(p.locator("main"))).x, await p.locator("[data-dim]").evaluate((e) => getComputedStyle(e).opacity)];
  const got = [await look()];
  await b.click(); await settled(p); got.push(await look());
  await b.click(); await settled(p); got.push(await look());
  const strip = ["Pin sidebar open", "false", 56, "0"];
  return same(got, [strip, ["Unpin sidebar (auto-hide)", "true", 232, "0"], strip]);
});
await check("short window (1180 x 560): the account button can be reached", async () => {
  const p = await signedIn("", { viewport: { width: 1180, height: 560 } });
  await openByHover(p);
  const room = await side(p).evaluate((e) => [e.scrollHeight, e.clientHeight]);
  await account(p).scrollIntoViewIfNeeded(); const b = await box(account(p));
  return b.y + b.height <= 560 || { b, room };
});
await check("a very short window: the sidebar scrolls by itself", async () => {
  const p = await signedIn("", { viewport: { width: 1180, height: 380 } });
  await openByHover(p); await p.mouse.wheel(0, 900); await p.waitForTimeout(200);
  const b = await box(account(p));
  return (b.y + b.height <= 380 && await p.evaluate(() => document.querySelector("aside").scrollTop > 0)) || b;
});

// ---- narrow windows and touch
await check("860 wide and less: a pinned sidebar lies over the page; 861: beside it", async () => {
  const got = [];
  for (const width of [861, 860, 400]) {
    const p = await signedIn("", { viewport: { width, height: 800 } });
    await pin(p); await settled(p);
    got.push([(await box(p.locator("main"))).x, await p.locator("[data-dim]").evaluate((e) => getComputedStyle(e).opacity)]);
  }
  return same(got, [[232, "0"], [56, "1"], [56, "1"]]);
});
await check("narrow and pinned: a page link closes it; a click outside closes it and reaches what is under it", async () => {
  const p = await signedIn("#/settings", narrow), got = [];
  await pin(p); await side(p).getByRole("link", { name: "Trash" }).click(); await until(p, "strip"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); got.push(await shown(p));
  await p.goto(URL_ + "#/settings"); await p.mouse.move(700, 600); await pin(p); await settled(p);
  await p.getByRole("button", { name: "Night", exact: true }).click(); await until(p, "strip");
  got.push(await p.evaluate(() => document.documentElement.classList.contains("dark")));
  return same(got, ["Trash", true]);
});
await check("narrow and pinned: Settings from the account menu leaves it open (kept as it was, see the plan's ideas)", async () => {
  const p = await signedIn("", narrow);
  await pin(p); await account(p).click(); await menu(p).getByRole("menuitem", { name: "Settings" }).click();
  await p.getByRole("heading", { level: 1, name: "Settings" }).waitFor(); await p.waitForTimeout(250);
  return same(await state(p), "pinned");
});
await check("a pinned sidebar stays pinned while the window gets narrow and wide again", async () => {
  const p = await signedIn("", { viewport: { width: 1000, height: 800 } }), got = [];
  await pin(p);
  for (const width of [1000, 800, 1000]) { await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(400); got.push(await state(p), (await box(p.locator("main"))).x); }
  return same(got, ["pinned", 232, "pinned", 56, "pinned", 232]);
});
await check("touch: a tap opens the page, never the sidebar; the menu works; every target is at least 44px and none overlap", async () => {
  const p = await signedIn("", touch), got = [];
  await side(p).getByRole("link", { name: "Trash" }).tap(); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.waitForTimeout(300); got.push(await state(p));
  await account(p).tap(); await menu(p).waitFor(); await p.waitForTimeout(350); got.push(await menu(p).isVisible(), await state(p));
  await menu(p).getByRole("menuitem", { name: "What's new" }).tap(); await p.getByRole("heading", { level: 1, name: "What's new" }).waitFor();
  const rows = await side(p).locator("a, button[aria-label=Search]").evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e, "::after"); return [b.top + parseFloat(s.top), b.bottom - parseFloat(s.bottom)]; }));
  const small = rows.filter(([a, b]) => b - a < 43.9).length, overlap = rows.filter(([a], i) => i && a < rows[i - 1][1] - 0.1).length;
  return same([got, rows.length, small, overlap, (await box(account(p))).height], [["strip", true, "strip"], 9, 0, 0, 44]);
});
await check("no sideways scroll on any page at 400 wide, strip and pinned", async () => {
  const p = await signedIn("", { viewport: { width: 400, height: 850 } }), bad = [], wide = () => p.evaluate(() => [document.documentElement, document.querySelector("main")].map((e) => e.scrollWidth - e.clientWidth));
  for (const id of Object.keys(PAGES)) { await p.goto(URL_ + "#/" + id); await p.getByRole("heading", { level: 1, name: h1(id) }).waitFor(); const w = await wide(); if (w.some((x) => x > 0)) bad.push([id, w]); }
  await pin(p); await settled(p); const w = await wide(); if (w.some((x) => x > 0)) bad.push(["pinned", w]);
  return same(bad, []);
});

// ---- account button and menu
await check("menu: the same items in the same order, above the button, at least 220px wide, inside the window after a resize", async () => {
  const p = await signedIn();
  await account(p).click(); await menu(p).waitFor(); await settled(p);
  const items = await menu(p).getByRole("menuitem").allInnerTexts(), fits = async () => { const m = await box(menu(p)), b = await box(account(p)); return (m.y >= 0 && m.y + m.height <= b.y && m.width >= 220 && Math.abs(m.x - b.x) < 2) || { m, b }; };
  const got = [await menu(p).getByText("Signed in as tester").isVisible(), await fits()];
  await p.mouse.move(28, 300);   // still inside the sidebar when the window is smaller
  await p.setViewportSize({ width: 1400, height: 700 }); await p.waitForTimeout(200); got.push(await fits());
  const version = items.pop();
  return same([items, /^FlowlyStack v\d+\.\d+\.\d+/.test(version), got], [["Settings", "What's new", "Switch to night mode", "Sign out"], true, [true, true, true]]);
});
await check("menu: the version opens Settings > About; no version line when the version is not known", async () => {
  const p = await signedIn();
  await account(p).click(); await menu(p).getByRole("menuitem", { name: /^FlowlyStack v/ }).click();
  await p.waitForURL(/#\/settings\/about$/); await menu(p).waitFor({ state: "hidden" });
  await p.route("**/api/about", (r) => r.fulfill({ json: { name: "FlowlyStack", version: "unknown" } }));
  await p.reload(); await account(p).click(); await menu(p).waitFor();
  return same(await menu(p).getByRole("menuitem").count(), 4);
});
await check("menu closes on a second click, a click outside, a choice, and Esc, which gives the focus back", async () => {
  const p = await signedIn(), gone = () => menu(p).waitFor({ state: "hidden" }), open = async () => { await account(p).click(); await menu(p).waitFor(); };
  await open(); await account(p).click(); await gone();
  await open(); await p.mouse.click(...FAR); await gone();
  await open(); await menu(p).getByRole("menuitem", { name: "Switch to night mode" }).click(); await gone();
  await open(); await p.keyboard.press("Escape"); await gone();
  return same(await p.evaluate(() => document.activeElement.getAttribute("aria-label")), "tester: account and settings");
});
await check("menu keys: Enter opens it, the arrows, Home and End move, Enter chooses", async () => {
  const p = await signedIn(), at = () => p.evaluate(() => document.activeElement.textContent), got = [];
  for (let i = 0; i < 10; i++) await p.keyboard.press("Tab");
  await p.keyboard.press("Enter"); await menu(p).waitFor(); await p.waitForFunction(() => document.activeElement.getAttribute("role") === "menuitem"); got.push(await at());
  await menu(p).getByRole("menuitem", { name: /^FlowlyStack v/ }).waitFor();   // the version comes with its own answer, sometimes a moment later
  await p.keyboard.press("ArrowDown"); got.push(await at());
  await p.keyboard.press("End"); got.push((await at()).startsWith("FlowlyStack v"));
  await p.keyboard.press("Home"); got.push(await at());
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.waitForURL(/#\/whatsnew$/);
  return same(got, ["Settings", "What's new", true, "Settings"]);
});
await check("leaving with the pointer closes the menu, then the sidebar; moving onto the menu does not", async () => {
  const p = await signedIn();
  await openByHover(p); await account(p).click(); await menu(p).waitFor(); await settled(p);
  const m = await box(menu(p)), got = [];
  await p.mouse.move(m.x + m.width / 2, m.y + 60, { steps: 5 }); await p.waitForTimeout(500); got.push(await menu(p).isVisible(), await state(p));
  await p.mouse.move(...FAR); await p.mouse.move(m.x + 60, m.y + 60); await p.waitForTimeout(400); got.push(await menu(p).isVisible());   // a short slip
  await p.mouse.move(...FAR); await menu(p).waitFor({ state: "hidden", timeout: 1000 }); await until(p, "strip", 1500);
  return same(got, [true, "peek", true]);
});
await check("the picture is shown when there is one, else the first letter; a very long name is shortened, the menu has it all", async () => {
  const p = await signedIn(), av = account(p).locator("span").first(), got = [await av.innerText()];
  const png = await p.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } });
  const put = await p.context().request.put(URL_ + "api/profile/avatar", { data: png, headers: { "Content-Type": "image/png" } });
  await p.reload(); await av.locator("img").waitFor();
  got.push(put.ok(), await av.locator("img").evaluate((i) => i.decode().then(() => i.naturalWidth)));
  await p.context().request.delete(URL_ + "api/profile/avatar");
  const long = "Wolfeschlegelsteinhausenbergerdorff the Third of Somewhere";
  await p.route("**/api/auth/state", (r) => r.fulfill({ json: { enabled: true, signed_in: true, username: long, avatar: null } }));
  await p.reload(); await openByHover(p);
  const name = account(p).getByText(long, { exact: true });
  got.push(await name.evaluate((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow));
  await account(p).click(); await menu(p).waitFor(); got.push(await menu(p).locator("b").innerText(), await menu(p).evaluate((e) => e.scrollWidth <= e.clientWidth));
  return same(got, ["T", true, 64, "ellipsis", long, true]);
});

// ---- top bar
await check("day and night: one button and the menu agree, the choice is kept, and the icon follows the computer until then", async () => {
  const p = await signedIn(), label = () => p.locator("header").getByRole("button", { name: /Switch to/ }).getAttribute("aria-label"), got = [await label()];
  await p.emulateMedia({ colorScheme: "dark" }); await p.getByRole("button", { name: "Switch to day mode" }).waitFor();
  await press(p, "Switch to day mode"); got.push(await label(), await p.evaluate(() => localStorage.getItem("flowlystack-theme")));
  await account(p).click(); await menu(p).getByRole("menuitem", { name: "Switch to night mode" }).click(); got.push(await label(), await p.evaluate(() => localStorage.getItem("flowlystack-theme")));
  return same(got, ["Switch to night mode", "Switch to night mode", "light", "Switch to day mode", "dark"]);
});
await check("the page scrolls under the top bar; another page starts at the top", async () => {
  const p = await signedIn("#/", { viewport: { width: 1180, height: 560 } }), y = () => p.locator("main").evaluate((e) => e.scrollTop);
  await p.mouse.move(600, 400); await p.mouse.wheel(0, 300); await p.waitForFunction(() => document.querySelector("main").scrollTop > 50);
  const bar = await box(p.locator("header"));
  await p.goto(URL_ + "#/trash"); await p.goto(URL_ + "#/"); await p.getByRole("heading", { level: 1, name: "Your Claude Code, at a glance" }).waitFor();
  return same([bar.y, bar.height, await y()], [0, 52, 0]);
});
await check("sign out, from the top bar and the menu: Enter would sign out, Cancel, Esc and a click outside do not", async () => {
  const p = await signedIn(), d = p.getByRole("alertdialog"), gone = () => d.waitFor({ state: "hidden" }), got = [];
  const focus = () => p.waitForFunction(() => document.activeElement.closest("[role=alertdialog]") && document.activeElement.textContent === "Sign out").then(() => true);
  const bar = () => p.locator("header").getByRole("button", { name: "Sign out" }).click();
  await bar(); await d.waitFor(); got.push(await focus()); await d.getByRole("button", { name: "Cancel" }).click(); await gone();
  await bar(); await d.waitFor(); await p.keyboard.press("Escape"); await gone();
  await bar(); await d.waitFor(); await p.mouse.click(30, 30); await gone();
  await openByHover(p); await account(p).click(); await menu(p).getByRole("menuitem", { name: "Sign out" }).click(); await d.waitFor(); got.push(await focus());
  await p.mouse.move(...FAR); await p.waitForTimeout(500); got.push(await state(p));   // a question on screen keeps the sidebar open
  await p.keyboard.press("Escape"); await gone(); await p.mouse.move(900, 500); await p.waitForTimeout(400); got.push((await p.context().request.get(URL_ + "api/prompts")).status());
  await bar(); await d.waitFor(); await focus(); await p.keyboard.press("Enter"); await p.waitForURL((u) => u.pathname === "/login");
  return same(got, [true, true, "peek", 200]);
});

// ---- look and loading
await check("hover changes the colour only; no text under 12px; sizes of rows and buttons", async () => {
  const p = await signedIn(); await openByHover(p);
  const l = side(p).getByRole("link", { name: "Gallery" }), look = () => l.evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.boxShadow, s.transform]; });
  const h = async (x) => (await box(x)).height, rest = await look();
  await l.hover(); await settled(p); const hover = await look();
  const small = await p.evaluate(() => [...document.querySelectorAll("aside *, header *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
  return same([rest, hover, small, await h(l), await h(p.locator("header button").first()), await h(p.locator("header"))], [["rgba(0, 0, 0, 0)", "none", "none"], ["rgb(238, 241, 241)", "none", "none"], 0, 34, 26, 52]);
});
await check("a slow font holds the page back, for 1.2 seconds at most; the first thing drawn is the strip", async () => {
  const p = await signedIn();
  await p.route("**/*.woff2", () => {});   // never answered
  await p.addInitScript(() => { const t = performance.now(); new MutationObserver((_, o) => { const a = document.querySelector("aside"); if (a) { window.__first = [performance.now() - t, a.dataset.state, a.getBoundingClientRect().width]; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
  await p.goto(URL_ + "?again=1", { waitUntil: "commit" }); await side(p).waitFor();
  const [ms, s, w] = await p.evaluate(() => window.__first);
  return same([(ms > 1000 && ms < 2500) || ms, s, w], [true, "strip", 56]);
});
if (process.env.SHOTS) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) {
  const p = await signedIn("#/studio", { viewport: { width, height }, colorScheme }), shot = (name) => p.screenshot({ path: `${process.env.SHOTS}/shell-${width}-${colorScheme}-${name}.png` });
  await settled(p); await shot("strip");
  await openByHover(p); await shot("open");
  await account(p).click(); await menu(p).waitFor(); await settled(p); await shot("menu");
  await p.mouse.click(width - 20, 300); await p.waitForTimeout(400); await pin(p); await settled(p); await shot("pinned");
}
