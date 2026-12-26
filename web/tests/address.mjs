// Addresses, the breadcrumb and the unsaved question. L1 to L20 are the lines of the agreed list for this step.
// All on the test build. The unsaved text is that of a real prompt (edited() in setup.mjs); what only the made-up page has (its own words, going
// by code, a link in the page, the Gallery let through, "Load again") is in tests/app/made-up.tsx.
import { LONG_DOC, PASSWORD, TEST_URL as URL_, USER, aPrompt, aShelf, noShelf, check, edited, expected401, press, promptText as text, same, signedInTest as signedIn } from "./setup.mjs";

const bar = (p) => p.getByRole("navigation", { name: "Breadcrumb" });
/** The visible parts: "name" where you are, "name > address" for a link, "name v" for a menu. */
const trail = (p) => bar(p).evaluate((n) => [...n.querySelectorAll("a, button, [aria-current], div > span:not([aria-hidden]):not(.truncate)")].filter((e) => e.getClientRects().length).map((e) => e.textContent + (e.matches("a") ? " > " + e.getAttribute("href") : e.matches("button") ? " v" : "")));
const go = async (p, hash) => { await p.goto(URL_ + hash); };
const heading = (p, name) => p.getByRole("heading", { level: 1, name, exact: true }).waitFor();
const hash = (p) => new URL(p.url()).hash;
const until = (p, want) => p.waitForFunction((h) => location.hash === h, want).then(() => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));   // and the page is drawn
const got = (p) => p.getByRole("region", { name: "What this page got from its address" }).locator("dl > div").evaluateAll((l) => l.map((d) => [...d.children].map((c) => c.textContent)));
const menu = (p) => p.getByRole("menu");
const question = (p) => p.getByRole("alertdialog");
const gone = (p) => question(p).waitFor({ state: "hidden" });
const field = (p) => p.getByRole("textbox", { name: "Unsaved text", exact: true });
const side = (p) => p.getByRole("complementary", { name: "Primary" });
const state = (p) => p.locator("aside").getAttribute("data-state");
const top = (p) => p.locator("main").evaluate((e) => e.scrollTop);
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const typed = async (p, at = "#/linkshell/ls-1") => { await go(p, at); await field(p).fill("words to keep"); };
const answer = (p, name) => question(p).getByRole("button", { name, exact: true }).click();
/** Counts the browser's own "leave this page?" warnings and answers them. */
const warnings = (p, leave) => { const seen = []; p.on("dialog", (d) => { seen.push(d.type()); leave ? d.accept() : d.dismiss(); }); return seen; };

// The breadcrumb names a real collection and its documents (made here, gone at the end)
const first = await signedIn(), shelf = await aShelf(first), docs = `#/collections/${shelf.id}/documents`, doc = `${docs}/${shelf.doc}`, long = `${docs}/${shelf.long}`;
/** A document's name comes with its text. */
const named = (p, last) => p.waitForFunction((n) => document.querySelector("nav[aria-label=Breadcrumb] [aria-current=page]")?.textContent.startsWith(n), last);

