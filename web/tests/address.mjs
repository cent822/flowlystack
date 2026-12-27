// Addresses, the breadcrumb and the unsaved question. L1 to L20 are the lines of the agreed list for this step.
// On the real build, on real prompts, projects and collections made by the checks (and removed at the end). The unsaved text is that of a real prompt (edited() in setup.mjs).
// A page's own words are checked where the page is (linkshell-panel.mjs 4.15, collection-documents.mjs); what a page gets from its address is read from the calls it makes.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LONG_DOC, PASSWORD, URL_, USER, aMade, aProject, aPrompt, aShelf, noMade, noProject, noShelf, check, noisy, edited, expected401, press, promptText as text, same, signedIn } from "./setup.mjs";

const bar = (p) => p.getByRole("navigation", { name: "Breadcrumb" });
/** The visible parts: "name" where you are, "name > address" for a link, "name v" for a menu. */
const trail = (p) => bar(p).evaluate((n) => [...n.querySelectorAll("a, button, [aria-current], div > span:not([aria-hidden]):not(.truncate)")].filter((e) => e.getClientRects().length).map((e) => e.textContent + (e.matches("a") ? " > " + e.getAttribute("href") : e.matches("button") ? " v" : "")));
const go = async (p, hash) => { await p.goto(URL_ + hash); };
const heading = (p, name) => p.getByRole("heading", { level: 1, name, exact: true }).waitFor();
const hash = (p) => new URL(p.url()).hash;
const until = (p, want) => p.waitForFunction((h) => location.hash === h, want).then(() => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));   // and the page is drawn
const menu = (p) => p.getByRole("menu");
const question = (p) => p.getByRole("alertdialog");
const gone = (p) => question(p).waitFor({ state: "hidden" });
const field = text;   // the unsaved text: a real Library prompt's
const find = (p) => p.getByRole("searchbox", { name: "Search prompts" }), studioFind = (p) => p.getByRole("searchbox", { name: "Search Studio prompts" });
const side = (p) => p.getByRole("complementary", { name: "Primary" });
const state = (p) => p.locator("aside").getAttribute("data-state");
const top = (p) => p.locator("main").evaluate((e) => e.scrollTop);
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const typed = async (p, at = prompt) => { await go(p, at); await field(p).fill("words to keep"); };
const answer = (p, name) => question(p).getByRole("button", { name, exact: true }).click();
/** Counts the browser's own "leave this page?" warnings and answers them. */
const warnings = (p, leave) => { const seen = []; p.on("dialog", (d) => { seen.push(d.type()); leave ? d.accept() : d.dismiss(); }); return seen; };

// The breadcrumb names a real collection and its documents (made here, gone at the end)
const LONGT = "A very long made-up name about a paper boat that sails around the koi pond and comes back before the evening", TAGGED = "A boat with a <b>bold</b> sail", LATE = "A name that came late";
const first = await signedIn(), prompt = await aPrompt(first), boat = await aProject(first, "Paper boat"), mk = (title) => aMade(first, { title, text: "Made up.", tags: [] });
const garden = await mk("Garden calendar"), longId = await mk(LONGT), taggedId = await mk(TAGGED), lateId = await mk(LATE), shelf = await aShelf(first), docs = `#/collections/${shelf.id}/documents`, doc = `${docs}/${shelf.doc}`, long = `${docs}/${shelf.long}`;
/** A document's name comes with its text. */
const named = (p, last) => p.waitForFunction((n) => document.querySelector("nav[aria-label=Breadcrumb] [aria-current=page]")?.textContent.startsWith(n), last);

