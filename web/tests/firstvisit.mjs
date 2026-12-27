// First visit and the rest (stage 10, step 3). The numbers are the lines of the agreed brief (react-stage10-step3-brief.md). Part 1: the sample offer card on the Dashboard (3.1 to 3.6),
// with faked answers of /api/samples on the shared server (Q-X: it has data, so the real answer is "no offer", checked once). The two POSTs the card can send are let through to a fake,
// so nothing is ever added to the shared server. Real build. FIRSTVISIT_SHOTS=<folder> saves pictures.
import { mkdirSync } from "node:fs";
import { URL_, check, noisy, release, same, serveApp, serveBackend, signedIn, window_ } from "./setup.mjs";

const SHOTS = process.env.FIRSTVISIT_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const status = (more = {}) => ({ state: "offered", can_offer: true, will_add: { studio: 4, linkshell: 1, collections: 1, documents: 3 }, present: { studio: 0, linkshell: 0, collections: 0 }, kept: 0, tag: "Sample", ...more });
const OVER = status({ state: "added", can_offer: false });

/** The Dashboard with these answers of GET /api/samples (a function is asked at every call; a number makes the call fail; `gate` holds the answer back). Records the POSTs, answers them itself. */
async function opened({ answer = () => status(), gate, ...options } = {}, query = "") {
  const p = await signedIn(query, options), seen = { gets: 0, posts: [] };
  let now = answer;
  await p.route("**/api/samples", async (r) => {
    seen.gets++; if (gate) await gate;
    const a = await now();
    return typeof a === "number" ? r.fulfill({ status: a, body: "" }) : r.fulfill({ json: a });
  });
  await p.route(/\/api\/samples\/(add|dismiss)$/, (r) => {
    const what = r.request().url().split("/").pop(); seen.posts.push(what);
    now = () => (what === "add" ? OVER : status({ state: "dismissed", can_offer: false }));
    return r.fulfill({ json: what === "add" ? { added: true, ...OVER } : status({ state: "dismissed", can_offer: false }) });
  });
  await p.reload(); await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  return Object.assign(p, { seen, answer: (f) => { now = f; } });
}
const card = (p) => p.getByRole("region", { name: "Sample content" }), question = (p) => p.getByRole("alertdialog", { name: "Add sample content?" });
const toast = (p) => p.locator("[data-slot=toast-popup]");

