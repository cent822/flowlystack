// ⌘K, the Search button, the shortcuts, Esc and Back to main page. The numbers are the lines of the agreed list for this step.
// On the real build: the keys press real buttons (Studio's New prompt, the Linkshell panel's Done), the unsaved text is a real prompt's.
import { URL_, aProject, check, noProject, press, problems, same, signedIn, aPrompt, aShelf, aStudioPrompt, noShelf, edited, promptText as text } from "./setup.mjs";

const PAGES = ["Dashboard", "Prompt Library", "Prompt Studio", "Linkshell", "Trash", "Collections", "Gallery", "Lattice"];
const ACTIONS = ["Tags", "Tags", "Sign out", "Add sample content", "Switch to night mode", "Settings", "Studio Assistant settings", "Knowledge settings", "Keyboard shortcuts", "MCP settings", "Connection settings", "What's new", "About FlowlyStack", "Capture setup", "Ask the assistant", "New prompt", "Find a Studio prompt", "Notes & pictures", "Edit prompt properties", "New collection", "Set up the embedding model", "New Linkshell project", "Pin sidebar open", "Gallery: Pulse", "Gallery: Vocabulary", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Lifecycle", "Gallery: Documents", "Refresh Gallery"];
const cp = (p) => p.getByRole("dialog", { name: "Command palette" });
const input = (p) => p.getByRole("combobox", { name: "Go to a page or run an action" });
const rows = (p) => cp(p).getByRole("option");
const names = (p) => rows(p).locator("span:first-of-type").allInnerTexts();
const picked = (p) => cp(p).locator("[role=option][data-highlighted] span:first-of-type").allInnerTexts();
const isPicked = (p, name) => p.waitForFunction((n) => document.querySelector("[role=option][data-highlighted] span")?.textContent === n, name);
const focused = (p) => p.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
/** ⌘K lists what it knows when it opens, and the sample entry is known only after that answer: wait for it, or a quick check counts one less. */
const ready = async (p) => { await p.waitForFunction(() => performance.getEntriesByType("resource").some((e) => e.name.endsWith("/api/samples")), null, { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(50); };
const show = async (p, key = "Meta+k") => { await ready(p); await p.keyboard.press(key); await focused(p); await settled(p); };
const closed = (p) => cp(p).waitFor({ state: "detached" });
const type = async (p, text) => { await input(p).fill(text); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
const choose = async (p, text, how = "Enter") => { await show(p); await type(p, text); if (how === "Enter") await p.keyboard.press("Enter"); else await rows(p).first().click(); await closed(p); };
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const side = (p) => p.getByRole("complementary", { name: "Primary" });
const search = (p) => side(p).getByRole("button", { name: "Search", exact: true });
const state = (p) => p.locator("aside").getAttribute("data-state");
const stateIs = (p, want) => p.waitForFunction((s) => document.querySelector("aside").dataset.state === s, want, { timeout: 2000 });
const hash = (p) => new URL(p.url()).hash;
const until = (p, want) => p.waitForFunction((h) => location.hash === h, want);
const go = async (p, to) => { await p.goto(URL_ + to); };
const question = (p) => p.getByRole("alertdialog");
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await question(p).waitFor({ state: "detached" }); };
const newLink = (p) => p.locator("[data-hotkey=new]");   // Studio's New prompt: a real button that carries a key
const studioFind = (p) => p.getByRole("searchbox", { name: "Search Studio prompts" });
const find = (p) => p.getByRole("searchbox", { name: "Search prompts" });
const badge = (p) => p.getByRole("region", { name: "Filters" }).locator("kbd").first(), badges = (p) => newLink(p).locator("kbd").allInnerTexts();
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.getAttribute("aria-label") ?? e.textContent; });
const dark = (p) => p.evaluate(() => document.documentElement.classList.contains("dark"));
const FAR = [1200, 400];
const hover = async (p) => { await p.mouse.move(...FAR); await p.mouse.move(28, 300); await stateIs(p, "peek"); await settled(p); };
/** The app as a Windows or Linux browser reports itself. */
const elsewhere = async (platform, to = "") => { const p = await signedIn(); await p.addInitScript((name) => Object.defineProperty(navigator, "platform", { get: () => name }), platform); await p.goto(URL_ + "?again=1" + to); await search(p).waitFor(); return p; };
/** Sends a key to the page itself, with exactly these properties; true when the app took it. */
const send = (p, init) => p.evaluate((i) => { const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...i }); (document.activeElement ?? document.body).dispatchEvent(e); return e.defaultPrevented; }, init);