// ---- addresses
await check("L1 a page gets the rest of its address, decoded: every form, ids with / ? % and spaces, a broken %", async () => {
  const p = await signedIn(), out = [];
  for (const h of ["#/linkshell/ps-1?from=list", "#/linkshell/new", "#/linkshell/ls-1/follow", "#/linkshell/col-1/documents/doc-1?page=2&q=a%20b", "#/linkshell/pulse?source=documents", "#/linkshell/run-1?x=1", "#/linkshell/a%2Fb%3Fc%20100%25%20d", "#/linkshell/50%-off?q=50%", "#/linkshell/ls-1/?x=%3Cb%3E"]) { await go(p, h); await p.getByRole("region", { name: "What this page got from its address" }).waitFor(); out.push((await got(p)).map(([k, v]) => `${k}=${v}`).join("; ")); }
  return same(out, ["Part 1=ps-1; Query from=list", "Part 1=new", "Part 1=ls-1; Part 2=follow", "Part 1=col-1; Part 2=documents; Part 3=doc-1; Query page=2; Query q=a b", "Part 1=pulse; Query source=documents", "Part 1=run-1; Query x=1", "Part 1=a/b?c 100% d", "Part 1=50%-off; Query q=50%", "Part 1=ls-1; Query x=<b>"]);
});
await check("L2 a filter writes itself into the address: no Back step, no jump to the top; Back goes to the page before", async () => {
  const p = await signedIn("#/trash", { viewport: { width: 1180, height: 400 } });
  await go(p, "#/linkshell/ls-1"); const before = await p.evaluate(() => history.length), f = p.getByLabel("Filter, written into the address");
  await f.click(); await f.pressSequentially("koi & a b"); const y = await top(p);
  const out = [hash(p), await got(p), await p.evaluate(() => history.length) === before, y > 50, await f.evaluate((e) => e === document.activeElement)];
  await p.reload(); await f.waitFor(); out.push(await f.inputValue());
  await p.goBack(); await heading(p, "Trash");
  await p.goForward(); await heading(p, "Linkshell"); out.push(await f.inputValue());
  return same(out, ["#/linkshell/ls-1?q=koi+%26+a+b", [["Part 1", "ls-1"], ["Query q", "koi & a b"]], true, true, true, "koi & a b", "koi & a b"]);
});
await check("L3 reload, Back, Forward and unknown addresses, with deeper addresses; another address starts at the top", async () => {
  const p = await signedIn(doc, { viewport: { width: 1180, height: 400 } }), out = [], at = async () => out.push((await trail(p)).at(-1));
  await named(p, "Water plants.pdf"); await at(); await p.reload(); await named(p, "Water plants.pdf"); await at();
  await go(p, "#/linkshell/pulse?x=1"); await at(); await go(p, "#/nothing/here?x=1"); await at(); out.push(hash(p), await p.getByText("What this page got").count() + await p.locator("dl").count());
  await p.goBack(); await at(); await p.goBack(); await named(p, "Water plants.pdf"); await at(); await p.goForward(); await at();
  await go(p, "#/linkshell/ls-2"); await p.mouse.move(600, 300); await p.mouse.wheel(0, 300); await p.waitForFunction(() => document.querySelector("main").scrollTop > 50);
  await go(p, "#/linkshell/ls-1"); await p.getByText("Part 1").waitFor(); out.push(await top(p));
  return same(out, ["Water plants.pdf", "Water plants.pdf", "Pulse", "Dashboard", "#/nothing/here?x=1", 0, "Pulse", "Water plants.pdf", "Pulse", 0]);
});

