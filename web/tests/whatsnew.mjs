// The What's new page, and the keys that scroll every page (W5). The numbers are the lines of the agreed list for stage 1.
import { PASSWORD, URL_, USER, browser, check, noisy, press, release as freePort, same, serveBackend, signedIn } from "./setup.mjs";

const ADDRESS = "**/api/about/changelog", wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cards = (p) => p.locator("main article"), title = (p) => p.getByRole("heading", { level: 1, name: "What's new", exact: true });
const open = async (p, base = URL_) => { await p.goto(base + "#/whatsnew"); await cards(p).first().waitFor(); };
const release = (version, more = {}) => ({ version, date: "2026-01-02", intro: "", sections: [], ...more });
const faked = async (p, version, releases) => { await p.unroute(ADDRESS); await p.route(ADDRESS, (r) => r.fulfill({ json: { version, releases } })); await p.goto(URL_ + "#/gallery"); await p.goto(URL_ + "#/whatsnew"); await p.reload(); await title(p).waitFor(); };
const server = async (p) => (await p.context().request.get(URL_ + "api/about/changelog")).json();
const sentence = (p) => p.locator("main h1 + p").innerText();

// ---- the page
await check("2.1 W6 the sentence names the version; without a known one it leaves that part out", async () => {
  const p = await signedIn(); await open(p); const { version } = await server(p), out = [await sentence(p)];
  await faked(p, "unknown", [release("1.0.0")]); await cards(p).first().waitFor(); out.push(await sentence(p), await p.getByText("You are here").count());
  const rest = "Each release lists what is new, what got better and what was fixed.";
  return same([/^\d+\.\d+\.\d+/.test(version), out], [true, [`You are on version ${version}. ${rest}`, rest, 0]]);
});
await check("2.2 2.3 2.4 2.5 every release is the same as on today's page: number, order, version, date, mark, texts, headings, bold and code", async () => {
  const OLD = "http://127.0.0.1:8399";   // the backend now serves the React app: today's page comes from a second throwaway server that serves the old one (the notes come from the same CHANGELOG). Port 8399 is borrowed until the check ends; collections.mjs takes it afterwards
  await freePort(8399); await serveBackend(8399, false, false, false, false, false, true);
  const old = await (await browser.newContext()).newPage();
  if (!(await old.context().request.post(OLD + "/api/auth/login", { data: { username: USER, password: PASSWORD } })).ok()) return "sign in failed";
  await old.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); }); await old.goto(OLD + "/?static#/whatsnew"); await old.locator(".wn-rel").first().waitFor();
  const read = (cards) => cards.map((c) => {
    const t = (l) => [...l].map((e) => e.textContent);
    return { version: c.querySelector("h2").textContent, meta: t(c.querySelectorAll(".wn-meta > *, h2 + div > *")), parts: t(c.querySelectorAll("h3, li")), intro: t([...c.querySelectorAll("p")]), bold: t(c.querySelectorAll("strong")), code: t(c.querySelectorAll("code")), links: t(c.querySelectorAll("a")) };
  });
  const was = await old.locator(".wn-rel").evaluateAll(read); await old.context().close(); await freePort(8399);
  const p = await signedIn(); await open(p); const is = await cards(p).evaluateAll(read);
  const { version, releases } = await server(p), marked = is.filter((r) => r.meta.includes("You are here")).map((r) => r.version);
  for (let i = 0; i < Math.max(was.length, is.length); i++) if (same(is[i], was[i]) !== true) return { new: is[i], old: was[i] };
  return same([is.map((r) => r.version), marked, is.some((r) => r.bold.length), is.some((r) => r.code.length)], [releases.map((r) => "v" + r.version), ["v" + version], true, true]);
});
await check("2.3 no date, no opening sentence, no sections; a heading is shown as it is written", async () => {
  const p = await signedIn(); await faked(p, "2.0.0", [release("2.0.0", { date: "", sections: [{ title: "Changed <b>", items: ["One"] }] }), release("1.0.0")]); await cards(p).first().waitFor();
  return same([await cards(p).evaluateAll((l) => l.map((e) => e.innerText.split("\n").filter(Boolean))), await cards(p).locator("h3").evaluate((e) => getComputedStyle(e).textTransform)], [[["v2.0.0", "You are here", "Changed <b>", "One"], ["v1.0.0", "2026-01-02"]], "none"]);
});
await check("2.4 no mark when the running version is not in the list", async () => {
  const p = await signedIn(); await faked(p, "9.9.9", [release("2.0.0"), release("1.0.0")]); await cards(p).first().waitFor();
  return same([await sentence(p).then((t) => t.startsWith("You are on version 9.9.9. ")), await p.getByText("You are here").count()], [true, 0]);
});
await check("2.5 bold, code and links, also inside each other; only https opens, in a new tab; HTML is shown as text", async () => {
  const p = await signedIn(), items = ["**Bold with `code` in it.** Then <b>text</b>", "[Site `x`](https://example.com/a_(b)?c=1&d=2) and [a file](docs/settings.md)", "[one](http://example.com) [two](javascript:alert(1)) [three](//example.com) [four](HTTPS:example.com)", "**not closed, `nor this, [nor](this", "<img src=x onerror=alert(1)>"];
  await faked(p, "1.0.0", [release("1.0.0", { intro: "See **[the site](https://example.com/)**.", sections: [{ title: "New", items }] })]); await cards(p).first().waitFor();
  const got = await cards(p).first().evaluate((c) => [[...c.querySelectorAll("p, li")].map((e) => e.textContent), [...c.querySelectorAll("strong")].map((e) => e.textContent), [...c.querySelectorAll("strong code, a code")].map((e) => e.textContent), [...c.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.target, a.rel]), c.querySelectorAll("b, img").length]);
  return same(got, [["See the site.", "Bold with code in it. Then <b>text</b>", "Site x and a file", "one two three four", items[3], items[4]], ["the site", "Bold with code in it."], ["code", "x"], [["the site", "https://example.com/", "_blank", "noopener noreferrer"], ["Site x", "https://example.com/a_(b)?c=1&d=2", "_blank", "noopener noreferrer"]], 0]);
});
await check("2.6 no notes in this copy: says so", async () => {
  const p = await signedIn(); await faked(p, "1.0.0", []); await p.getByText("No release notes are bundled with this copy.", { exact: true }).waitFor();
  return same([await cards(p).count(), await p.locator("main button").count()], [0, 0]);
});
await check("2.6 W4 can't be loaded: the sentence and Try again, which keeps the focus while it does not help, then shows the notes", () => noisy(async () => {
  const p = await signedIn(); await p.route(ADDRESS, (r) => r.fulfill({ status: 500, body: "" })); await p.goto(URL_ + "#/whatsnew");
  const words = p.getByText("Could not load the release notes.", { exact: true }), again = p.getByRole("button", { name: "Try again" }), at = () => p.evaluate(() => document.activeElement.textContent);
  await words.waitFor(); await again.focus(); await p.keyboard.press("Enter"); await wait(400); const out = [await at(), await words.count()];
  await p.unroute(ADDRESS); await p.keyboard.press("Enter"); await cards(p).first().waitFor(); await p.waitForFunction(() => document.activeElement.tagName === "H1");
  return same([out, await again.count(), await at()], [["Try again", 1], 0, "What's new"]);
}));