// ---- the window
await check("7.1 the Search button opens it by click, Enter, Space and tap, in the strip and in the open sidebar", async () => {
  const p = await signedIn(), shut = async () => { await focused(p); await p.keyboard.press("Escape"); await closed(p); };
  await search(p).click(); await shut();                                   // strip, before it opens
  await hover(p); await search(p).click(); await shut();
  await p.mouse.move(...FAR);
  for (const key of ["Enter", "Space"]) { await search(p).focus(); await p.keyboard.press(key); await shut(); }
  const t = await signedIn("", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  await search(t).tap(); await cp(t).waitFor();
  return same(await rows(t).count(), 39);
});
await check("7.2 its name and key are announced; the tooltip is there only in the strip", async () => {
  const p = await signedIn(), look = async () => [await search(p).getAttribute("title"), await search(p).getAttribute("aria-keyshortcuts")], out = [await look()];
  await hover(p); out.push(await look());
  return same(out, [["Go to a page or run an action (⌘K)", "Meta+K Control+K"], [null, "Meta+K Control+K"]]);
});
await check("7.3 T3 the button shows ⌘K on a Mac, Ctrl+K on Windows and Linux, and it fits", async () => {
  const out = [];
  for (const p of [await signedIn(), await elsewhere("Win32"), await elsewhere("Linux x86_64")]) {
    const tip = await search(p).getAttribute("title");
    await hover(p); out.push(tip.match(/\((.*)\)/)[1], await search(p).locator("kbd").innerText(), await search(p).evaluate((e) => e.scrollWidth <= e.clientWidth));
  }
  return same(out, ["⌘K", "⌘K", true, "Ctrl+K", "Ctrl+K", true, "Ctrl+K", "Ctrl+K", true]);
});
await check("7.4 7.5 ⌘K and Ctrl+K open and close it, from a page and from a field, on a Mac and elsewhere; ⌘⇧K and ⌘⌥K do not", async () => {
  const out = [], at = await aPrompt(await signedIn());
  for (const p of [await signedIn(at), await elsewhere("Win32", at)]) for (const field of [false, true]) {
    if (field) await text(p).click();
    for (const key of ["Meta+k", "Control+k"]) { await show(p, key); await p.keyboard.press(key); await closed(p); }
    for (const key of ["Meta+Shift+k", "Meta+Alt+k", "Control+Shift+k", "Control+Alt+k"]) await p.keyboard.press(key);
    await p.waitForTimeout(150); out.push(await cp(p).count());
  }
  return same(out, [0, 0, 0, 0]);
});
await check("7.6 Esc and a click outside close it, and the focus goes back to where it was", async () => {
  const p = await signedIn(), out = [], at = () => text(p).evaluate((e) => e === document.activeElement);
  await edited(p); await text(p).click();
  await show(p); await p.keyboard.press("Escape"); await closed(p); out.push(await at());
  await show(p); await p.mouse.click(1500, 850); await closed(p); out.push(await at());
  await show(p); await type(p, "words"); await p.keyboard.press("Escape"); await closed(p); out.push(await at());   // with text in it, one Esc is enough too
  return same(out, [true, true, true]);
});
await check("7.7 it always opens empty, with every entry and the first one chosen, also when it is opened again at once", async () => {
  const p = await signedIn(), out = [], look = async () => out.push([await input(p).inputValue(), await rows(p).count(), await picked(p)]);
  await show(p); await look(); await type(p, "gal"); await p.keyboard.press("Escape"); await closed(p);
  await show(p); await look(); await type(p, "gal"); await p.keyboard.press("Meta+k"); await p.keyboard.press("Meta+k"); await focused(p); await isPicked(p, "Dashboard"); await look();
  const first = ["", 39, ["Dashboard"]];
  return same(out, [first, first, first]);
});
await check("7.8 the arrows move and go round at both ends, Enter opens; Home and End move the text cursor, not the choice", async () => {
  const p = await signedIn(), out = []; await show(p);
  await p.keyboard.press("ArrowDown"); out.push(await picked(p));
  await p.keyboard.press("ArrowUp"); await p.keyboard.press("ArrowUp"); out.push(await picked(p));
  await p.keyboard.press("ArrowDown"); out.push(await picked(p));
  await type(p, "pro"); await p.keyboard.press("ArrowDown"); const cursor = () => input(p).evaluate((e) => e.selectionStart);
  await p.keyboard.press("Home"); out.push(await cursor(), await picked(p)); await p.keyboard.press("End"); out.push(await cursor(), await picked(p));
  await p.keyboard.press("Enter"); await until(p, "#/studio");
  return same(out, [["Prompt Library"], ["Refresh Gallery"], ["Dashboard"], 0, ["Prompt Studio"], 3, ["Prompt Studio"]]);
});
await check("7.9 the mouse over an entry chooses it, it stays chosen when the mouse leaves, a click opens it", async () => {
  const p = await signedIn(); await show(p);
  await rows(p).filter({ hasText: "Trash" }).hover(); await isPicked(p, "Trash"); await p.mouse.move(20, 850); await p.waitForTimeout(100);
  const out = [await picked(p)];
  await p.keyboard.press("ArrowDown"); out.push(await picked(p));
  await rows(p).filter({ hasText: "Lattice" }).click(); await until(p, "#/lattice"); await closed(p);
  return same(out, [["Trash"], ["Collections"]]);
});
await check("7.10 in a short window it fits, the list scrolls inside, and the chosen entry stays in view", async () => {
  const p = await signedIn("", { viewport: { width: 1180, height: 560 } }), out = []; await show(p);
  const seen = () => p.evaluate(() => { const r = document.querySelector("[role=option][data-highlighted]").getBoundingClientRect(), v = document.querySelector("[role=dialog] [data-slot=scroll-area-viewport]").getBoundingClientRect(); return r.top >= v.top - 1 && r.bottom <= v.bottom + 1; });
  const b = await cp(p).boundingBox(); out.push(b.y >= 0 && b.y + b.height <= 560, await p.locator("[role=dialog] [data-slot=scroll-area-viewport]").evaluate((e) => e.scrollHeight > e.clientHeight));
  await p.keyboard.press("ArrowUp"); await isPicked(p, "Refresh Gallery"); await p.waitForTimeout(200); out.push(await seen());
  for (let i = 0; i < 8; i++) { await p.keyboard.press("ArrowUp"); await p.waitForTimeout(40); out.push(await seen()); }
  return same([...new Set(out)], [true]);
});
await check("7.11 nothing found: it says so with the text as text, and Enter does nothing", async () => {
  const p = await signedIn(), out = []; await show(p);
  for (const t of ["zzz", "<b>x</b>"]) { await type(p, t); await p.keyboard.press("Enter"); await p.waitForTimeout(150); out.push(await cp(p).getByText("Nothing matches").innerText(), await rows(p).count(), await cp(p).locator("b").count()); }
  await type(p, "tra"); out.push(await picked(p), hash(p));
  return same(out, ["Nothing matches “zzz”.", 0, 0, "Nothing matches “<b>x</b>”.", 0, 0, ["Trash"], ""]);
});
await check("7.12 while an input method is at work, Enter, Esc and the arrows belong to it (faked)", async () => {
  const p = await signedIn(), out = []; await show(p);
  for (const [key, keyCode] of [["ArrowDown", 40], ["Enter", 13], ["Enter", 229]]) await send(p, { key, code: key, keyCode, which: keyCode, isComposing: true });
  await send(p, { key: "Enter", code: "Enter", keyCode: 229, which: 229 });   // Safari sends this one after the composition has ended
  await p.waitForTimeout(150); out.push(await cp(p).count(), await picked(p), hash(p));
  await send(p, { key: "ArrowDown", code: "ArrowDown", keyCode: 40, which: 40 }); await isPicked(p, "Prompt Library");   // the same event without it does work
  return same(out, [1, ["Dashboard"], ""]);
});
await check("7.13 T4 every entry has an icon, a name, its place and Page or Action; the keys are explained; sizes, colours, no blur, the normal dialog dimming", async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await signedIn("", { colorScheme }); await show(p);
    out.push(await rows(p).evaluateAll((l) => l.filter((e) => e.querySelector("svg") && /(Page|Action)$/.test(e.textContent)).length), await rows(p).nth(1).innerText().then((t) => t.split("\n").filter(Boolean)), await cp(p).locator("[data-slot=command-footer]").innerText().then((t) => t.replace(/\s+/g, " ")));
    out.push(await p.evaluate(() => {
      const css = (s) => getComputedStyle(document.querySelector(s)), tall = (s) => document.querySelector(s).getBoundingClientRect().height, back = css("[data-slot=command-dialog-backdrop]");
      const small = [...document.querySelectorAll("[role=dialog] *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return [document.querySelector("[role=dialog]").offsetWidth, tall("[role=dialog] [data-slot=input-control]"), tall("[role=option]"), css("[role=option][data-highlighted]").backgroundColor, back.backdropFilter, back.backgroundColor, css("[role=dialog]").backdropFilter, small, css("[data-slot=command-footer]").position];   // "relative" keeps the footer above CossUI's tint
    }));
  }
  const text = [39, ["Prompt Library", "Workspace", "Page"], "↑ ↓ move ↵ open esc close"];
  return same(out, [...text, [576, 38, 32, "rgb(228, 233, 234)", "none", "rgba(28, 43, 49, 0.36)", "none", 0, "relative"], ...text, [576, 38, 32, "rgb(49, 54, 56)", "none", "rgba(0, 0, 0, 0.55)", "none", 0, "relative"]]);
});
await check("7.14 at 400 wide there is 16px free at both sides and nothing scrolls sideways; on touch each entry is 44px", async () => {
  const p = await signedIn("", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } }); await search(p).tap(); await cp(p).waitFor(); await settled(p);
  const b = await cp(p).boundingBox();
  return same([b.x, 400 - b.x - b.width, await p.evaluate(() => [document.documentElement, document.querySelector("[role=dialog] [data-slot=scroll-area-viewport]")].map((e) => e.scrollWidth - e.clientWidth)), (await rows(p).first().boundingBox()).height >= 44], [16, 16, [0, 0], true]);
});
await check("7.15 for screen readers: a named search field that controls a list, and the chosen entry is announced", async () => {
  const p = await signedIn(); await show(p); await p.keyboard.press("ArrowDown"); await isPicked(p, "Prompt Library");
  return same(await input(p).evaluate((e) => { const list = document.getElementById(e.getAttribute("aria-controls")), at = document.getElementById(e.getAttribute("aria-activedescendant")); return [e.getAttribute("aria-expanded"), list?.getAttribute("role"), list?.contains(at), at?.querySelector("span").textContent]; }), ["true", "listbox", true, "Prompt Library"]);
});
await check("T6 Tab and Shift+Tab stay in the search field; typing and the arrows go on working", async () => {
  const p = await signedIn(); await show(p);
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Shift+Tab"); await p.keyboard.type("gal"); await p.keyboard.press("Enter"); await until(p, "#/gallery");
});