// ---- addresses
await check("L1 a page gets the rest of its address, decoded: ids with / ? % and spaces, a broken %, queries; read from the calls the real pages make", () => noisy(async () => {
  const p = await signedIn(), out = [], seen = [];
  p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/studio/") && !u.pathname.endsWith("/versions")) seen.push(u.pathname); });
  for (const h of ["#/studio/ps-x?from=list", "#/studio/a%2Fb%3Fc%20100%25%20d", "#/studio/50%-off?q=50%", "#/studio/ps-x/?x=%3Cb%3E"]) { seen.length = 0; await go(p, h); await p.waitForTimeout(500); out.push(seen[0]); }
  await go(p, "#/prompts?q=a%20b%26c"); out.push(await find(p).inputValue()); await go(p, "#/studio?q=50%25"); out.push(await studioFind(p).inputValue()); await go(p, "#/studio?q=50%"); out.push(await studioFind(p).inputValue());
  return same(out, ["/api/studio/ps-x", "/api/studio/a%2Fb%3Fc%20100%25%20d", "/api/studio/50%25-off", "/api/studio/ps-x", "a b&c", "50%", "50%"]);
}));
await check("L2 a filter writes itself into the address: no Back step, no jump to the top; Back goes to the page before", async () => {
  const p = await signedIn("#/trash", { viewport: { width: 1180, height: 300 } });
  await go(p, "#/prompts"); await p.locator("main [role=row], main li").first().waitFor().catch(() => {}); await p.waitForTimeout(800); const before = await p.evaluate(() => history.length), f = find(p);
  await f.waitFor(); await p.mouse.move(600, 150); await p.mouse.wheel(0, 300); await p.waitForFunction(() => document.querySelector("main").scrollTop > 50);   // scrolled down, the cursor in the field
  await f.focus({ preventScroll: true }); await p.keyboard.type("e"); await p.waitForTimeout(500); const y = await top(p);
  const out = [hash(p), await p.evaluate(() => history.length) === before, y > 50, await f.evaluate((e) => e === document.activeElement)];
  await p.reload(); await f.waitFor(); out.push(await f.inputValue());
  await p.goBack(); await heading(p, "Trash");
  await p.goForward(); await heading(p, "Prompt Library"); out.push(await f.inputValue());
  return same(out, ["#/prompts?q=e", true, true, true, "e", "e"]);
});
await check("L3 reload, Back, Forward and unknown addresses, with deeper addresses; another address starts at the top", async () => {
  const p = await signedIn(doc, { viewport: { width: 1180, height: 400 } }), out = [], at = async () => out.push((await trail(p)).at(-1));
  await named(p, "Water plants.pdf"); await at(); await p.reload(); await named(p, "Water plants.pdf"); await at();
  await go(p, `#/studio/${garden}?x=1`); await named(p, "Garden calendar"); await at(); await go(p, "#/nothing/here?x=1"); await at(); out.push(hash(p));
  await p.goBack(); await named(p, "Garden calendar"); await at(); await p.goBack(); await named(p, "Water plants.pdf"); await at(); await p.goForward(); await named(p, "Garden calendar"); await at();
  await go(p, "#/dashboard"); await p.mouse.move(600, 300); await p.mouse.wheel(0, 300); await p.waitForFunction(() => document.querySelector("main").scrollTop > 50);
  await go(p, "#/prompts"); await find(p).waitFor(); out.push(await top(p));
  return same(out, ["Water plants.pdf", "Water plants.pdf", "Garden calendar", "Dashboard", "#/nothing/here?x=1", "Garden calendar", "Water plants.pdf", "Garden calendar", 0]);
});
// ---- breadcrumb
await check("L5 every kind of page: the right parts with their addresses, the last one is never a link", () => noisy(async () => {
  const p = await signedIn(), out = {};
  const want = {
    "#/dashboard": ["Overview", "Dashboard"], "#/studio": ["Workspace v", "Prompt Studio"], "#/trash?x=1": ["Workspace v", "Trash"],
    [`#/collections/${shelf.id}`]: ["Knowledge v", "Collections > #/collections", "Pond notes"], [docs]: ["Knowledge v", "Collections > #/collections", "Pond notes"],
    [doc]: ["Knowledge v", "Collections > #/collections", `Pond notes > ${docs}`, "Water plants.pdf"],
    [`#/studio/${garden}`]: ["Workspace v", "Prompt Studio > #/studio", "Garden calendar"],
    [`#/linkshell/${boat}`]: ["Workspace v", "Linkshell > #/linkshell", "Paper boat"],
    [`#/linkshell/${boat}/follow`]: ["Workspace v", "Linkshell > #/linkshell", `Paper boat > #/linkshell/${boat}`, "Follow"],
    [`#/linkshell/${boat}/outline`]: ["Workspace v", "Linkshell > #/linkshell", `Paper boat > #/linkshell/${boat}`, "Outline"],
    "#/settings/keyboard": ["Account v", "Settings > #/settings", "Keyboard"], "#/whatsnew": ["Account v", "What's new"],
  };
  for (const h of Object.keys(want)) {
    await go(p, h);
    await p.waitForFunction((last) => document.querySelector("nav[aria-label=Breadcrumb] [aria-current=page]")?.textContent === last, want[h].at(-1), { timeout: 3000 }).catch(() => {});   // a page that loads first (Settings) names itself a moment later
    out[h] = await trail(p);
  }
  await go(p, "#/studio/ps-nothing"); await p.waitForTimeout(600); out.unnamed = await trail(p);
  const at = await aPrompt(p), name = (await (await p.context().request.get(URL_ + "api/prompts/" + at.split("/")[2])).json()).title;
  await go(p, at); await p.getByRole("textbox", { name: "Title" }).waitFor(); const library = await trail(p);
  if (library.slice(0, 2).join() !== "Workspace v,Prompt Library > #/prompts" || !name.startsWith(library[2].replace("…", ""))) return library;
  const wanted = { ...want, unnamed: ["Workspace v", "Prompt Studio"] }, off = Object.keys(wanted).filter((k) => JSON.stringify(out[k]) !== JSON.stringify(wanted[k])).map((k) => [k, out[k]]);
  return same(off, []);
}));
await check("L6 the group menu holds its pages with the same names and order as the sidebar, the current one is marked; Overview has none", async () => {
  const p = await signedIn(), out = [];
  for (const [h, group] of [["#/studio", "Workspace"], ["#/gallery", "Knowledge"], ["#/whatsnew", "Account"]]) {
    await go(p, h); await bar(p).getByRole("button", { name: group }).click(); await menu(p).waitFor();
    out.push(await menu(p).getByRole("menuitem").evaluateAll((l) => l.map((a) => (a.getAttribute("aria-current") ? "*" : "") + a.textContent + " " + a.getAttribute("href"))), await menu(p).locator("svg").count());
    await p.keyboard.press("Escape"); await menu(p).waitFor({ state: "hidden" });
  }
  const fromSide = await side(p).getByRole("group", { name: "Workspace" }).getByRole("link").evaluateAll((l) => l.map((a) => a.textContent + " " + a.getAttribute("href")));
  await go(p, "#/dashboard"); out.push(await bar(p).getByRole("button").count());
  return same([out, fromSide], [[["Prompt Library #/prompts", "*Prompt Studio #/studio", "Linkshell #/linkshell", "Trash #/trash"], 4, ["Collections #/collections", "*Gallery #/gallery", "Lattice #/lattice"], 3, ["Settings #/settings", "*What's new #/whatsnew"], 2, 0], ["Prompt Library #/prompts", "Prompt Studio #/studio", "Linkshell #/linkshell", "Trash #/trash"]]);
});
await check("L7 the group menu opens on a click, not on hover; arrows, Home, End and Enter; Esc, a click outside and a choice close it", async () => {
  const p = await signedIn("#/studio"), b = bar(p).getByRole("button", { name: "Workspace" }), at = () => p.evaluate(() => document.activeElement.textContent), hidden = () => menu(p).waitFor({ state: "hidden" }), out = [];
  const on = (name) => p.waitForFunction((n) => document.activeElement.textContent === n, name);
  await b.hover(); await p.waitForTimeout(600); out.push(await menu(p).count());
  await b.click(); await menu(p).waitFor(); await p.mouse.click(900, 600); await hidden();
  await b.focus(); await p.keyboard.press("ArrowDown"); await menu(p).waitFor(); await on("Prompt Library");
  await p.keyboard.press("ArrowDown"); out.push(await at()); await p.keyboard.press("End"); out.push(await at()); await p.keyboard.press("Home"); out.push(await at()); await p.keyboard.press("ArrowUp"); await on("Trash");
  await p.keyboard.press("Escape"); await hidden(); out.push(await b.evaluate((e) => e === document.activeElement));
  await p.keyboard.press("Enter"); await menu(p).waitFor(); await on("Prompt Library"); await p.keyboard.press("End"); await p.keyboard.press("Enter"); await until(p, "#/trash"); await hidden();
  return same(out, [0, "Prompt Studio", "Trash", "Prompt Library", true]);
});
await check("L7 touch: a tap opens the menu and chooses; every part answers to 44px", async () => {
  const p = await signedIn(doc, { hasTouch: true, isMobile: true, viewport: { width: 820, height: 900 } });
  await named(p, "Water plants.pdf");
  const tall = await bar(p).locator("a, button").evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e, "::after"); return b.height - parseFloat(s.top) - parseFloat(s.bottom); }));
  await bar(p).getByRole("button", { name: "Knowledge" }).tap(); await menu(p).getByRole("menuitem", { name: "Lattice" }).tap(); await until(p, "#/lattice");
  return same([tall.length, tall.every((h) => h >= 44)], [3, true]) === true || tall;
});
await check("L8 the page name goes to the page's main view; Settings is a plain link", async () => {
  const p = await signedIn(`#/linkshell/${boat}/follow`), out = [];
  await bar(p).getByRole("link", { name: "Linkshell" }).click(); await until(p, "#/linkshell"); out.push(await trail(p));
  await go(p, "#/settings/keyboard"); await bar(p).getByRole("link", { name: "Settings" }).click(); await until(p, "#/settings"); out.push(await trail(p));
  return same(out, [["Workspace v", "Linkshell"], ["Account v", "Settings > #/settings", "General"]]);
});
await check("L9 a name that comes late names its own page only: not another page, not another item of the same page", async () => {
  const p = await signedIn(), out = [];
  await p.route(`**/api/studio/${lateId}`, async (r) => { await new Promise((x) => setTimeout(x, 2000)); await r.continue().catch(() => {}); });   // this prompt answers 2 seconds late
  await go(p, `#/studio/${lateId}`); await bar(p).getByText(LATE).waitFor(); out.push(await trail(p));
  for (const next of ["#/trash", `#/studio/${garden}`]) { await go(p, "#/dashboard"); await go(p, `#/studio/${lateId}`); await go(p, next); await p.waitForTimeout(2300); out.push(await trail(p)); }
  return same(out, [["Workspace v", "Prompt Studio > #/studio", LATE], ["Workspace v", "Trash"], ["Workspace v", "Prompt Studio > #/studio", "Garden calendar"]]);
});
await check("L9 the rule behind it (node only): web/tests/crumbs-pure.mjs passes; no real page can fail it, so it is proved there", async () => {
  const r = await promisify(execFile)(process.execPath, ["tests/crumbs-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
  return r.stdout.trim().endsWith("all ok") || r.stdout.slice(-400);
});
await check("L10 names over 48 characters are cut, over 24 have a tooltip; at 400 wide the rest shortens, the page name never", async () => {
  const p = await signedIn(`#/studio/${longId}`), last = () => bar(p).locator("[aria-current=page]"), out = []; await named(p, "A very long");
  const text = await last().innerText(), full = await last().getAttribute("title"); out.push(text.length, text.endsWith("…"), full.length > 100, full.startsWith(text.slice(0, 48)));
  await go(p, `#/studio/${garden}`); out.push(await last().getAttribute("title"));
  await p.setViewportSize({ width: 400, height: 850 });
  for (const [h, last] of [[`#/studio/${longId}`, "A very long"], [long, LONG_DOC.slice(0, 20)]]) {
    await go(p, h); await named(p, last);
    out.push(await bar(p).evaluate((n) => { const name = n.querySelector("a .truncate"), end = n.querySelector("[aria-current] .truncate"), box = n.getBoundingClientRect(); return [name.scrollWidth <= name.clientWidth, end.scrollWidth > end.clientWidth, end.clientWidth > 20, end.getBoundingClientRect().right <= box.right + 1, document.documentElement.scrollWidth <= innerWidth]; }));
  }
  out.push(await bar(p).getByRole("link", { name: "Pond notes" }).evaluate((e) => e.clientWidth >= 40 || e.clientWidth));   // the item you are in gives way first
  const ok = [true, true, true, true, true];
  return same(out, [49, true, true, true, null, ok, ok, true]);
});
await check("L11 the group is hidden at 480 wide and shown at 481", async () => {
  const p = await signedIn("#/studio", { viewport: { width: 481, height: 800 } }), out = [await trail(p)];
  await p.setViewportSize({ width: 480, height: 800 }); out.push(await trail(p), await bar(p).innerText());
  return same(out, [["Workspace v", "Prompt Studio"], ["Prompt Studio"], "Prompt Studio"]);
});
await check("L12 a name with <b> in it is shown as text", async () => {
  const p = await signedIn(`#/studio/${taggedId}`); await named(p, "A boat with");
  return same([await bar(p).locator("[aria-current=page]").innerText(), await bar(p).locator("b").count()], ["A boat with a <b>bold</b> sail", 0]);
});

// ---- the unsaved question
await check("L13 the question, and nothing unsaved asks nothing (a page's own words are checked on those pages)", async () => {
  const p = await signedIn(prompt), words = async () => [await question(p).getByRole("heading").innerText(), await question(p).locator("[data-slot=dialog-description]").innerText(), ...await question(p).getByRole("button").allInnerTexts()];
  await text(p).waitFor(); await side(p).getByRole("link", { name: "Trash" }).click(); await until(p, "#/trash");
  await typed(p); await side(p).getByRole("link", { name: "Trash" }).click(); const out = [await words()]; await answer(p, "Cancel"); await gone(p);
  return same(out, [["Unsaved changes", "Discard your unsaved changes?", "Cancel", "Discard"]]);
});
await check("L14 L16 it asks for every link in the app and for a typed address; Cancel keeps text and address, Discard goes there", async () => {
  const p = await signedIn(), out = [];
  const account = async (name) => { await p.getByRole("button", { name: /account and settings/i }).click(); await menu(p).getByRole("menuitem", { name }).click(); };
  const ways = {
    sidebar: [() => side(p).getByRole("link", { name: "Trash" }).click(), "#/trash"],
    "account menu": [() => account("What's new"), "#/whatsnew"],
    "version line": [() => account(/^FlowlyStack v/), "#/settings/about"],
    "breadcrumb menu": [async () => { await bar(p).getByRole("button").click(); await menu(p).getByRole("menuitem", { name: "Trash" }).click(); }, "#/trash"],
    "breadcrumb page name": [() => bar(p).getByRole("link", { name: "Prompt Library" }).click(), "#/prompts"],
    "a typed address": [() => p.evaluate(() => { location.hash = "#/trash"; }), "#/trash"],
  };
  for (const [name, [leave, to, from = prompt]] of Object.entries(ways)) {
    await go(p, "#/dashboard"); await typed(p, from);
    await leave(); await question(p).waitFor(); const asked = hash(p);
    await answer(p, "Cancel"); await gone(p); const kept = await field(p).inputValue(), stayed = hash(p);
    await leave(); await answer(p, "Discard"); await until(p, to); await gone(p);
    const left = await field(p).count() ? await field(p).inputValue() : "";
    if ((name === "a typed address" ? hash(p) !== to : asked !== from) || stayed !== from || kept !== "words to keep" || left !== "" || await menu(p).count()) out.push([name, asked, stayed, kept, left]);
    await p.mouse.move(1200, 500);
  }
  return same(out, []);
});
await check("L15 no question for Cmd, Ctrl, Shift or Alt clicks, or for the address that is already open", async () => {
  const p = await signedIn(), out = [], link = side(p).getByRole("link", { name: "Trash" });
  const { at } = await edited(p);
  for (const key of ["ControlOrMeta", "Shift"]) { const [other] = await Promise.all([p.context().waitForEvent("page"), link.click({ modifiers: [key] })]); out.push(await question(p).count()); await other.close(); }
  // Alt-click downloads in Chrome; here it is enough that the app itself does not step in
  out.push(await link.evaluate((a) => { let mine; addEventListener("click", (e) => { mine = e.defaultPrevented; e.preventDefault(); }, { once: true }); a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, altKey: true })); return mine; }), await question(p).count());
  await p.evaluate((h) => { const a = document.body.appendChild(Object.assign(document.createElement("a"), { href: h })); a.click(); a.remove(); }, at);
  out.push(await question(p).count(), hash(p) === at, await text(p).inputValue());
  return same(out, [0, 0, false, 0, 0, true, "words to keep"]);
});
await check("L16 S2 Esc and a click outside keep the text; Enter means Discard, which is the red button", async () => {
  const p = await signedIn(), out = [], ask = async () => { await side(p).getByRole("link", { name: "Trash" }).click(); await question(p).waitFor(); await p.waitForFunction(() => document.activeElement.textContent === "Discard"); };
  const { at, was } = await edited(p);
  await ask(); out.push(await question(p).getByRole("button", { name: "Discard" }).evaluate((e) => getComputedStyle(e).backgroundColor)); await p.keyboard.press("Escape"); await gone(p); out.push(hash(p) === at, await text(p).inputValue());
  await ask(); await p.mouse.click(1200, 850); await gone(p); out.push(hash(p) === at, await text(p).inputValue());
  await ask(); await p.keyboard.press("Enter"); await until(p, "#/trash"); await gone(p);
  await go(p, at); out.push(await text(p).inputValue() === was);
  return same(out, ["rgb(191, 46, 33)", true, "words to keep", true, "words to keep", true]);
});
await check("L17 a page that is gone asks nothing: after Discard the guard went with the page", async () => {
  const p = await signedIn(); await typed(p);
  await side(p).getByRole("link", { name: "Trash" }).click(); await answer(p, "Discard"); await until(p, "#/trash");
  await side(p).getByRole("link", { name: "Gallery" }).click(); await until(p, "#/gallery");
  await side(p).getByRole("link", { name: "Trash" }).click(); await until(p, "#/trash");
  return same(await question(p).count(), 0);
});
await check("L18 reload and closing the tab: the browser warns only while something is unsaved, not after Discard", async () => {
  const p = await signedIn(), seen = warnings(p, true), out = [];
  const { at, was } = await edited(p, "x"); await text(p).fill(was);
  await text(p).click(); await p.reload(); await text(p).waitFor(); out.push(seen.length);
  await text(p).fill("x"); await p.reload(); await text(p).waitFor(); out.push(seen.length);
  await text(p).fill("x"); await bar(p).getByRole("button").click(); await menu(p).getByRole("menuitem", { name: "Trash" }).click(); await answer(p, "Discard"); await until(p, "#/trash"); await p.reload(); await bar(p).waitFor(); out.push(seen.length);
  await go(p, at); await text(p).fill("y"); await text(p).fill(was); await p.reload(); await text(p).waitFor(); out.push(seen.length);
  await text(p).fill("x"); const closed = p.waitForEvent("close"); await p.close({ runBeforeUnload: true }); await closed; out.push(seen.length);
  return same([out, [...new Set(seen)]], [[0, 1, 1, 1, 2], ["beforeunload"]]);
});
await check("L19 narrow: Cancel, Esc and a click outside leave a pinned sidebar open, Discard closes it; the sign-out question closes it as before", async () => {
  const p = await signedIn("", { viewport: { width: 800, height: 800 } }), out = [], leave = async () => { await side(p).getByRole("link", { name: "Trash" }).click(); await question(p).waitFor(); await settled(p); };
  await edited(p); await press(p, "Pin sidebar open"); await settled(p);
  await leave(); await answer(p, "Cancel"); await gone(p); out.push(await state(p));
  await leave(); await p.keyboard.press("Escape"); await gone(p); out.push(await state(p));
  await leave(); await p.mouse.click(700, 700); await gone(p); out.push(await state(p), await text(p).inputValue());
  await leave(); await answer(p, "Discard"); await until(p, "#/trash"); await gone(p); await p.mouse.move(700, 600); await p.waitForTimeout(400); out.push(await state(p));
  await press(p, "Pin sidebar open"); await p.getByRole("button", { name: /account and settings/i }).click(); await menu(p).getByRole("menuitem", { name: "Sign out" }).click(); await answer(p, "Cancel"); await gone(p); await p.waitForTimeout(400); out.push(await state(p));
  return same(out, ["pinned", "pinned", "pinned", "words to keep", "strip", "strip"]);
});
// ?static: without live updates, because one at the wrong moment would be one more refused call
for (const leaves of [false, true]) await check(`L20 sign out with unsaved text: our question, then the browser's warning; ${leaves ? "Leave goes to the login page" : "Stay keeps the page and the text"}`, async () => {
  const p = await signedIn("?static"), seen = warnings(p, leaves); const { at } = await edited(p);
  await p.locator("header").getByRole("button", { name: "Sign out" }).click(); await answer(p, "Sign out");
  if (leaves) { await p.waitForURL((u) => u.pathname === "/login"); return same(seen, ["beforeunload"]); }
  await gone(p); await p.waitForTimeout(300);
  return same([seen, hash(p) === at, await text(p).inputValue(), (await p.context().request.get(URL_ + "api/prompts")).status()], [["beforeunload"], true, "words to keep", 401]);
});
for (const leaves of [false, true]) await check(`L20 the session ended elsewhere, with unsaved text: the browser's warning; ${leaves ? "Leave goes to the login page" : "Stay keeps the page and the text"}`, async () => {
  const p = await signedIn("?static"), seen = warnings(p, leaves); await typed(p);
  await p.context().request.post(URL_ + "api/auth/logout");
  await p.getByRole("button", { name: /^Save/ }).click(); await p.getByPlaceholder("What did you change and why?").press("Enter");   // the next call: the save
  if (leaves) await p.waitForURL((u) => u.pathname === "/login"); else await p.waitForTimeout(800);
  await p.waitForTimeout(300); expected401(1);
  return same([seen, leaves || await field(p).inputValue()], [["beforeunload"], leaves || "words to keep"]);
});
await check("L4 after login, back to the same deeper address with its query", async () => {
  const p = await signedIn(), to = `#/studio/${garden}?page=2&q=a+b`;
  await p.goto("about:blank"); await p.context().clearCookies(); await p.goto(URL_ + "?x=1" + to);   // the old page must be gone first: with no session it would send itself to /login and abort this goto await p.waitForURL((u) => u.pathname === "/login");
  await p.getByLabel("Username").fill(USER); await p.getByLabel("Password", { exact: true }).fill(PASSWORD); await p.getByRole("button", { name: "Log in", exact: true }).click(); await bar(p).waitFor(); await named(p, "Garden calendar");
  return same(p.url(), URL_ + "?x=1" + to);
});
if (process.env.SHOTS) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) {
  const p = await signedIn(long, { viewport: { width, height }, colorScheme }), shot = (name) => p.screenshot({ path: `${process.env.SHOTS}/address-${width}-${colorScheme}-${name}.png` });
  await shot("deep");
  if (width > 480) { await bar(p).getByRole("button").click(); await menu(p).waitFor(); await settled(p); await shot("menu"); await p.keyboard.press("Escape"); }
  await typed(p); await shot("tests"); await side(p).getByRole("link", { name: "Trash" }).click(); await question(p).waitFor(); await settled(p); await shot("question");
}
{ const p = await signedIn(); await noShelf(p, shelf); await noProject(p, boat); for (const id of [garden, longId, taggedId, lateId]) await noMade(p, id); }