// ---- breadcrumb
await check("L5 every kind of page: the right parts with their addresses, the last one is never a link", async () => {
  const p = await signedIn(), out = {};
  const want = {
    "#/dashboard": ["Overview", "Dashboard"], "#/studio": ["Workspace v", "Prompt Studio"], "#/trash?x=1": ["Workspace v", "Trash"],
    [`#/collections/${shelf.id}`]: ["Knowledge v", "Collections > #/collections", "Pond notes"], [docs]: ["Knowledge v", "Collections > #/collections", "Pond notes"],
    [doc]: ["Knowledge v", "Collections > #/collections", `Pond notes > ${docs}`, "Water plants.pdf"],
    "#/linkshell/ls-1": ["Workspace v", "Linkshell > #/linkshell", "Paper boat"],
    "#/linkshell/ls-1/follow": ["Workspace v", "Linkshell > #/linkshell", "Paper boat > #/linkshell/ls-1", "Follow"],
    "#/linkshell/ls-1/outline": ["Workspace v", "Linkshell > #/linkshell", "Paper boat > #/linkshell/ls-1", "Outline"],
    "#/linkshell/pulse": ["Workspace v", "Linkshell > #/linkshell", "Pulse"], "#/settings/keyboard": ["Account v", "Settings > #/settings", "Keyboard"], "#/whatsnew": ["Account v", "What's new"],
  };
  for (const h of Object.keys(want)) {
    await go(p, h);
    await p.waitForFunction((last) => document.querySelector("nav[aria-label=Breadcrumb] [aria-current=page]")?.textContent === last, want[h].at(-1), { timeout: 3000 }).catch(() => {});   // a page that loads first (Settings) names itself a moment later
    out[h] = await trail(p);
  }
  await go(p, "#/linkshell/ps-slow"); out.unnamed = await trail(p);
  const at = await aPrompt(p), name = (await (await p.context().request.get(URL_ + "api/prompts/" + at.split("/")[2])).json()).title;
  await go(p, at); await p.getByRole("textbox", { name: "Title" }).waitFor(); const library = await trail(p);
  if (library.slice(0, 2).join() !== "Workspace v,Prompt Library > #/prompts" || !name.startsWith(library[2].replace("…", ""))) return library;
  return same(out, { ...want, unnamed: ["Workspace v", "Linkshell"] });
});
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
  const p = await signedIn("#/linkshell/ls-1/follow"), out = [];
  await bar(p).getByRole("link", { name: "Linkshell" }).click(); await until(p, "#/linkshell"); out.push(await trail(p));
  await go(p, "#/settings/keyboard"); await bar(p).getByRole("link", { name: "Settings" }).click(); await until(p, "#/settings"); out.push(await trail(p));
  return same(out, [["Workspace v", "Linkshell"], ["Account v", "Settings > #/settings", "General"]]);
});
await check("L9 a name that comes late names its own page only: not another page, not another item of the same page", async () => {
  const p = await signedIn("#/linkshell/ps-slow"), out = [];
  await bar(p).getByText("A name that came late").waitFor(); out.push(await trail(p));
  for (const next of ["#/trash", "#/linkshell/ps-1"]) { await go(p, "#/dashboard"); await go(p, "#/linkshell/ps-slow"); await go(p, next); await p.waitForTimeout(2300); out.push(await trail(p)); }
  return same(out, [["Workspace v", "Linkshell > #/linkshell", "A name that came late"], ["Workspace v", "Trash"], ["Workspace v", "Linkshell > #/linkshell", "Garden calendar"]]);
});
await check("L10 names over 48 characters are cut, over 24 have a tooltip; at 400 wide the rest shortens, the page name never", async () => {
  const p = await signedIn("#/linkshell/ps-long"), last = () => bar(p).locator("[aria-current=page]"), out = [];
  const text = await last().innerText(), full = await last().getAttribute("title"); out.push(text.length, text.endsWith("…"), full.length > 100, full.startsWith(text.slice(0, 48)));
  await go(p, "#/linkshell/ps-1"); out.push(await last().getAttribute("title"));
  await p.setViewportSize({ width: 400, height: 850 });
  for (const [h, last] of [["#/linkshell/ps-long", "A very long"], [long, LONG_DOC.slice(0, 20)]]) {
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
  const p = await signedIn("#/linkshell/ps-tag");
  return same([await bar(p).locator("[aria-current=page]").innerText(), await bar(p).locator("b").count()], ["A boat with a <b>bold</b> sail", 0]);
});

// ---- the unsaved question
await check("L13 the question, and a page's own words; nothing unsaved asks nothing", async () => {
  const p = await signedIn("#/linkshell/ls-1"), words = async () => [await question(p).getByRole("heading").innerText(), await question(p).locator("[data-slot=dialog-description]").innerText(), ...await question(p).getByRole("button").allInnerTexts()];
  await press(p, "Go to Trash by code"); await until(p, "#/trash");
  await typed(p); await press(p, "Go to Trash by code"); const out = [await words()]; await answer(p, "Cancel"); await gone(p);
  await press(p, "Use the page's own words"); await press(p, "Go to Trash by code"); out.push(await words());
  return same(out, [["Unsaved changes", "Discard your unsaved changes?", "Cancel", "Discard"], ["Leave this block?", "A block has text that is not saved. Leave and discard it?", "Cancel", "Discard"]]);
});
await check("L14 L16 it asks for every link in the app and for code; Cancel keeps text and address, Discard goes there", async () => {
  const p = await signedIn(), out = [];
  const account = async (name) => { await p.getByRole("button", { name: /account and settings/i }).click(); await menu(p).getByRole("menuitem", { name }).click(); };
  const ways = {
    sidebar: [() => side(p).getByRole("link", { name: "Trash" }).click(), "#/trash"],
    "account menu": [() => account("What's new"), "#/whatsnew"],
    "version line": [() => account(/^FlowlyStack v/), "#/settings/about"],
    "breadcrumb menu": [async () => { await bar(p).getByRole("button").click(); await menu(p).getByRole("menuitem", { name: "Trash" }).click(); }, "#/trash"],
    "breadcrumb page name": [() => bar(p).getByRole("link", { name: "Linkshell" }).click(), "#/linkshell", "#/linkshell/ls-1"],
    "link in the page": [() => p.getByRole("link", { name: "A Studio prompt", exact: true }).click(), "#/linkshell/ps-1?from=list"],
    code: [() => press(p, "Go to Trash by code"), "#/trash"],
  };
  for (const [name, [leave, to, from = "#/linkshell/ls-1"]] of Object.entries(ways)) {
    await go(p, "#/dashboard"); await typed(p, from);
    await leave(); await question(p).waitFor(); const asked = hash(p);
    await answer(p, "Cancel"); await gone(p); const kept = await field(p).inputValue(), stayed = hash(p);
    await leave(); await answer(p, "Discard"); await until(p, to); await gone(p);
    const left = await field(p).count() ? await field(p).inputValue() : "";
    if (asked !== from || stayed !== from || kept !== "words to keep" || left !== "" || await menu(p).count()) out.push([name, asked, stayed, kept, left]);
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
await check("L17 the page decides by target: the Gallery is let through; a page that is gone asks nothing", async () => {
  const p = await signedIn(); await typed(p);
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
  await press(p, "Load again");
  if (leaves) await p.waitForURL((u) => u.pathname === "/login"); else await p.getByText("Couldn't load your prompts").waitFor();
  await p.waitForTimeout(300); expected401(2);
  return same([seen, leaves || await field(p).inputValue()], [["beforeunload"], leaves || "words to keep"]);
});
await check("L4 after login, back to the same deeper address with its query", async () => {
  const p = await signedIn(), to = "#/linkshell/a%2Fb/documents/50%25?page=2&q=a+b";
  await p.context().clearCookies(); await p.goto(URL_ + "?x=1" + to); await p.waitForURL((u) => u.pathname === "/login");
  await p.getByLabel("Username").fill(USER); await p.getByLabel("Password", { exact: true }).fill(PASSWORD); await p.getByRole("button", { name: "Log in", exact: true }).click(); await bar(p).waitFor();
  return same([p.url(), (await got(p)).map((r) => r[1])], [URL_ + "?x=1" + to, ["a/b", "documents", "50%", "2", "a b"]]);
});

if (process.env.SHOTS) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) {
  const p = await signedIn(long, { viewport: { width, height }, colorScheme }), shot = (name) => p.screenshot({ path: `${process.env.SHOTS}/address-${width}-${colorScheme}-${name}.png` });
  await shot("deep");
  if (width > 480) { await bar(p).getByRole("button").click(); await menu(p).waitFor(); await settled(p); await shot("menu"); await p.keyboard.press("Escape"); }
  await typed(p); await shot("tests"); await press(p, "Go to Trash by code"); await question(p).waitFor(); await settled(p); await shot("question");
}
await noShelf(await signedIn(), shelf);