await check("3.1 the real answer of the shared server (it has data): no card", async () => {
  const p = await signedIn(); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(800);
  const a = await (await p.context().request.get(URL_ + "api/samples")).json();
  return same([a.can_offer, await card(p).count()], [false, 0]);
});
await check("3.1 3.2 can_offer: the card under the intro and before the tiles, today's words, two buttons; not while loading, not when the call failed", () => noisy(async () => {
  let open; const gate = new Promise((r) => { open = r; });
  const p = await opened({ gate }); await wait(700);
  const loading = await card(p).count(); open();
  await card(p).waitFor();
  const c = card(p), words = [await c.getByRole("heading", { level: 2 }).innerText(), await c.locator("p").innerText(), await c.getByRole("button").allInnerTexts()];
  const order = await p.evaluate(() => { const h = document.querySelector("h1"), s = document.querySelector("section[aria-label='Sample content']"), t = document.querySelector("section:not([aria-label='Sample content'])"); return [!!(h.compareDocumentPosition(s) & 4), !!(s.compareDocumentPosition(t) & 4)]; });
  const out = [loading, words, order];
  for (const a of [500, () => status({ can_offer: false })]) { p.answer(() => a); await p.goto(URL_ + "#/trash"); await p.goto(URL_ + "#/"); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(600); out.push(await card(p).count()); }
  return same(out, [0, ["New here? Try some samples", "Add a few example prompts, a project plan and short documents to look around. They work offline, adding them sends nothing anywhere, and you can remove them in one step.", ["Add samples", "No thanks"]], [true, true], 0, 0]);
}));
await check("3.3 Add samples asks first and names what is added; Cancel adds nothing and keeps the card; the focus goes back to the button", async () => {
  const p = await opened(); await card(p).waitFor();
  await card(p).getByRole("button", { name: "Add samples", exact: true }).click();
  await question(p).waitFor();
  const text = await question(p).locator("[data-slot=dialog-description]").innerText(), out = [text.startsWith("This adds 4 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents, all tagged Sample.")];
  await question(p).getByRole("button", { name: "Cancel" }).click(); await question(p).waitFor({ state: "hidden" });
  out.push(p.seen.posts.length, await card(p).count(), await p.evaluate(() => document.activeElement?.textContent));
  return same(out, [true, 0, 1, "Add samples"]);
});
await check("3.3 confirming adds (one POST), says so with Open Studio, and the card goes", async () => {
  const p = await opened(); await card(p).waitFor();
  await card(p).getByRole("button", { name: "Add samples", exact: true }).click(); await question(p).getByRole("button", { name: "Add samples", exact: true }).click();
  await toast(p).getByText("Sample content added.").waitFor(); await card(p).waitFor({ state: "hidden" });
  const action = await toast(p).getByRole("button", { name: "Open Studio" }).count(); await toast(p).getByRole("button", { name: "Open Studio" }).click(); await p.waitForFunction(() => location.hash.startsWith("#/studio"));
  return same([p.seen.posts, action], [["add"], 1]);
});
await check("3.4 No thanks: one POST, no question, the card goes at once and does not come back on the next visit", async () => {
  const p = await opened(); await card(p).waitFor();
  await card(p).getByRole("button", { name: "No thanks" }).click(); await card(p).waitFor({ state: "hidden" });
  const out = [p.seen.posts, await question(p).count(), await toast(p).count()];
  await p.goto(URL_ + "#/trash"); await p.goto(URL_ + "#/"); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(600); out.push(await card(p).count());
  return same(out, [["dismiss"], 0, 0, 0]);
});
await check("3.5 the card asks again each time the Dashboard opens, and not on other pages", async () => {
  const p = await opened(); await card(p).waitFor(); const n = p.seen.gets;
  p.answer(() => status({ can_offer: false }));
  await p.goto(URL_ + "#/trash"); await wait(500); const away = p.seen.gets;
  await p.goto(URL_ + "#/"); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(600);
  return same([away === n, p.seen.gets > away, await card(p).count()], [true, true, 0]);
});
await check("3.6 nothing is added by opening the Dashboard, waiting, or going round the app: no POST", async () => {
  const p = await opened(); await card(p).waitFor(); await wait(1500);
  for (const h of ["#/trash", "#/studio", "#/settings", "#/"]) { await p.goto(URL_ + h); await wait(300); }
  return same(p.seen.posts, []);
});
await check("the card's look: 26px buttons, solid line-strong edge, no sideways scroll; day and night; 1600, 1180 x 560 and 400 wide", async () => {
  const out = [];
  for (const [theme, width, height] of [["light", 1600, 900], ["dark", 1600, 900], ["light", 1180, 560], ["dark", 400, 800], ["light", 400, 800]]) {
    const p = await opened({ viewport: { width, height }, colorScheme: theme }, `?theme=${theme}`); await card(p).waitFor();
    const r = await p.evaluate(() => { const c = document.querySelector("section[aria-label='Sample content']"), s = getComputedStyle(c), b = [...c.querySelectorAll("button")].map((x) => Math.round(x.getBoundingClientRect().height)), sizes = getComputedStyle(c.querySelector("h2")).fontSize;
      return { h: b, edge: (() => { const t = document.createElement("i"); t.style.color = "var(--line-strong)"; document.body.append(t); const w = getComputedStyle(t).color; t.remove(); return s.borderTopColor === w && s.borderTopStyle === "solid"; })(), side: document.documentElement.scrollWidth <= innerWidth, inside: c.getBoundingClientRect().right <= innerWidth, sizes }; });
    out.push([theme, width, r.h, r.edge, r.side, r.inside]);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/card-${theme}-${width}.png`, clip: { x: 0, y: 0, width, height: Math.min(height, 420) } });
    await p.context().close();
  }
  return same(out, [["light", 1600, [26, 26], true, true, true], ["dark", 1600, [26, 26], true, true, true], ["light", 1180, [26, 26], true, true, true], ["dark", 400, [26, 26], true, true, true], ["light", 400, [26, 26], true, true, true]]);
});

// ---- the tab icon (3.7): the real build serves one SVG file at its root, both pages link it, nothing is asked from outside
await check("3.7 the app and the login page link /favicon.svg and it loads as an image (200, svg), from the real build", async () => {
  const p = await signedIn(), out = [];
  out.push(await p.locator('link[rel=icon]').getAttribute("href"), await p.locator('link[rel=icon]').getAttribute("type"));
  const r = await p.context().request.get(URL_ + "favicon.svg"); out.push(r.status(), r.headers()["content-type"], (await r.text()).startsWith("<svg"));
  const q = await (await p.context().newPage()); await q.goto(URL_ + "login"); out.push(await q.locator('link[rel=icon]').getAttribute("href"));
  return same(out, ["/favicon.svg", "image/svg+xml", 200, "image/svg+xml", true, "/favicon.svg"]);
});

// ---- Part 2: the whole first visit on its own empty server (Q-W): sign up, the empty app, the offer, add, look at the samples, remove, the Trash. Every check after the first signs in as the
// owner made by the first one. All ports of 8380 to 8399 belong to other files: it takes over 8390 and 5192 from charts.mjs, which is finished by now.
await release(8390); await release(5192);
await serveBackend(8390, false, false, false, false, true);
await serveApp(8390, 5192);
const EMPTY = "http://127.0.0.1:5192/", OWNER = "koi", OWNER_PW = "long-enough";
const heading = (p, name) => p.getByRole("heading", { level: 2, name });
/** The app, signed in as the owner without the login page (the first check of this part proves that page). */
async function owner(query = "", options = {}) {
  const c = await window_(options), r = await c.request.post(EMPTY + "api/auth/login", { data: { username: OWNER, password: OWNER_PW } });
  if (!r.ok()) throw new Error("owner sign in failed: " + r.status());
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });
  const p = await c.newPage(), posts = [];
  p.on("request", (q) => { if (q.method() === "POST" && q.url().includes("/api/samples")) posts.push(q.url().split("/api/")[1]); });
  await p.goto(EMPTY + query); await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  return Object.assign(p, { posts });
}
const samples = async (p) => (await p.context().request.get(EMPTY + "api/samples")).json();
const mainText = (p) => p.locator("main").innerText();
const at = async (p, hash, ready) => { await p.evaluate((h) => { location.hash = h; }, hash); await ready(p).waitFor(); };

await check("3.9 the first visit: the address leads to Create your account; signing up opens the app on the Dashboard, no window, no toast, nothing added", async () => {
  const c = await window_(), p = await c.newPage(), posts = [];
  p.on("request", (q) => { if (q.method() === "POST") posts.push(new URL(q.url()).pathname); });
  await p.goto(EMPTY); await p.waitForURL(/\/login/); await heading(p, "Create your account").waitFor();
  await p.getByLabel("Username").fill(OWNER); await p.getByLabel("Create password").fill(OWNER_PW); await p.getByLabel("Repeat password").fill(OWNER_PW);
  await p.getByRole("button", { name: "Create account", exact: true }).click(); await p.waitForURL((u) => u.pathname === "/"); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(1200);
  return same([await p.getByRole("heading", { level: 1 }).innerText(), await p.getByRole("dialog").count(), await toast(p).count(), posts, (await samples(p)).state], ["Your Claude Code, at a glance", 0, 0, ["/api/auth/signup"], "offered"]);
});
await check("3.10 3.6 the empty app: every page says what is empty, none shows a failure; nothing is added on the way", async () => {
  const p = await owner(), out = [], want = [
    ["#/", "Sessions today"], ["#/prompts", "0 saved"], ["#/studio", "No Studio prompts yet. Press New prompt to write your first one."], ["#/linkshell", "No projects yet. Press New project to plan your first one."],
    ["#/collections", "Get ready to search your documents"], ["#/gallery", "0 of 0 prompts match"], ["#/lattice", "it has 0 and needs at least 10"], ["#/trash", "The trash is empty."]];
  await card(p).waitFor();
  for (const [h, words] of want) {
    await p.evaluate((x) => { location.hash = x; }, h); await p.locator("main").getByText(words).first().waitFor(); const t = await mainText(p);
    out.push([h, /could not|failed|try again/i.test(t), await p.locator("[role=alert]").count()]);
  }
  return same([out, p.posts, (await samples(p)).state], [want.map(([h]) => [h, false, 0]), [], "offered"]);
});
await check("3.3 3.11 the card's Add samples asks, names what comes, adds, and the card goes; the server holds 4 + 1 + 1 tagged Sample", async () => {
  const p = await owner(); await card(p).waitFor();
  await card(p).getByRole("button", { name: "Add samples", exact: true }).click(); await question(p).waitFor();
  const words = await question(p).locator("[data-slot=dialog-description]").innerText();
  await question(p).getByRole("button", { name: "Add samples", exact: true }).click(); await toast(p).getByText("Sample content added.").waitFor(); await card(p).waitFor({ state: "hidden" });
  const s = await samples(p); await p.reload(); await p.getByRole("heading", { level: 1 }).waitFor(); await wait(800);
  return same([words.startsWith("This adds 4 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents, all tagged Sample."), p.posts, s.state, s.present, await card(p).count()],
    [true, ["samples/add"], "added", { studio: 4, linkshell: 1, collections: 1 }, 0]);
});
await check("3.11 Studio, Linkshell and Collections show the samples tagged Sample; the collection holds three documents; Settings says what was added and offers Remove", async () => {
  const p = await owner(), out = [];
  await at(p, "#/studio", (q) => q.getByText("Summarise with sources").first()); out.push((await mainText(p)).includes("Sample"), await p.getByText(/\b4 of 4\b/).count());
  await at(p, "#/linkshell", (q) => q.getByText("Plan a small website").first()); out.push((await mainText(p)).includes("Sample"), await p.getByText(/\b1 project\b/).count());
  await at(p, "#/collections", (q) => q.getByText("Getting started").first()); const c = await mainText(p); out.push(c.includes("3 documents"), c.includes("Sample"));
  await at(p, "#/settings", (q) => q.getByText("Sample content").first()); await p.getByText("Added: 4 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents.").waitFor(); out.push(await p.getByRole("button", { name: "Remove sample content" }).count());
  return same(out, [true, 1, true, 1, true, true, 1]);
});
await check("3.12 Remove asks and says they go to the Trash; the Trash then holds exactly the six items; the row goes back to Add; no card comes back", async () => {
  const p = await owner("#/settings"); await p.getByRole("button", { name: "Remove sample content" }).click(); const q = p.getByRole("alertdialog", { name: "Remove sample content?" }); await q.waitFor();
  const words = await q.locator("[data-slot=dialog-description]").innerText();
  await q.getByRole("button", { name: "Remove samples", exact: true }).click(); await toast(p).getByText("Moved to the Trash: 4 prompts, 1 project, 1 collection.").waitFor();
  await p.getByRole("button", { name: "Add sample content" }).waitFor();
  const out = [words.includes("to the Trash, where you can restore them for 30 days"), (await samples(p)).state];
  await at(p, "#/trash", (r) => r.getByText("Plan a small website").first()); const t = await mainText(p);
  out.push(["Plan a small website", "Getting started", "Summarise with sources"].every((x) => t.includes(x)), (await (await p.context().request.get(EMPTY + "api/trash/count")).json()));
  await at(p, "#/", (r) => r.getByRole("heading", { level: 1 })); await wait(800); out.push(await card(p).count());
  return same(out, [true, "removed", true, { count: 6 }, 0]);
});