// ---- the look
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: widths, gaps, sizes, nothing under 12px, long words stay inside`, async () => {
  const p = await signedIn("", { viewport: { width, height }, colorScheme }), long = "Averylongwordwithoutanyspaceinit".repeat(8);
  await faked(p, "1.0.0", [release("1.0.0", { intro: long, sections: [{ title: long, items: ["`" + long + "`", "**" + long + "**", `[${long}](https://example.com/)`] }] }), release("0.9." + "9".repeat(60))]); await cards(p).first().waitFor();
  const r = await p.evaluate(() => {
    const main = document.querySelector("main"), q = (s) => main.querySelector(s), box = (e) => e.getBoundingClientRect(), font = (s) => { const c = getComputedStyle(q(s)); return [c.fontSize, c.fontWeight]; }, [a, b] = [...main.querySelectorAll("article")].map(box);
    return [Math.round(a.width), Math.round(b.top - a.bottom), font("article h2"), font("article p"), font("article h3"), font("article li"), font("code")[0], getComputedStyle(q("code")).fontFamily.includes("JetBrains Mono"), box(q("[data-slot=badge]")).height,
      [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length,
      [document.documentElement, main].every((e) => e.scrollWidth <= e.clientWidth), [...main.querySelectorAll("article *")].every((e) => box(e).right <= a.right)];
  });
  return same(r, [width === 400 ? 312 : 860, 16, ["17px", "600"], ["15px", "400"], ["14px", "600"], ["15px", "400"], "14px", true, 22, 0, true, true]);
});
await check("the real notes fit at 400 wide", async () => {
  const p = await signedIn("", { viewport: { width: 400, height: 850 } }); await open(p);
  return same(await p.evaluate(() => { const m = document.querySelector("main"); return [m.scrollWidth <= m.clientWidth, [...m.querySelectorAll("article *")].every((e) => e.getBoundingClientRect().right <= m.querySelector("article").getBoundingClientRect().right)]; }), [true, true]);
});

