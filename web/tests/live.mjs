// Live updates and toasts. The numbers are the lines of the agreed list for this step. It has its own throwaway server (8382, the app on 5182),
// because it adds data and restarts it, and a small proxy (5183) that answers 502 while that server is away, as a real one does.
// On the test build. Usage is watched on the Dashboard; the Library number, the text field and the buttons are in tests/app/made-up.tsx, until real
// pages have them.
import { execFile } from "node:child_process";
import http from "node:http";
import { promisify } from "node:util";
import { check, noisy, press, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8382);
await serveApp(8382, 5182, true);
const APP = "http://127.0.0.1:5182/", PROXY = "http://127.0.0.1:5183/";
const proxy = http.createServer((q, r) => {
  const to = http.request({ host: "127.0.0.1", port: /^\/(api|login|css|js|fonts)\b/.test(q.url) ? 8382 : 5182, path: q.url, method: q.method, headers: q.headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); a.on("error", () => r.destroy()); a.on("aborted", () => r.destroy()); });
  to.on("error", () => { if (r.headersSent) r.destroy(); else { r.writeHead(502); r.end("Bad gateway"); } });
  r.on("close", () => to.destroy());
  q.pipe(to);
}).listen(5183, "127.0.0.1");

const server = (...words) => promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", ...words, "--port", "8382"]);
const sign = (query, options, base = APP) => signedIn(query, options, base);
const live = (p) => p.getByRole("region", { name: "Live numbers" });
const connected = (p, on = true) => live(p).getByText(on ? "Connected to the server" : "Not connected").waitFor({ timeout: 20000 });
const num = async (p, name) => live(p).locator("dt", { hasText: name }).locator("+ dd").innerText();
const numbers = async (p) => { await p.waitForFunction(() => { const d = document.querySelector("section[aria-label='Live numbers'] dl"); return d && !d.textContent.includes("Loading"); }); return +(await num(p, "Library prompts")); };
const becomes = (p, name, want, timeout = 12000) => p.waitForFunction(([n, w]) => [...document.querySelectorAll("section[aria-label='Live numbers'] dt")].find((e) => e.textContent === n)?.nextElementSibling.textContent.replaceAll(",", "") === String(w), [name, want], { timeout });
// usage, on the Dashboard: "3 this week · 14 total" under Sessions today
const tile = (p) => p.locator('[data-tile="Sessions today"]');
const total = async (p) => { await tile(p).waitFor(); return +(await tile(p).innerText()).match(/(\d+) total/)[1]; };
const grows = (p, want, timeout = 12000) => tile(p).getByText(new RegExp(`· ${want} total$`)).waitFor({ timeout });
/** Every call to the API from now on, by its path. */
const watch = (p) => { const seen = []; p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/")) seen.push(u.pathname.slice(5)); }); return seen; };
const tally = (seen) => seen.reduce((o, x) => ({ ...o, [x]: (o[x] ?? 0) + 1 }), {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (p) => new URL(p.url()).hash;
const go = (p, to) => p.evaluate((h) => { location.hash = h; }, to);
const unsaved = (p) => p.getByRole("textbox", { name: "Unsaved text", exact: true });
const atLogin = (p) => p.waitForURL((u) => u.pathname === "/login", { timeout: 9000 });
const logOut = (p, base = APP) => p.context().request.post(base + "api/auth/logout");

// ---- the stream
await check("8.1 one connection per tab, opened at the start and kept over five pages", async () => {
  const p = await sign(), seen = watch(p); await p.reload(); await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  for (const to of ["#/linkshell", "#/trash", "#/studio", "#/gallery", "#/linkshell"]) { await go(p, to); await wait(300); }
  await connected(p);
  return same(seen.filter((x) => x === "stream").length, 1);
});
await check("8.2 ?static turns it off", async () => {
  const p = await sign(), seen = watch(p); await p.goto(APP + "?static#/linkshell"); const prompts = await numbers(p); await wait(1000);
  const loaded = seen.length; await server("add-prompt"); await wait(6000);
  return same([seen.includes("stream"), seen.slice(loaded).filter((x) => x !== "auth/state"), await numbers(p)], [false, [], prompts]);
});
await check("8.3 8.4 8.7 a new prompt appears by itself; the page, the focus and typed text stay as they are; new usage appears on the Dashboard", async () => {
  const p = await sign("#/linkshell"), prompts = await numbers(p); await connected(p);
  await unsaved(p).fill("half a sentence"); await unsaved(p).evaluate((e) => e.setSelectionRange(4, 8));
  const look = () => p.evaluate(() => [document.querySelector("main").scrollTop, document.activeElement.value, document.activeElement.selectionStart, document.activeElement.selectionEnd]), before = await look();
  await server("add-prompt"); await becomes(p, "Library prompts", prompts + 1);
  const d = await sign("#/dashboard"), sessions = await total(d); await wait(1000); await server("add-usage"); await grows(d, sessions + 1);
  return same([before[0] > 0, await look()], [true, before]);
});
await check("8.5 8.6 a tick loads only the live part and asks if you are signed in; the same answer draws nothing again", async () => {
  const p = await sign("#/dashboard"); await total(p); await wait(4000);
  await p.evaluate(() => { window.__drawn = 0; new MutationObserver((l) => { window.__drawn += l.length; }).observe(document.querySelector("main"), { subtree: true, childList: true, characterData: true }); });
  const seen = watch(p); await wait(11000);
  const t = tally(seen), n = t.sessions;
  return same([n === 2 || n === 3, t["auth/state"] === n, t.live === n, Object.keys(t).sort(), await p.evaluate(() => window.__drawn)], [true, true, true, ["auth/state", "live", "sessions"], 0]);
});
await check("8.8 a page that shows no numbers asks for none: Trash and Linkshell ask only if you are signed in (the Dashboard: dashboard.mjs)", async () => {
  const p = await sign("#/linkshell"), out = []; await press(p, "Hide the numbers");
  for (const to of ["#/linkshell", "#/trash"]) { if (hash(p) !== to) await go(p, to); await wait(300); const seen = watch(p); await server("add-usage"); await wait(11000);   /* a tick is left out when an update falls on it: up to 10 seconds apart */ out.push(Object.keys(tally(seen))); }
  return same(out, [["auth/state"], ["auth/state"]]);
});
await check("a page opened later shows fresh numbers", async () => {
  const p = await sign("#/linkshell"), prompts = await numbers(p); await go(p, "#/trash"); await server("add-prompt"); await wait(4000); await go(p, "#/linkshell"); await becomes(p, "Library prompts", prompts + 1, 2000);
});
await check("8.9 changes close together: never two of the same request at once, and the last change is shown", async () => {
  const p = await sign("#/dashboard"), sessions = await total(p); await wait(3000);
  let now = 0, most = 0, asked = 0;
  await p.route("**/api/overview?*", async (r) => { asked++; most = Math.max(most, ++now); try { const answer = await r.fetch(); await wait(3500); now--; await r.fulfill({ response: answer }); } catch { /* the page has closed */ } });   // the answer is as old as the question
  for (let i = 0; i < 3; i++) { await server("add-usage"); await wait(2200); }
  await grows(p, sessions + 3, 20000); await p.unroute("**/api/overview?*", { behavior: "wait" });
  return same([most, asked >= 2 && asked <= 4], [1, true]);
});
await check("8.10 a failed refresh keeps the old numbers; the next signal tries again", () => noisy(async () => {
  const p = await sign("#/dashboard"), sessions = await total(p); await wait(3000);
  let blocked = 0; await p.route("**/api/overview?*", (r) => { blocked++; return r.abort(); });
  await server("add-usage"); await wait(8000);
  const during = [blocked > 0, await total(p)]; await p.unroute("**/api/overview?*"); await server("add-usage"); await grows(p, sessions + 2);
  return same(during, [true, sessions]);
}));
await check("8.11 it goes on in a tab that is not on screen", async () => {
  const p = await sign("#/dashboard"), sessions = await total(p); await wait(1000);
  const other = await p.context().newPage(); await other.goto(APP); await other.bringToFront(); await server("add-usage"); await grows(p, sessions + 1);
});
await check("it goes on while the browser says there is no internet (faked)", async () => {
  const p = await sign("#/dashboard"), sessions = await total(p); await wait(1000);
  await p.evaluate(() => { Object.defineProperty(navigator, "onLine", { get: () => false }); dispatchEvent(new Event("offline")); }); await server("add-usage"); await grows(p, sessions + 1);
});

// ---- server away and back
// The app's own server keeps the dead connection open, so it takes up to 12 seconds to notice
for (const [name, base, away] of [["the app's own server in between", APP, "28"], ["a proxy that answers 502", PROXY, "15"]]) {
  await check(`8.13 to 8.17 8.20 server away and back, with ${name}`, () => noisy(async () => {
    const p = await sign("#/linkshell", {}, base), prompts = await numbers(p); await connected(p); await unsaved(p).fill("words to keep");
    const errors = [], at = []; p.on("request", (r) => { if (r.url().includes("/api/")) at.push([Date.now(), r.url().split("/api/")[1]]); });
    const back = server("restart", "--away", away); await connected(p, false); const from = Date.now();
    await server("add-prompt"); await wait(12000);
    const tries = at.filter(([t]) => t > from + 200), gaps = tries.slice(1).map(([t], i) => t - tries[i][0]);
    errors.push(tries.length >= 3 && tries.length <= 5, Math.min(...gaps) >= 2900, [...new Set(tries.map((x) => x[1]))], await num(p, "Library prompts"), await p.locator("[data-slot=toast-popup]").count(), await p.getByRole("alert").count());
    await back; await connected(p); await becomes(p, "Library prompts", prompts + 1, 3000);
    await server("add-prompt"); await becomes(p, "Library prompts", prompts + 2);   // and the updates go on
    return same([...errors, await unsaved(p).inputValue(), new URL(p.url()).pathname], [true, true, ["auth/state"], String(prompts), 0, 0, "words to keep", "/"]);
  }));
}

// ---- session
await check("8.18 signed out elsewhere: the login page within about 5 seconds on every page, then back to the same address", () => noisy(async () => {
  const out = [];
  for (const to of ["#/dashboard", "#/trash", "#/linkshell"]) {
    const p = await sign(to); await wait(500); await logOut(p); const from = Date.now(); await atLogin(p); out.push(Date.now() - from < 7000, new URL(p.url()).searchParams.get("next"));
    await p.locator("#u").fill("tester"); await p.locator("#p").fill("koi-pond-test"); await p.locator("#go").click(); await p.waitForURL(APP + to);
  }
  return same(out, [true, "/#/dashboard", true, "/#/trash", true, "/#/linkshell"]);
}));
await check("8.19 with unsaved text the browser's own question comes first, and after Stay it does not ask again", () => noisy(async () => {
  const p = await sign("#/linkshell"); let asked = 0; await unsaved(p).click(); await p.keyboard.type("words to keep");
  p.on("dialog", (d) => { asked++; return d.dismiss(); });
  await logOut(p); await wait(22000);
  return same([asked, await unsaved(p).inputValue(), new URL(p.url()).pathname], [1, "words to keep", "/"]);
}));
await check("8.21 with login turned off nothing leads to the login page (faked answer)", async () => {
  const p = await sign("#/trash"); let asked = 0; await p.route("**/api/auth/state", (r) => { asked++; return r.fulfill({ json: { enabled: false, needs_setup: false, signed_in: true, username: "" } }); });
  await p.reload(); await wait(11500);
  return same([asked >= 2, new URL(p.url()).pathname], [true, "/"]);
});
await check("8.22 signing out closes the connection", async () => {
  const p = await sign("#/linkshell"); await connected(p); let open = 1; p.on("requestfailed", (r) => { if (r.url().endsWith("/api/stream")) open--; }); p.on("requestfinished", (r) => { if (r.url().endsWith("/api/stream")) open--; });
  const seen = watch(p); await p.locator("header").getByRole("button", { name: "Sign out" }).click(); await p.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click(); await atLogin(p); await wait(4000);
  return same([open, seen.includes("stream")], [0, false]);
});

// ---- toasts
const box = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
const gone = (p) => p.locator("[data-slot=toast-popup]").first().waitFor({ state: "detached", timeout: 12000 });
const says = (p) => box(p).locator("[data-slot=toast-title]").allInnerTexts();
const still = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const shown = async (p, name) => { await press(p, name); await box(p).waitFor(); await still(p); };
const undo = (p) => box(p).getByRole("button", { name: "Undo" });
const on = (to = "#/linkshell", options) => sign("?static" + to, options);
const FAR = [1300, 300];

await check("8.23 U5 at the bottom centre, 360px wide, 12px corner, 14px text, a 26px button, a tick or a warning sign; by day and by night", async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await on("#/linkshell", { colorScheme });
    for (const name of ["Worked", "Failed", "With Undo"]) {
      await shown(p, name); const b = await box(p).boundingBox();
      out.push([Math.round(b.x + b.width / 2), b.width, 900 - b.y - b.height, ...await box(p).evaluate((e) => { const s = getComputedStyle(e), t = e.querySelector("[data-slot=toast-title]"), a = e.querySelector("[data-slot=toast-action]"); return [s.borderRadius, s.backgroundColor.match(/[\d.]+/g).map((x) => Math.round(x * 255)).join(" "), getComputedStyle(t).fontSize, getComputedStyle(e.querySelector("svg")).color, e.querySelector("svg").getAttribute("class").match(/lucide-([a-z-]+)/)[1], a?.getBoundingClientRect().height ?? 0]; })]);
    }
  }
  const row = (card, colour, icon, button = 0) => [800, 360, 32, "12px", card, "14px", colour, icon, button], day = "255 255 255", night = "34 37 38";
  return same(out, [row(day, "rgb(31, 122, 77)", "circle-check"), row(day, "rgb(191, 46, 33)", "circle-exclamation-point"), row(day, "rgb(31, 122, 77)", "circle-check", 26), row(night, "rgb(108, 201, 149)", "circle-check"), row(night, "rgb(240, 120, 108)", "circle-exclamation-point"), row(night, "rgb(108, 201, 149)", "circle-check", 26)]);
});
await check("8.23 one at a time: a new one takes the place of the old one, which does not come back", async () => {
  const p = await on(); await press(p, "Worked"); await press(p, "With Undo"); await press(p, "Failed"); await still(p); await wait(700);
  const out = [await says(p), await p.locator("[data-slot=toast-popup]").count()]; await gone(p);
  return same([...out, await p.locator("[data-slot=toast-popup]").count()], [["Couldn't save. Check that FlowlyStack is running."], 1, 0]);
});
await check("8.24 U6 it goes after 7 seconds; the time stands still while the mouse or the focus is on it", async () => {
  const p = await on(), out = [], between = (t, a, b) => t > a && t < b || t; await p.mouse.move(...FAR);
  let from = Date.now(); await press(p, "Worked"); await gone(p); out.push(between(Date.now() - from, 6900, 8300));
  for (const how of ["mouse", "focus"]) {
    await press(p, "With Undo"); from = Date.now(); await box(p).waitFor(); await wait(1500);
    if (how === "mouse") await box(p).hover(); else await undo(p).focus().then(() => p.keyboard.press("F6"));
    await wait(8000); out.push(await box(p).count());
    if (how === "mouse") await p.mouse.move(...FAR); else await p.evaluate(() => document.activeElement.blur());
    await gone(p); out.push(between(Date.now() - from, 13500, 17000));
  }
  return same(out, [true, 1, true, 1, true]);
});
await check("U6 F6 jumps to it and Tab reaches its button; swiping down on touch takes it away", async () => {
  const p = await on(), out = []; await unsaved(p).focus(); await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "With Undo").click()); await box(p).waitFor();
  await p.keyboard.press("F6"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); out.push(await p.evaluate(() => document.activeElement.textContent));
  await p.keyboard.press("Enter"); await box(p).getByText("Undo has run").waitFor(); out.push(await unsaved(p).evaluate((e) => e === document.activeElement));
  const t = await on("#/linkshell", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } }); await t.getByRole("button", { name: "Worked" }).tap(); await box(t).waitFor(); await still(t);
  const b = await box(t).boundingBox(), cdp = await t.context().newCDPSession(t), touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: b.x + 150, y }] });
  const from = Date.now(); await touch("touchStart", b.y + 10); for (let i = 1; i <= 8; i++) await touch("touchMove", b.y + 10 + 8 * i); await touch("touchEnd"); await gone(t); out.push(Date.now() - from < 3000);
  return same(out, ["Undo", true, true]);
});
await check("8.25 the button closes it and runs once: mouse, keyboard, double click", async () => {
  const p = await on(), out = [], n = async () => { const m = box(p).getByText("Undo has run"); await m.waitFor(); await still(p); return +(await m.innerText()).match(/(\d+) times/)[1]; };
  await shown(p, "With Undo"); await undo(p).click(); out.push(await n());
  await shown(p, "With Undo"); await undo(p).focus(); await p.keyboard.press("Enter"); out.push(await n());
  await shown(p, "With Undo"); await undo(p).dblclick(); out.push(await n()); await wait(600); out.push(await n(), (await says(p)).length);
  return same(out, [1, 2, 3, 3, 1]);
});
await check("8.26 8.27 it stays on another page, where Undo still works; a reload removes it", async () => {
  const p = await on(); await shown(p, "With Undo"); await go(p, "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await undo(p).click(); await box(p).getByText("Undo has run 1 times").waitFor();
  await p.reload(); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); return same(await p.locator("[data-slot=toast-popup]").count(), 0);
});
await check("8.28 an action that opens a page asks about unsaved text first", async () => {
  const p = await on(), out = [], q = p.getByRole("alertdialog"); await unsaved(p).fill("words to keep");
  for (const name of ["Cancel", "Discard"]) { await shown(p, "With a page to open"); await box(p).getByRole("button", { name: "Open in Studio" }).click(); await q.getByRole("button", { name }).click(); await q.waitFor({ state: "detached" }); await wait(100); out.push(hash(p)); if (name === "Cancel") out.push(await unsaved(p).inputValue()); }
  return same(out, ["#/linkshell", "words to keep", "#/studio/ps-1"]);
});
await check("8.29 text is shown as text", async () => {
  const p = await on(); await shown(p, "With Undo"); return same([await says(p), await box(p).locator("b").count()], [["Moved “A boat with a <b>bold</b> sail” to Trash"], 0]);
});
await check("8.30 a long one wraps and fits, also at 400 and 340 wide and in a short window", async () => {
  const out = [];
  for (const [width, height] of [[400, 850], [340, 700], [1180, 560]]) {
    const p = await on("#/linkshell", { viewport: { width, height } }); await shown(p, "A long one"); const b = await box(p).boundingBox();
    out.push(b.x >= 16 && b.x + b.width <= width - 16, b.y > 0 && b.y + b.height <= height - 16, (await says(p))[0].length >= 290, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await box(p).evaluate((e) => { const c = e.querySelector("[data-slot=toast-title]"), a = e.querySelector("button"); return c.scrollWidth <= c.clientWidth && c.getBoundingClientRect().right <= a.getBoundingClientRect().left && a.getBoundingClientRect().right <= e.getBoundingClientRect().right; }));
  }
  return same([...new Set(out)], [true]);
});
await check("8.31 for screen readers: a named group in a region that is read aloud, not a dialog; the focus stays where it is", async () => {
  const p = await on(); await unsaved(p).focus(); await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Worked").click()); await box(p).waitFor();
  return same([await p.getByRole("region", { name: "Notifications" }).getAttribute("aria-live"), await p.getByRole("group", { name: "Saved" }).count(), await p.locator("[role=dialog],[role=alertdialog]").count(), await unsaved(p).evaluate((e) => e === document.activeElement)], ["polite", 1, 0, true]);
});
await check("8.32 the shortcuts, ⌘K, Esc and the hover sidebar work as usual while one is shown", async () => {
  const p = await on("#/linkshell/ls-1"), out = [], state = () => p.locator("aside").getAttribute("data-state"), palette = p.getByRole("dialog", { name: "Command palette" }), again = async () => { await shown(p, "With Undo"); };
  await again(); await p.keyboard.press("Meta+Shift+s"); out.push(await p.evaluate(() => document.activeElement.getAttribute("aria-label"))); await p.keyboard.press("Escape"); out.push(await p.evaluate(() => document.activeElement === document.body), await box(p).count());
  await p.keyboard.press("Meta+Alt+n"); out.push((await p.locator("section[aria-label=Shortcuts] [role=status]").innerText()).includes("New prompt pressed 1 times"));
  await p.keyboard.press("Meta+k"); await palette.waitFor(); await p.keyboard.press("Escape"); await palette.waitFor({ state: "detached" }); out.push(await box(p).count());
  await again(); await p.mouse.move(28, 300); await p.waitForFunction(() => document.querySelector("aside").dataset.state === "peek"); await p.mouse.move(...FAR); await wait(600); out.push(await state(), await box(p).count());
  await p.keyboard.press("Meta+Shift+b"); await p.waitForFunction(() => location.hash === "#/linkshell"); out.push(await box(p).count());
  return same(out, ["Test search", true, 1, true, 1, "strip", 1, 1]);
});
await check("U7 it lies in front of ⌘K and of a question, and a click on it closes neither", async () => {
  const p = await on(), out = [], top = () => box(p).evaluate((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e.contains(at); });
  for (const open of ["palette", "question"]) {
    await press(p, "In 3 seconds"); if (open === "palette") await p.keyboard.press("Meta+k"); else await p.locator("header").getByRole("button", { name: "Sign out" }).click();
    const d = p.locator(open === "palette" ? "[role=dialog][data-open]" : "[role=alertdialog][data-open]"); await d.waitFor(); await box(p).waitFor(); await still(p); out.push(await top()); const b = await box(p).boundingBox(); await p.mouse.click(b.x + 150, b.y + b.height / 2); await wait(400); out.push(await d.count(), await box(p).count());
    if (open === "palette") { await p.keyboard.type("trash"); out.push(await p.locator("[role=option]").count()); }
    await p.keyboard.press("Escape"); await wait(400); out.push(await d.count()); await p.mouse.move(...FAR);
  }
  return same(out, [true, 1, 1, 1, 0, true, 1, 1, 0]);
});
await check("8.33 with reduced motion it does not slide", async () => {
  const p = await on("#/linkshell", { reducedMotion: "reduce" }), run = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest("[data-slot=toast-viewport]")).length);
  await press(p, "Worked"); await box(p).waitFor(); const a = await box(p).boundingBox(), n = await run(); await wait(200); return same([n, (await box(p).boundingBox()).y === a.y], [0, true]);
});

if (process.env.SHOTS) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) {
  const p = await on("#/linkshell", { viewport: { width, height }, colorScheme });
  for (const name of ["Worked", "Failed", "With Undo", "With a page to open", "A long one"]) { await shown(p, name); await wait(600); await p.screenshot({ path: `${process.env.SHOTS}/toast-${width}-${colorScheme}-${name.replaceAll(" ", "-")}.png` }); }
  await press(p, "In 3 seconds"); await p.keyboard.press("Meta+k"); await box(p).getByText("3 seconds later").waitFor(); await wait(600); await p.screenshot({ path: `${process.env.SHOTS}/toast-${width}-${colorScheme}-palette.png` });
}
proxy.closeAllConnections(); proxy.close();
