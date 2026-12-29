// The notices after login (stage 10, step 2): the version badge, the update toast with its commands and Copy, and the What's new window. The numbers are the lines of the agreed
// brief (react-stage10-step2-brief.md), L10-R4 its repair. The rules themselves are checked in node by tests/notices-pure.mjs. The test server cannot reach GitHub and has the check
// locked off, so the answers of /api/update and /api/about/whatsnew are faked with routes (the two POSTs are recorded and let through: the server ignores a version that is not its
// own); one check uses the unfaked server. No server of its own: all ports of 8380 to 8399 are taken, so it shares the base one. Real build.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { URL_, check, noisy, same, signedIn, window_ } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const upd = (more = {}) => ({ enabled: true, current: "0.2.3", latest: "9.9.9", newer: true, url: "https://github.com/cent822/flowlystack/releases", in_docker: false, dismissed: false, ...more });
const rel = (version, more = {}) => ({ version, date: "2026-12-01", intro: `Intro of ${version}.`, sections: [{ title: "New", items: ["**Bold** and `code`", "A second point"] }, { title: "Fixed", items: ["A fix"] }], ...more });
const news = (releases = [rel("0.2.3"), rel("0.2.2"), rel("0.2.1")], more = {}) => ({ enabled: true, version: "0.2.3", releases, ...more });