// ---- W5, the keys that scroll
const y = (p) => p.locator("main").evaluate((e) => Math.round(e.scrollTop)), high = (p) => p.locator("main").evaluate((e) => [e.clientHeight, e.scrollHeight - e.clientHeight]);
/** Where the page rests after a key. */
const rest = async (p) => { let a = -1, b = await y(p), n = 0; while (n < 3) { await wait(60); a = b; b = await y(p); n = a === b ? n + 1 : 0; } return b; };
const key = async (p, k) => { await p.keyboard.press(k); return rest(p); };
const at = (p) => p.evaluate(() => { const a = document.activeElement; return a === document.body ? "nothing" : a.getAttribute("aria-label") ?? a.textContent; });
const near = (a, b) => Math.abs(a - b) <= 1;
const side = (p) => p.getByRole("complementary", { name: "Primary" }), bar = (p) => p.getByRole("navigation", { name: "Breadcrumb" }), menu = (p) => p.getByRole("menu");
/** Page Down, ↓, ↑, Page Up, End, Home one after the other: what went wrong. `arrows` false: the focus is on a button that opens its menu with them. */
const all = async (p, arrows) => {
  const [h, end] = await high(p), out = [], go = async (k, want) => { const got = await key(p, k); if (!near(got, want)) out.push([k, got, want]); };
  await go("PageDown", h * 0.875); if (arrows) { await go("ArrowDown", h * 0.875 + 40); await go("ArrowUp", h * 0.875); } await go("PageUp", 0); await go("End", end); await go("Home", 0);
  return out;
};
const spaces = async (p) => { const [h] = await high(p); return [near(await key(p, "Space"), h * 0.875), await key(p, "Shift+Space")]; };
const ready = async (p) => { await p.waitForURL(/#\/whatsnew$/); await cards(p).first().waitFor(); await menu(p).waitFor({ state: "hidden" }); };
const WAYS = {
  "opening the address directly": [async (p) => { await p.goto(URL_ + "#/whatsnew"); await p.reload(); }, "nothing"],
  "the account menu, with the mouse": [async (p) => { await p.getByRole("button", { name: /account and settings/i }).click(); await menu(p).getByRole("menuitem", { name: "What's new" }).click(); }, "tester: account and settings"],
  "the breadcrumb menu, with the mouse": [async (p) => { await p.goto(URL_ + "#/settings"); await bar(p).getByRole("button", { name: "Account" }).click(); await menu(p).getByRole("menuitem", { name: "What's new" }).click(); }, "Account"],
  "the breadcrumb menu, with the keys": [async (p) => { await p.goto(URL_ + "#/settings"); await bar(p).getByRole("button", { name: "Account" }).focus(); await p.keyboard.press("Enter"); await menu(p).waitFor(); await p.waitForFunction(() => document.activeElement.role === "menuitem"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); }, "Account"],
  "⌘K": [async (p) => { await p.keyboard.press("Meta+k"); await p.getByRole("dialog").waitFor(); await p.keyboard.type("what's new"); await p.keyboard.press("Enter"); await p.getByRole("dialog").waitFor({ state: "hidden" }); }, "nothing"],
};
for (const [way, [go, focus]] of Object.entries(WAYS)) await check(`W5 the page scrolls with the keys after ${way}; the focus stays where it was`, async () => {
  const p = await signedIn(); await go(p); await ready(p); const free = focus === "nothing", before = await at(p), wrong = await all(p, free), out = [before, wrong, await at(p)];
  if (free) out.push(await spaces(p));
  else for (const k of ["ArrowDown", "ArrowUp"]) { await p.keyboard.press(k); await menu(p).waitFor(); out.push(await rest(p)); await p.keyboard.press("Escape"); await menu(p).waitFor({ state: "hidden" }); }   // the button's own keys
  return same(out, [focus, [], focus, ...(free ? [[true, 0]] : [0, 0])]);
});
const many = async (p, n = 40) => { const items = Array.from({ length: n }, (_, i) => ({ id: `ps-${i}`, title: `Item ${i}`, preview: "Text", project: "", tags: [], edited: false, store: "studio", deleted_at: Date.now() / 1000 - 60 * i, purge_at: null })); await p.route("**/api/trash", (r) => r.fulfill({ json: { count: n, days: 30, items } })); await p.route("**/api/trash/ps-*", (r) => r.fulfill({ json: { text: "A line\n".repeat(200) } })); };
const lit = (p) => p.locator("[data-row=lit] [data-name]").allInnerTexts();
for (const way of ["mouse", "keys"]) await check(`W5 after a sidebar link, with the ${way}: the page scrolls, ↑ and ↓ on Trash move the highlight, Space does not scroll`, async () => {
  const p = await signedIn(); await many(p); const link = side(p).getByRole("link", { name: "Trash", exact: true });
  if (way === "mouse") await link.click(); else { await link.focus(); await p.keyboard.press("Enter"); }
  await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.locator("main li").first().waitFor();   // the Dashboard has list items too
  const [h, end] = await high(p), out = [await link.evaluate((e) => e === document.activeElement)];
  out.push(near(await key(p, "PageDown"), h * 0.875), near(await key(p, "End"), end), await key(p, "Home"), await key(p, "Space"), new URL(p.url()).hash, await lit(p));
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); out.push(await lit(p), await rest(p));
  return same(out, [true, true, true, 0, 0, "#/trash", [], ["Item 1"], 0]);
});
await check("W5 Trash opened directly: the arrows move the highlight, the other keys scroll; an empty Trash has nothing to scroll", async () => {
  const p = await signedIn(); await many(p); await p.goto(URL_ + "#/trash"); await p.locator("main li").first().waitFor();
  const [h] = await high(p), out = [near(await key(p, "PageDown"), h * 0.875), await key(p, "Home")]; await p.keyboard.press("ArrowDown"); out.push(await lit(p), await rest(p));
  await many(p, 0); await p.reload(); await p.getByText("The trash is empty.").waitFor(); out.push(await key(p, "PageDown"), await key(p, "ArrowDown"));
  return same(out, [true, 0, ["Item 0"], 0, 0, 0]);
});
await check("W5 a click in the page: the browser scrolls as before, once, and a box that was clicked scrolls by itself", async () => {
  const p = await signedIn(); await open(p); await cards(p).first().locator("p").click(); const [h] = await high(p), one = await key(p, "PageDown"), out = [one > h * 0.7 && one < h];
  await many(p); await p.goto(URL_ + "#/trash"); await p.locator("[data-name]").first().click(); await p.locator("[data-text]").waitFor(); await p.locator("[data-text]").click(); await p.evaluate(() => document.activeElement.blur());
  await key(p, "PageDown"); await wait(300); out.push(await p.locator("[data-text]").evaluate((e) => e.scrollTop > 100), await y(p));
  return same(out, [true, true, 0]);
});
await check("W5 Space, Enter and the arrows on a button keep their job: day and night, pin, and ↓ on the breadcrumb opens its menu", async () => {
  const p = await signedIn(); await open(p); const out = [], mode = p.locator("header").getByRole("button", { name: /Switch to/ });
  await mode.focus(); out.push(await key(p, "Space"), await p.evaluate(() => document.documentElement.classList.contains("dark")), near(await key(p, "PageDown"), (await high(p))[0] * 0.875), await key(p, "Home"));
  await p.locator("[data-pin]").focus(); out.push(await key(p, "Space"), await p.locator("aside").getAttribute("data-state"));
  await bar(p).getByRole("button").focus(); await p.keyboard.press("ArrowDown"); await menu(p).waitFor(); out.push(await rest(p));
  return same(out, [0, true, true, 0, 0, "pinned", 0]);
});
await check("W5 nothing scrolls behind a menu, ⌘K or a question", async () => {
  const p = await signedIn(), out = [], keys = async () => { for (const k of ["PageDown", "ArrowDown", "End"]) await p.keyboard.press(k); out.push(await rest(p)); }; await open(p);
  await bar(p).getByRole("button").click(); await menu(p).waitFor(); await keys(); await p.keyboard.press("Escape"); await menu(p).waitFor({ state: "hidden" });
  await p.keyboard.press("Meta+k"); await p.getByRole("dialog").waitFor(); await keys(); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "hidden" });
  await press(p, "Sign out"); await p.getByRole("alertdialog").waitFor(); await keys();
  return same(out, [0, 0, 0]);
});
await check("W5 a field keeps its keys: Space and the arrows write and move in it, the page stays", async () => {
  const p = await signedIn("#/prompts"), field = p.getByRole("searchbox", { name: "Search prompts" }); await field.fill("ab"); await field.evaluate((e) => e.scrollIntoView({ block: "center" })); const from = await rest(p), out = [];
  for (const k of ["Space", "ArrowUp", "Space", "ArrowDown"]) await p.keyboard.press(k);
  out.push(await field.inputValue(), await rest(p) === from);
  return same(out, [" ab ", true]);
});
await check("W5 the first Tab still goes to Search, also after scrolling; with Cmd, Ctrl or Option nothing scrolls here; quick presses add up", async () => {
  const p = await signedIn(); await open(p); const [h] = await high(p), out = [];
  await p.keyboard.press("PageDown"); await p.keyboard.press("PageDown"); out.push(near(await rest(p), h * 1.75), await key(p, "Home"));
  for (const k of ["Control+ArrowDown", "Alt+PageDown", "Shift+PageDown"]) out.push(await key(p, k));
  await p.keyboard.press("Tab"); out.push(await at(p));
  return same(out, [true, 0, 0, 0, 0, "Search"]);
});
await check("W5 with reduced motion the page jumps, without sliding", async () => {
  const p = await signedIn("", { reducedMotion: "reduce" }); await open(p); const [h] = await high(p); await p.keyboard.press("PageDown");
  return near(await y(p), h * 0.875) || await y(p);
});
await check("W5 scrolls every page: a long one", async () => {
  const p = await signedIn("#/"); await p.goto(URL_ + "#/"); await p.reload(); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(300);
  return near(await key(p, "PageDown"), (await high(p))[0] * 0.875) || await y(p);
});