// ---- finding
await check("7.16 7.18 T1 the 39 entries in today's order, pages first, the sidebar next to last, the Gallery's last", async () => {
  const p = await signedIn(); await show(p);
  return same([await names(p), await rows(p).evaluateAll((l) => l.map((e) => e.lastElementChild.textContent).join(" "))], [[...PAGES, ...ACTIONS], [...PAGES.map(() => "Page"), ...ACTIONS.map(() => "Action")].join(" ")]);
});
await check("7.17 the order of what is found is today's (read from the released app, the Gallery's entries added where they are found)", async () => {
  const p = await signedIn(), out = {}, want = {
    st: ["Studio Assistant settings", "Prompt Studio", "Find a Studio prompt", "Gallery: Structure", "About FlowlyStack", "Ask the assistant", "Dashboard", "Prompt Library", "Linkshell", "Trash", "Gallery", "Tags", "Connection settings", "New prompt", "Notes & pictures", "Edit prompt properties"],
    set: ["Settings", "Set up the embedding model", "Studio Assistant settings", "Knowledge settings", "MCP settings", "Connection settings", "Capture setup", "Add sample content", "Switch to night mode", "Keyboard shortcuts", "About FlowlyStack"],
    bin: ["Trash", "Keyboard shortcuts"], "prompt new": ["New prompt"], gallery: ["Gallery", "Gallery: Pulse", "Gallery: Vocabulary", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Lifecycle", "Gallery: Documents", "Refresh Gallery"], "  SETTINGS  mcp ": ["MCP settings"],
    mode: ["Switch to night mode", "Set up the embedding model", "Studio Assistant settings", "Knowledge settings", "MCP settings", "Ask the assistant"],
    o: ["Sign out", "Pin sidebar open", "Dashboard", "Prompt Library", "Prompt Studio", "Collections", "Add sample content", "Switch to night mode", "Studio Assistant settings", "Knowledge settings", "Keyboard shortcuts", "Connection settings", "About FlowlyStack", "New prompt", "Find a Studio prompt", "Notes & pictures", "Edit prompt properties", "New collection", "Set up the embedding model", "New Linkshell project", "Gallery: Vocabulary", "Gallery: Documents", "Linkshell", "Trash", "Gallery", "Lattice", "Tags", "Tags", "Settings", "MCP settings", "What's new", "Capture setup", "Ask the assistant", "Gallery: Pulse", "Gallery: Structure", "Gallery: Repeats", "Gallery: Craft", "Gallery: Lifecycle", "Refresh Gallery"],
  };
  await show(p); await type(p, "sample content"); await p.getByRole("option", { name: /sample content/ }).first().waitFor();   // its entry comes with the samples' own answer
  for (const q of Object.keys(want)) { await type(p, q); out[q] = await names(p); }
  return same(out, want);
});
await check("7.19 hidden search words find each of the 8 pages", async () => {
  const p = await signedIn(), out = []; await show(p);
  for (const [word, page] of [["cost", "Dashboard"], ["history", "Prompt Library"], ["templates", "Prompt Studio"], ["canvas", "Linkshell"], ["bin", "Trash"], ["pdf", "Collections"], ["vocabulary", "Gallery"], ["entities", "Lattice"]]) { await type(p, word); if (!(await names(p)).includes(page)) out.push([word, await names(p)]); }
  return same(out, []);
});
await check("7.20 the names follow the state: pin or unpin, day or night", async () => {
  const p = await signedIn(), out = [];
  for (let i = 0; i < 2; i++) { await choose(p, "night mode".replace("night", i ? "day" : "night")); await choose(p, "sidebar"); await show(p); out.push((await names(p)).filter((n) => /mode\b|sidebar/.test(n)), await dark(p), await state(p)); await p.keyboard.press("Escape"); await closed(p); }
  return same(out, [["Switch to day mode", "Unpin sidebar (auto-hide)"], true, "pinned", ["Switch to night mode", "Pin sidebar open"], false, "strip"]);
});

// ---- choosing
await check("7.21 every entry does what it says, by Enter and by click", async () => {
  const p = await signedIn(), out = [], to = { Settings: "#/settings", "Studio Assistant settings": "#/settings/assistant", "Knowledge settings": "#/settings/knowledge", "Keyboard shortcuts": "#/settings/keyboard", "MCP settings": "#/settings/mcp", "Connection settings": "#/settings/connections", "What's new": "#/whatsnew", "About FlowlyStack": "#/settings/about" };
  PAGES.forEach((n, i) => { to[n] = "#/" + ["dashboard", "prompts", "studio", "linkshell", "trash", "collections", "gallery", "lattice"][i]; });
  for (const how of ["Enter", "click"]) for (const [name, want] of Object.entries(to)) { await go(p, "#/nothing"); await choose(p, name, how); if (hash(p) !== want) out.push([how, name, hash(p)]); }
  await choose(p, "night mode", "click"); out.push(await dark(p)); await choose(p, "pin sidebar", "click"); out.push(await state(p));
  return same(out, [true, "pinned"]);
});
await check("7.22 unsaved text: a page asks first; day or night, pin and sign out do not ask that question", async () => {
  const p = await signedIn(), out = []; const { at } = await edited(p);
  for (const how of ["Enter", "click"]) { await choose(p, "trash", how); await question(p).waitFor(); out.push(await question(p).getByRole("heading").innerText()); await answer(p, "Cancel"); out.push(hash(p) === at, await text(p).inputValue(), await text(p).evaluate((e) => e === document.activeElement)); }
  await choose(p, "night mode"); out.push(await question(p).count(), await dark(p)); await choose(p, "pin sidebar"); out.push(await question(p).count(), await state(p));
  await choose(p, "sign out"); out.push(await question(p).getByRole("heading").innerText()); await answer(p, "Cancel"); out.push(await text(p).inputValue());
  await choose(p, "trash"); await answer(p, "Discard"); await until(p, "#/trash");
  return same(out, ["Unsaved changes", true, "words to keep", true, "Unsaved changes", true, "words to keep", true, 0, true, 0, "pinned", "Sign out?", "words to keep"]);
});
await check("7.23 Sign out asks first, and Enter there signs out; the entry is missing when login is off (faked answer)", async () => {
  const p = await signedIn(), out = [];
  await choose(p, "log out"); await question(p).waitFor(); await p.waitForFunction(() => document.activeElement.textContent === "Sign out"); await p.keyboard.press("Enter"); await p.waitForURL((u) => u.pathname === "/login");
  const q = await signedIn(); await q.route("**/api/auth/state", (r) => r.fulfill({ json: { enabled: false, signed_in: false, username: "" } })); await Promise.all([q.waitForResponse("**/api/samples"), q.reload()]); await search(q).waitFor(); await q.waitForTimeout(200);   // ⌘K knows the sample entry once this answer is there
  await show(q); out.push(await rows(q).count(), (await names(q)).includes("Sign out"));
  return same(out, [38, false]);
});
await check("7.24 after a choice the hover sidebar closes and stays closed until the pointer has left and returned", async () => {
  const out = [];
  for (const [text, how] of [["gallery", "Enter"], ["night mode", "Enter"]]) {
    const p = await signedIn(); await hover(p); await search(p).click(); await focused(p); await settled(p); await type(p, text); await p.keyboard.press(how); await closed(p); await stateIs(p, "strip");
    const y = (await search(p).boundingBox()).y + 10;
    await p.mouse.move(30, y + 5); await p.mouse.move(32, y + 60, { steps: 5 }); await p.waitForTimeout(400); out.push(await state(p));
    await p.mouse.move(...FAR); await p.waitForTimeout(50); await p.mouse.move(28, 300); await stateIs(p, "peek"); out.push(await state(p));
  }
  return same(out, ["strip", "peek", "strip", "peek"]);
});
await check("7.25 closing it with Esc leaves the hover sidebar open", async () => {
  const p = await signedIn(); await hover(p); await show(p); await p.waitForTimeout(400); const during = await state(p);
  await p.keyboard.press("Escape"); await closed(p); await p.waitForTimeout(500);
  return same([during, await state(p)], ["peek", "peek"]);
});
await check("7.26 a pinned sidebar stays pinned; in a narrow window Enter leaves it open and a mouse click closes it, but not when the question is cancelled", async () => {
  const out = [];
  for (const width of [1400, 800]) for (const how of ["Enter", "click"]) { const p = await signedIn("", { viewport: { width, height: 800 } }); await press(p, "Pin sidebar open"); await settled(p); await choose(p, "gallery", how); await p.waitForTimeout(300); out.push(await state(p)); }
  const p = await signedIn("", { viewport: { width: 800, height: 800 } }); await edited(p, "x");
  await choose(p, "pin sidebar", "click"); out.push(await state(p));
  await choose(p, "trash", "click"); await answer(p, "Cancel"); out.push(await state(p)); await choose(p, "trash", "click"); await answer(p, "Discard"); await stateIs(p, "strip");
  return same(out, ["pinned", "pinned", "pinned", "strip", "pinned", "pinned"]);
});
await check("T2 it does not open over a question: unsaved changes, sign out", async () => {
  const p = await signedIn(), out = []; await edited(p);
  await side(p).getByRole("link", { name: "Trash" }).click(); await question(p).waitFor(); for (const key of ["Meta+k", "Control+k"]) await p.keyboard.press(key); await p.waitForTimeout(200); out.push(await cp(p).count(), await question(p).count()); await answer(p, "Cancel");
  await press(p, "Sign out"); await question(p).waitFor(); await p.keyboard.press("Meta+k"); await p.waitForTimeout(200); out.push(await cp(p).count()); await answer(p, "Cancel");
  await show(p);
  return same(out, [0, 1, 0]);
});
// ---- shortcuts
await check("7.28 the defaults count when Settings cannot be read", async () => {
  const p = await signedIn("#/studio"); await p.route("**/api/settings", (r) => r.fulfill({ status: 500, json: {} })); await p.reload(); await newLink(p).waitFor();
  const keys = await badges(p); await go(p, "#/prompts"); await find(p).waitFor(); await p.keyboard.press("Meta+Shift+s"); const out = [await active(p), await badge(p).innerText(), keys];
  const i = problems.findIndex((m) => m.includes("status of 500")); if (i < 0) return "the failure was not seen"; problems.splice(i, 1);
  return same(out, ["Search prompts", "⌘⇧S", ["⌘⌥N"]]);
});
await check("7.28 a key changed in the released app counts here after a reload, also on the badges, not before", async () => {
  const p = await signedIn("#/prompts"), out = []; await find(p).waitFor();
  const set = async (search) => { const r = await p.context().request.put(URL_ + "api/settings/hotkeys", { data: { search }, headers: { Origin: URL_.slice(0, -1) } }); if (!r.ok()) throw new Error("not saved: " + r.status() + " " + await r.text()); };
  try {
    await set("mod+shift+y"); await p.keyboard.press("Meta+Shift+y"); out.push(await active(p), await badge(p).innerText());
    await p.reload(); await badge(p).filter({ hasText: "⌘⇧Y" }).waitFor(); await p.keyboard.press("Meta+Shift+s"); out.push(await active(p)); await p.keyboard.press("Meta+Shift+y"); out.push(await active(p));
  } finally { await set("mod+shift+s"); }
  return same(out, ["nothing", "⌘⇧S", "nothing", "Search prompts"]);
});
await check("7.29 it looks at the place of the key: Option's characters and another keyboard layout change nothing", async () => {
  const p = await signedIn("#/studio"), key = (key, code, more) => send(p, { key, code, metaKey: true, ...more }); await newLink(p).waitFor();
  const out = [await key("s", "KeyD", { shiftKey: true }), await key("ø", "NumpadEnter"), hash(p)];
  out.push(await key("˜", "KeyN", { altKey: true })); await until(p, "#/studio/new"); out.push(hash(p));
  await go(p, "#/prompts"); await find(p).waitFor(); out.push(await key("ы", "KeyS", { shiftKey: true }), await active(p));
  return same(out, [false, false, "#/studio", true, "#/studio/new", true, "Search prompts"]);
});
await check("7.30 7.31 on a Mac only ⌘ counts, elsewhere only Ctrl; shown as ⌘⇧S or Ctrl+Shift+S, on buttons and in fields", async () => {
  const out = [];
  for (const p of [await signedIn("#/studio"), await elsewhere("Win32", "#/studio")]) {
    await newLink(p).waitFor(); const keys = await badges(p); await go(p, "#/prompts"); await find(p).waitFor();
    for (const key of ["Control+Shift+s", "Meta+Shift+s", "Control+Meta+Shift+s"]) { await p.keyboard.press(key); out.push(await active(p) === "Search prompts"); await p.evaluate(() => document.activeElement.blur()); }
    out.push(await find(p).getAttribute("title"), await badge(p).innerText(), keys);
  }
  return same(out, [false, true, false, "Search (⌘⇧S)", "⌘⇧S", ["⌘⌥N"], true, false, false, "Search (Ctrl+Shift+S)", "Ctrl+Shift+S", ["Ctrl+Alt+N"]]);
});
await check("7.32 they do nothing while a question or ⌘K is open, and do work while typing in a field", async () => {
  const p = await signedIn("#/studio"), out = [], all = async () => { for (const key of ["Meta+Alt+n", "Meta+Shift+b"]) await p.keyboard.press(key); await p.waitForTimeout(100); out.push(hash(p)); };
  await newLink(p).waitFor(); await show(p); await all(); await p.keyboard.press("Escape"); await closed(p);
  await press(p, "Sign out"); await question(p).waitFor(); await all(); await answer(p, "Cancel");
  await studioFind(p).click(); await p.keyboard.press("Meta+Alt+n"); await until(p, "#/studio/new"); out.push(hash(p));
  return same(out, ["#/studio", "#/studio", "#/studio/new"]);
});
await check("7.33 the Search key puts the cursor in the page's search field and selects its text; nothing on a page without one", async () => {
  const p = await signedIn("#/prompts?q=koi%20pond"), out = []; await find(p).waitFor();
  await p.keyboard.press("Meta+Shift+s"); out.push(await find(p).evaluate((e) => [e === document.activeElement, e.value.slice(e.selectionStart, e.selectionEnd)]));
  await go(p, "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.keyboard.press("Meta+Shift+s"); out.push(await active(p), hash(p));
  return same(out, [[true, "koi pond"], "nothing", "#/trash"]);
});
await check("7.34 the button keys press the visible button; nothing when it is turned off, hidden or not there", async () => {
  const p = await signedIn("#/studio"), out = [], fresh = async () => { await go(p, "#/studio"); await p.reload(); await newLink(p).waitFor(); }, set = (f) => newLink(p).evaluate((b, code) => new Function("b", code)(b), f);
  const tryKey = async (key) => { await p.keyboard.press(key); await p.waitForTimeout(200); out.push(hash(p)); };
  await fresh(); await tryKey("Meta+Alt+n");
  await fresh(); await set("b.setAttribute('aria-disabled', 'true')"); await tryKey("Meta+Alt+n");
  await fresh(); await set("b.style.display = 'none'"); await tryKey("Meta+Alt+n");
  await fresh(); await set("b.dataset.hotkey = 'note'"); await tryKey("Meta+Alt+n"); await tryKey("Meta+Shift+e");   // renamed: its old key finds nothing, the new one finds it
  await go(p, "#/trash"); await p.keyboard.press("Meta+Alt+n"); out.push(hash(p));
  return same(out, ["#/studio/new", "#/studio", "#/studio", "#/studio", "#/studio/new", "#/trash"]);
});
// ---- Esc
await check("7.35 Esc lets go of a focused field or button; in a search field Chrome also clears the text", async () => {
  const p = await signedIn(), out = []; await edited(p, "stays");
  await p.keyboard.press("Escape"); out.push(await active(p), await text(p).inputValue());
  await p.getByRole("button", { name: "Save", exact: false }).first().focus(); await p.keyboard.press("Escape"); out.push(await active(p));
  const q = await signedIn("#/prompts"); await find(q).fill("koi"); await q.keyboard.press("Escape"); out.push(await active(q), await find(q).inputValue());
  return same(out, ["nothing", "stays", "nothing", "nothing", ""]);
});
await check("7.36 C15 in the sidebar: after Tab, Esc lets go of the link and the sidebar closes", async () => {
  const p = await signedIn(); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await stateIs(p, "peek"); await p.keyboard.press("Escape"); await stateIs(p, "strip");
  return same(await active(p), "nothing");
});
await check("7.37 with a menu, a question or ⌘K open, Esc closes only that; a menu gives the focus back, and a second Esc lets go of it", async () => {
  const p = await signedIn("#/studio"), out = [], menu = p.getByRole("menu");
  for (const b of [p.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Workspace" }), p.getByRole("button", { name: /account and settings/i })]) {
    await b.focus(); await p.keyboard.press("Enter"); await menu.waitFor(); await p.waitForFunction(() => document.activeElement.getAttribute("role") === "menuitem");
    await p.keyboard.press("Escape"); await menu.waitFor({ state: "detached" }); out.push(await b.evaluate((e) => e === document.activeElement)); await p.keyboard.press("Escape"); out.push(await active(p));
  }
  const o = p.locator("header").getByRole("button", { name: "Sign out" }); await o.focus(); await p.keyboard.press("Enter"); await question(p).waitFor(); await p.keyboard.press("Escape"); await question(p).waitFor({ state: "detached" }); out.push(await active(p)); await p.keyboard.press("Escape"); out.push(await active(p));
  await o.focus(); await show(p); await p.keyboard.press("Escape"); await closed(p); out.push(await active(p)); await p.keyboard.press("Escape"); out.push(await active(p));
  return same(out, [true, "nothing", true, "nothing", "Sign out", "nothing", "Sign out", "nothing"]);
});
await check("⌘K over an open menu, as in the released app: the account menu closes; the breadcrumb menu waits behind it, and Esc closes one at a time", async () => {
  const p = await signedIn("#/studio"), out = [], open = () => p.evaluate(() => [!!document.querySelector("[role=menu][data-open]"), !!document.querySelector("[role=dialog][data-open]")]);
  const inMenu = () => p.waitForFunction(() => document.activeElement.closest("[role=menu]"));
  await p.getByRole("button", { name: /account and settings/i }).click(); await inMenu(); await show(p);
  await p.waitForFunction(() => !document.querySelector("[role=menu][data-open]"));   // ⌘K covers the pointer, which counts as leaving the sidebar
  out.push(await open()); await p.keyboard.press("Escape"); await closed(p); out.push(await open());
  await p.keyboard.press("Escape"); await p.mouse.move(...FAR); await stateIs(p, "strip"); await p.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Workspace" }).click(); await inMenu(); await show(p); out.push(await open());
  await p.keyboard.press("Escape"); await closed(p); out.push(await open()); await inMenu(); await p.keyboard.press("Escape"); await p.getByRole("menu").waitFor({ state: "detached" }); out.push(await open());
  await choose(p, "trash"); await until(p, "#/trash");
  return same(out, [[false, true], [false, false], [true, true], [true, false], [false, false]]);
});

// ---- Back to main page
const back = (p) => p.keyboard.press("Meta+Shift+b");
await check("7.38 7.39 from any depth to the main page, never one level up; on a main page, also with filters, nothing, and the browser does not get the key", async () => {
  const p = await signedIn(), out = [], shelf = await aShelf(p), project = await aProject(p), at = "#/collections/" + shelf.id;   // the cases of scripts/check_backhome.mjs
  const deep = { "#/studio/new": "#/studio", [at + "/chat"]: "#/collections", [at + "/documents"]: "#/collections", [`${at}/documents/${shelf.doc}`]: "#/collections", [`#/linkshell/${project}`]: "#/linkshell", [`#/linkshell/${project}/follow`]: "#/linkshell", [`#/linkshell/${project}/outline`]: "#/linkshell", "#/gallery/pulse?source=documents": "#/gallery" };
  deep[await aPrompt(p)] = "#/prompts"; deep[await aStudioPrompt(p)] = "#/studio";
  for (const [from, to] of Object.entries(deep)) { await go(p, from); await back(p); await p.waitForTimeout(40); if (hash(p) !== to) out.push([from, hash(p)]); }
  for (const h of [...PAGES.keys()].map((i) => "#/" + ["dashboard", "prompts", "studio", "linkshell", "trash", "collections", "gallery", "lattice"][i]).concat("#/studio?q=video&status=draft&page=2", "#/prompts?tag=deploy", "#/linkshell?q=plan", "#/dashboard?source=codex", "#/gallery?source=documents", "#/studio/")) {
    await go(p, h); const n = await p.evaluate(() => history.length), taken = await send(p, { key: "b", code: "KeyB", metaKey: true, shiftKey: true }); await p.waitForTimeout(20); if (hash(p) !== h || !taken || await p.evaluate(() => history.length) !== n) out.push([h, hash(p), taken]);
  }
  await noShelf(p, shelf); await noProject(p, project);
  return same(out, []);
});
await check("L9-R17 a Linkshell canvas also offers Add prompt block, Tidy up canvas and Project settings, in today's order and with today's words; Follow, Outline and other pages do not", async () => {
  const p = await signedIn(), project = await aProject(p), out = [], FOUR = ["Add prompt block", "Fit canvas to screen", "Tidy up canvas", "Project settings"];
  const four = async () => { await show(p); const n = await names(p); await p.keyboard.press("Escape"); await closed(p); return n.filter((x) => FOUR.includes(x)); };
  const finds = async (words) => { await show(p); await type(p, words); const n = await names(p); await p.keyboard.press("Escape"); await closed(p); return n; };
  try {
    await go(p, "#/linkshell/" + project); await p.locator("[data-block]").first().waitFor();
    out.push(await four(), await finds("tidy"), await finds("arrange"), await finds("rename"), (await finds("step")).includes("Add prompt block"));
    await go(p, `#/linkshell/${project}/follow`); await p.locator("[data-follow]").waitFor(); out.push(await four());
    await go(p, `#/linkshell/${project}/outline`); await p.waitForTimeout(300); out.push(await four());
    await go(p, "#/dashboard"); await p.waitForTimeout(300); out.push(await four());
    return same(out, [FOUR, ["Tidy up canvas"], ["Tidy up canvas"], ["Project settings"], true, [], [], []]);
  } finally { await noProject(p, project); }
});
await check("7.40 from Settings to the main page of the feature you came from, also from a deeper page; after a fresh start the Dashboard", async () => {
  const out = [];
  for (const [from, to] of [["#/gallery", "#/settings"], ["a Studio prompt", "#/settings/keyboard"], ["#/whatsnew", "#/settings"], [null, "#/settings/keyboard"], [null, "#/settings"]]) {
    const p = await signedIn(from?.startsWith("#") ? "" : from ?? to); if (from) { await go(p, from.startsWith("#") ? from : await aStudioPrompt(p)); await go(p, to); await go(p, "#/settings/about"); await go(p, to); } await back(p); await p.waitForFunction(() => !location.hash.startsWith("#/settings")); out.push(hash(p));
  }
  return same(out, ["#/gallery", "#/studio", "#/dashboard", "#/dashboard", "#/dashboard"]);
});
await check("7.41 on What's new and unknown addresses it does nothing", async () => {
  const p = await signedIn(), out = []; for (const h of ["#/whatsnew", "#/nothing/here", "#/studiox/ps-1", "#/promptsfoo"]) { await go(p, h); await back(p); await p.waitForTimeout(60); out.push(hash(p) === h); }
  return same(out, [true, true, true, true]);
});
await check("7.42 unsaved text: it asks first, also while the cursor is in the text", async () => {
  const p = await signedIn(), out = []; const { at } = await edited(p);
  await back(p); await question(p).waitFor(); await answer(p, "Cancel"); out.push(hash(p) === at, await text(p).inputValue());
  await back(p); await answer(p, "Discard"); await until(p, "#/prompts");
  return same(out, [true, "words to keep"]);
});
await check("7.43 the page name in the breadcrumb and the key give the same result on every page with something to open in it; on Settings each does its own", async () => {
  const p = await signedIn(), out = [], name = () => p.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link").first(), shelf = await aShelf(p), project = await aProject(p);
  for (const id of ["prompts", "studio", "linkshell", "collections"]) {   // the Dashboard has nothing to open in it
  const got = []; for (const act of [() => name().click(), () => back(p)]) { await go(p, id === "prompts" ? await aPrompt(p) : id === "studio" ? await aStudioPrompt(p) : `#/${id}/${id === "collections" ? shelf.id : project}`); await name().waitFor(); await act(); await until(p, "#/" + id); got.push(hash(p)); } if (got[0] !== got[1]) out.push(got); }
  await go(p, "#/gallery"); await go(p, "#/settings/keyboard"); await name().click(); await until(p, "#/settings"); await go(p, "#/settings/keyboard"); await back(p); await until(p, "#/gallery");
  await noShelf(p, shelf); await noProject(p, project);
  return same(out, []);
});

if (process.env.SHOTS) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) {
  const p = await signedIn("#/linkshell/ls-1", { viewport: { width, height }, colorScheme }), shot = (name) => p.screenshot({ path: `${process.env.SHOTS}/palette-${width}-${colorScheme}-${name}.png` });
  await hover(p); await shot("side"); await p.mouse.move(width - 10, 300); await stateIs(p, "strip");
  await show(p); await shot("all"); await type(p, "set"); await p.keyboard.press("ArrowDown"); await shot("found"); await type(p, "zzz"); await shot("none"); await p.keyboard.press("Escape"); await closed(p);
  await find(p).scrollIntoViewIfNeeded(); await p.keyboard.press("Meta+Shift+s"); await shot("field");
}