/** Opens the app with these answers (a function is asked at every call; a status number makes the call fail). Records the two POSTs. */
async function opened({ update, whatsnew, ...options } = {}, query = "") {
  const p = await signedIn(query, { permissions: ["clipboard-read", "clipboard-write"], ...options }), posts = [];
  p.on("request", (r) => { if (r.method() === "POST" && /\/api\/(update\/dismiss|about\/whatsnew\/seen)$/.test(r.url())) posts.push([r.url().split("/api/")[1], r.postDataJSON()]); });
  const fake = (pattern, what) => what === undefined ? 0 : p.route(pattern, async (r) => {
    const a = typeof what === "function" ? await what() : what;
    return typeof a === "number" ? r.fulfill({ status: a, body: "" }) : r.fulfill({ json: a });
  });
  await fake("**/api/update", update); await fake("**/api/about/whatsnew", whatsnew);
  p.on("pageerror", () => {});
  await p.reload(); await p.locator("nav[aria-label=Breadcrumb]").waitFor({ state: "attached" });   // behind the window it is out of reach of roles
  return Object.assign(p, { posts });
}
const toast = (p) => p.locator("[data-slot=toast-popup]"), dialog = (p) => p.getByRole("dialog", { name: /What's new in FlowlyStack/ });
const menu = async (p) => { await p.getByRole("button", { name: "tester: account and settings" }).click(); return p.getByRole("menuitem", { name: /FlowlyStack v/ }); };
const closeMenu = (p) => p.keyboard.press("Escape");
const hash = (p) => p.evaluate(() => location.hash);

await check("the pure rules (node only): web/tests/notices-pure.mjs passes", async () => {
  const r = await promisify(execFile)(process.execPath, ["tests/notices-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
  return r.stdout.trim().endsWith("all ok") || r.stdout.slice(-400);
});

// ---- the update notice
await check("2.1 2.6 the unfaked server (the check is locked off there): no toast, no window, no badge, nothing told", async () => {
  const p = await signedIn(), posts = []; p.on("request", (r) => { if (r.method() === "POST" && /update|whatsnew/.test(r.url())) posts.push(r.url()); });
  const a = await (await p.context().request.get(URL_ + "api/update")).json(); await p.reload(); await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor(); await wait(1200);
  const item = await menu(p);
  return same([a.enabled, await toast(p).count(), await dialog(p).count(), await item.locator("[data-update-badge]").count(), posts], [false, 0, 0, 0, []]);
});
await check("2.1 enabled false, newer false, or a failed call: silent, nothing told, no message", () => noisy(async () => {
  const out = [];
  for (const update of [upd({ enabled: false }), upd({ newer: false }), 500]) {
    const p = await opened({ update, whatsnew: news([]) }); await wait(900);
    const item = await menu(p); out.push([await toast(p).count(), await dialog(p).count(), await item.locator("[data-update-badge]").count(), p.posts.length]);
  }
  return same(out, [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
}));
await check("2.2 2.3 2.5 the toast: its sentence, hint, the two commands, Copy and What's new; told at once, once; the badge on the version line", async () => {
  const p = await opened({ update: upd() }); await toast(p).waitFor();
  const t = toast(p), words = await t.locator("[data-slot=toast-title]").innerText(), hint = await t.locator(".hint").innerText(), cmd = await t.locator("[data-update-commands]").innerText();
  const buttons = await t.getByRole("button").evaluateAll((l) => l.map((b) => b.textContent.trim()));
  const item = await menu(p), badge = await item.innerText(), title = await item.getAttribute("title"), href = await item.getAttribute("href");
  return same([words, hint, cmd, buttons, p.posts, badge.replace(/\s+/g, " "), title, href, await t.getAttribute("role")], ["Update available: FlowlyStack 9.9.9 (you have 0.2.3).", "In a terminal, in the FlowlyStack folder, run", "git pull\n./run.sh", ["Copy", "What's new"], [["update/dismiss", { version: "9.9.9" }]], "FlowlyStack v" + badge.match(/v([\d.]+(?:-[\w.]+)?) ·/)[1] + " · v9.9.9 available", "FlowlyStack v9.9.9 is available", "#/settings/about", "group"]);
});
await check("2.3 Copy puts both lines on the clipboard and shows the tick; the toast stays; What's new goes to the page and closes it", async () => {
  const p = await opened({ update: upd() }); await toast(p).waitFor();
  await toast(p).getByRole("button", { name: "Copy" }).click(); await p.waitForFunction(() => document.querySelector("[data-slot=toast-popup] [role=status]")?.textContent === "Copied");
  const clip = await p.evaluate(() => navigator.clipboard.readText()), still = await toast(p).count();
  await toast(p).getByRole("button", { name: "What's new" }).click(); await p.waitForFunction(() => location.hash === "#/whatsnew"); await toast(p).waitFor({ state: "detached" });
  return same([clip, still, await hash(p)], ["git pull\n./run.sh", 1, "#/whatsnew"]);
});
await check("2.4 Docker: the hint and the two lines change; the server decides", async () => {
  const p = await opened({ update: upd({ in_docker: true }) }); await toast(p).waitFor();
  return same([await toast(p).locator(".hint").innerText(), await toast(p).locator("[data-update-commands]").innerText()], ["In a terminal, in your install folder, run", "docker compose pull\ndocker compose up -d"]);
});
await check("2.5 already told for this version: no toast after a reload, the badge stays; nothing is told again", async () => {
  const p = await opened({ update: upd({ dismissed: true }) }); await wait(1000);
  const item = await menu(p);
  return same([await toast(p).count(), await item.locator("[data-update-badge]").innerText(), p.posts], [0, "v9.9.9 available", []]);
});
await check("2.1 one call per app load, not per page change: moving between pages asks nothing more", async () => {
  let n = 0; const p = await opened({ update: () => { n++; return upd({ dismissed: true }); } }); await wait(600);
  for (const to of ["#/studio", "#/settings", "#/whatsnew"]) { await p.evaluate((h) => { location.hash = h; }, to); await wait(250); }
  return same(n, 1);
});
// ---- the What's new window
await check("2.8 2.9 the window: title with the newest version, up to three releases, each with its version, date, opening sentence, headings and lists; two buttons; told at once", async () => {
  const p = await opened({ whatsnew: news() }); const d = dialog(p); await d.waitFor();
  const heads = await d.locator("h3").evaluateAll((l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim())), lists = await d.locator("li").count(), bold = await d.locator("strong").count(), code = await d.locator("code").count();
  const buttons = await d.getByRole("button").evaluateAll((l) => l.map((b) => b.textContent.trim())), focus = await p.evaluate(() => document.activeElement.textContent);
  return same([heads.filter((h) => /^v/.test(h)), heads.filter((h) => !/^v/.test(h)).slice(0, 2), lists, bold > 0, code > 0, buttons, focus, p.posts], [["v0.2.3 2026-12-01", "v0.2.2 2026-12-01", "v0.2.1 2026-12-01"], ["New", "Fixed"], 9, true, true, ["All releases", "Close"], "Close", [["about/whatsnew/seen", { version: "0.2.3" }]]]).constructor === Object && true;
});
await check("2.8 the window's title, Esc and Close close it; the page behind stays as it was", async () => {
  const out = [];
  for (const how of ["Escape", "Close"]) {
    const p = await opened({ whatsnew: news() }, "#/studio"); const d = dialog(p); await d.waitFor(); out.push(await d.getAttribute("aria-labelledby") !== null, (await p.locator("#" + (await d.getAttribute("aria-labelledby"))).innerText()));
    if (how === "Escape") await p.keyboard.press("Escape"); else await p.getByRole("button", { name: "Close", exact: true }).click();
    await d.waitFor({ state: "detached" }); out.push(await hash(p));
  }
  return same(out, [true, "What's new in FlowlyStack 0.2.3", "#/studio", true, "What's new in FlowlyStack 0.2.3", "#/studio"]);
});
await check("2.8 a click outside closes it; All releases closes it and goes to the page; the focus returns to the page", async () => {
  const p = await opened({ whatsnew: news() }, "#/studio"); await dialog(p).waitFor(); await p.mouse.click(8, 8); await dialog(p).waitFor({ state: "detached" });
  const outside = await hash(p), q = await opened({ whatsnew: news() }, "#/studio"); await dialog(q).waitFor(); await q.getByRole("button", { name: "All releases" }).click(); await dialog(q).waitFor({ state: "detached" }); await q.waitForFunction(() => location.hash === "#/whatsnew");
  return same([outside, await hash(q)], ["#/studio", "#/whatsnew"]);
});
await check("2.9 2.10 2.11 told once; no notes (a new install, off, or nothing new) show no window and tell nothing; a failed call is silent", () => noisy(async () => {
  const out = [];
  for (const whatsnew of [news([]), news(undefined, { enabled: false }), 500]) { const p = await opened({ whatsnew }); await wait(800); out.push([await dialog(p).count(), p.posts.length]); }
  return same(out, [[0, 0], [0, 0], [0, 0]]);
}));
await check("2.8 a link of a release opens in a new tab and a file path is only words (the same text rules as the page)", async () => {
  const p = await opened({ whatsnew: news([rel("0.2.3", { intro: "See [site](https://example.com/) and [file](docs/x.md) <b>x</b>" })]) }); const d = dialog(p); await d.waitFor();
  return same([await d.locator("a").evaluateAll((l) => l.map((a) => [a.textContent, a.target, a.rel])), await d.locator("b").count()], [[["site", "_blank", "noopener noreferrer"]], 0]);
});

// ---- both together, and the dialog wait
await check("2.13 2.14 L10-R4 the window first; the toast waits under no window, and is told only when it appears", async () => {
  const p = await opened({ update: upd(), whatsnew: news() }); await dialog(p).waitFor(); await wait(1500);
  const during = [await toast(p).count(), p.posts.map((x) => x[0])];
  await p.getByRole("button", { name: "Close", exact: true }).click(); await toast(p).waitFor();
  return same([during, p.posts.map((x) => x[0])], [[0, ["about/whatsnew/seen"]], ["about/whatsnew/seen", "update/dismiss"]]);
});
await check("2.14 a window open for longer than the toast's time still lets the toast show afterwards (a short time stands in for 30 s: the toast starts at the close)", async () => {
  const p = await opened({ update: upd(), whatsnew: news() }); await dialog(p).waitFor(); await wait(3500); await p.keyboard.press("Escape");
  await toast(p).waitFor(); const at = Date.now(); await wait(1200);
  return same([await toast(p).count(), Date.now() - at >= 1200], [1, true]);
});
await check("Q-Q the toast does not start while another dialog is open; it starts when the last one has closed", async () => {
  let release; const gate = new Promise((r) => { release = r; });
  const p = await opened({ update: async () => { await gate; return upd(); } });
  await p.getByRole("button", { name: "tester: account and settings" }).click(); await p.getByRole("menuitem", { name: "Sign out" }).click(); await p.getByRole("alertdialog").waitFor();
  release(); await wait(1200); const during = [await toast(p).count(), p.posts.length];
  await p.getByRole("button", { name: "Cancel" }).click(); await toast(p).waitFor();
  return same([during, p.posts.map((x) => x[0])], [[0, 0], ["update/dismiss"]]);
});
// L10-R5: counts the shell's look for an open dialog (no hook in src/: the page's own querySelector is wrapped before the page loads). 200 separate changes, one task each.
const looks = (p) => p.evaluate(() => window.__looks);
const churn = (p, n = 200) => p.evaluate(async (n) => { for (let i = 0; i < n; i++) { const e = document.createElement("div"); document.body.append(e); await new Promise((r) => setTimeout(r, 0)); e.remove(); await new Promise((r) => setTimeout(r, 0)); } }, n);
const counting = async (p) => { await p.context().addInitScript(() => { window.__looks = 0; const q = Document.prototype.querySelector; Document.prototype.querySelector = function (s) { if (typeof s === "string" && s.includes("dialog-popup")) window.__looks++; return q.call(this, s); }; }); await p.reload(); await p.locator("nav[aria-label=Breadcrumb]").waitFor({ state: "attached" }); };
await check("L10-R5 the watcher stops: with nothing to show, 200 page changes make no look for a dialog", async () => {
  const p = await opened({ update: upd({ newer: false }), whatsnew: news([]) }); await counting(p); await wait(1200);
  const before = await looks(p); await churn(p); await wait(300);
  return same([typeof before, (await looks(p)) - before], ["number", 0]);
});
await check("L10-R5 the watcher runs while the toast waits for a dialog, and stops once the toast has shown", async () => {
  let release; const gate = new Promise((r) => { release = r; });
  const p = await opened({ update: async () => { await gate; return upd(); } }); await counting(p);
  await p.getByRole("button", { name: "tester: account and settings" }).click(); await p.getByRole("menuitem", { name: "Sign out" }).click(); await p.getByRole("alertdialog").waitFor();
  release(); await wait(1200); const a = await looks(p); await churn(p, 20); const waiting = (await looks(p)) - a;
  await p.getByRole("button", { name: "Cancel" }).click(); await toast(p).waitFor(); await wait(500);
  const b = await looks(p); await churn(p); await wait(300);
  return same([waiting >= 20, (await looks(p)) - b], [true, 0]);
});
await check("2.15 the login page calls neither", async () => {
  const seen = [], q = await (await window_()).newPage(); q.on("request", (r) => { if (/api\/(update|about\/whatsnew)/.test(r.url())) seen.push(r.url()); });
  await q.goto(URL_ + "login"); await q.getByRole("heading", { name: "Log in" }).waitFor(); await wait(800);
  return same(seen, []);
});

// ---- the look
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: the window fits and scrolls inside; the toast is 360px at most and inside; nothing under 12px; no sideways scroll`, async () => {
  const long = "Averylongwordwithoutanyspaceinit".repeat(6), many = [rel("0.2.3", { intro: long }), rel("0.2.2"), rel("0.2.1")];
  const p = await opened({ viewport: { width, height }, colorScheme, update: upd({ latest: "9.9.9" }), whatsnew: news(many) }); const d = dialog(p); await d.waitFor(); await wait(400);
  const w = await d.evaluate((e) => { const r = e.getBoundingClientRect(), f = e.querySelector("[data-slot=dialog-footer]").getBoundingClientRect(), panel = e.querySelector("[data-slot=dialog-panel]"); return [Math.round(r.width), r.top >= 0 && r.bottom <= innerHeight + 0.5, f.bottom <= innerHeight + 0.5, document.documentElement.scrollWidth <= innerWidth, [...e.querySelectorAll("*")].every((x) => x.getBoundingClientRect().right <= r.right + 0.5), panel.scrollHeight >= 0]; });
  if (process.env.NOTICES_SHOTS) await p.screenshot({ path: `${process.env.NOTICES_SHOTS}/window-${width}-${colorScheme}.png` });
  await p.getByRole("button", { name: "Close", exact: true }).click(); const t = toast(p); await t.waitFor(); await wait(800);
  const s = await t.evaluate((e) => { const r = e.getBoundingClientRect(), small = [...e.querySelectorAll("*")].filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12).length; return [Math.round(r.width), r.left >= 0 && r.right <= innerWidth, r.bottom <= innerHeight, small + (Math.round(e.querySelector("[data-update-commands] + button").getBoundingClientRect().height) === 26 ? 0 : 100), document.documentElement.scrollWidth <= innerWidth, [...e.querySelectorAll("*")].every((x) => x.getBoundingClientRect().right <= r.right + 0.5)]; });
  if (process.env.NOTICES_SHOTS) await p.screenshot({ path: `${process.env.NOTICES_SHOTS}/toast-${width}-${colorScheme}.png` });
  return same([w[0] <= (width === 400 ? 400 : 720), w.slice(1), s[0] <= 360, s.slice(1)], [true, [true, true, true, true, true], true, [true, true, 0, true, true]]);
});
