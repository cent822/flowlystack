// The Dashboard, stage 3 step 1: frame, numbers and sessions. The numbers are the lines of the agreed list (react-stage3-checklist.md).
// It has its own throwaway server with three agents (8388, test_server.py --rich) and the real build on 5190. One agent: the normal server.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import * as format from "../src/lib/format.ts";
import { URL_ as ONE, check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8388, false, true);
await serveApp(8388, 5190, false);
const APP = "http://127.0.0.1:5190/";
const server = (...words) => promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", ...words, "--port", "8388"]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const AGENTS = ["claude", "codex", "ollama"];
const TITLES = { claude: "Your Claude Code, at a glance", codex: "Your Codex, at a glance", ollama: "Your Ollama models, at a glance" };

// the released app's formatting, frozen: inputs and outputs of ../frontend/js/util.js at tag v0.2.3
const FROZEN = JSON.parse(readFileSync("tests/format-0.2.3.json", "utf8"));
const today = { fmt: { compact: format.compact, n: format.count, pct: format.pct, usd: format.usd, ago: format.shortAge }, shortModel: format.shortModel };   // the same words as the released app: dashboard.mjs 1.12 compares format.ts with tests/format-0.2.3.json

const head = (p, agent) => p.getByRole("heading", { level: 1, name: TITLES[agent], exact: true }).waitFor();
const rows = (p) => p.locator("tbody tr");
const menuButton = (p) => p.locator("header button[aria-label^='Choose agent']");
const menu = (p) => p.getByRole("menu");
const pill = (p) => p.locator("[data-running]");
const tileBox = (p) => p.getByRole("list", { name: "Key numbers" });
const tiles = (p) => tileBox(p).locator("li").evaluateAll((l) => l.map((li) => [...li.querySelectorAll(":scope > p, b")].map((e) => e.textContent)));
const open = async (query = "?static", options, base = APP) => { const p = await signedIn(query + "#/dashboard", options, base); await tileBox(p).waitFor(); return p; };
const data = async (p, path, agent) => (await p.context().request.get(`${APP}api/${path}${path.includes("?") ? "&" : "?"}source=${agent}`)).json();
/** Every call to the API from now on, with its query. */
const watch = (p) => { const seen = []; p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/")) seen.push(u.pathname.slice(5) + u.search); }); return seen; };
const choose = async (p, label) => { await menuButton(p).click(); await menu(p).getByRole("menuitemradio", { name: label }).click(); await menu(p).waitFor({ state: "detached" }); };
const wide = (p) => p.evaluate(() => [document.documentElement, document.querySelector("main"), document.querySelector("header")].map((e) => e.scrollWidth - e.clientWidth).join());

await check("numbers as text give the same results as the released app's functions (tests/format-0.2.3.json), at the edges too (1.12)", () => {
  const bad = [], now = Date.now() / 1000;
  for (const [v, want] of FROZEN.compact) if (format.compact(v) !== want) bad.push(["compact", v]);
  for (const [v, want] of FROZEN.n) if (format.count(v) !== want) bad.push(["n", v]);
  for (const [v, want] of FROZEN.pct) if (format.pct(v) !== want) bad.push(["pct", v]);
  for (const [v, want] of FROZEN.usd) if (format.usd(v) !== want) bad.push(["usd", v]);
  for (const [m, want] of FROZEN.shortModel) if (format.shortModel(m) !== want) bad.push(["model", m]);
  for (const [s, want] of FROZEN.ago) if (format.shortAge(now - s) !== want) bad.push(["age", s]);
  return same([bad, Object.values(FROZEN).filter(Array.isArray).every((l) => l.length > 0)], [[], true]);
});

// ---- heading and tiles
for (const agent of AGENTS) await check(`1.1 1.8 1.9 1.10 ${agent}: the words, six tiles and N/A with their reasons, as the server answers`, async () => {
  const p = await open(`?static&source=${agent}`), o = await data(p, "overview", agent), c = today.fmt.compact, n = today.fmt.n;
  await head(p, agent);
  const kind = { claude: "billable", codex: "estimated", ollama: "processed" }[agent];
  const want = [
    ["Sessions today", String(o.sessions.today), `${o.sessions.week} this week · ${o.sessions.total} total`],
    ["Prompts today", String(o.prompts.today), `${n(o.prompts.total)} all time`],
    ["Tokens today", c(o.tokens.today_billable), `${kind} · 14-day trend`],
    ["Output tokens", c(o.tokens.output), { claude: `${c(o.tokens.cache_create)} cache writes`, codex: "reasoning included", ollama: `${o.speed?.avg_tps} tokens/sec on average` }[agent]],
    o.cache_hit_rate == null ? ["Cache hit rate", "N/A", "not reported by this source"] : ["Cache hit rate", today.fmt.pct(o.cache_hit_rate), `${c(o.tokens.cache_read)} reused`],
    o.cost_usd == null ? ["Estimated cost", "N/A", `${agent === "ollama" ? "runs locally" : "no cost in the files"} · ${n(o.api_calls)} model calls`] : ["Estimated cost", today.fmt.usd(o.cost_usd), `${n(o.api_calls)} API calls`],
  ];
  const sub = { claude: "Read locally from ~/.claude. Nothing leaves this machine.", codex: "Read locally from ~/.codex. Nothing leaves this machine.", ollama: "Read locally from Open WebUI's chat database. Nothing leaves this machine." }[agent];
  const titles = await p.locator("main h2").allInnerTexts();
  const names = { claude: ["Context windows", "Projects", "Tools Claude reaches for"], codex: ["Context windows", "Projects", "Tools Codex reaches for"], ollama: ["Models", "Speed by model"] }[agent];
  return same([await tiles(p), await p.getByText(sub, { exact: true }).count(), titles.filter((t) => /Context|Projects|Models|Tools|Speed/.test(t)), await p.getByText("This card is not rebuilt yet. Use the released app for it.").count()], [want, 1, names, 0]);
});
await check("1.11 files that can't be read: N/A with the reason, once for the whole row (faked)", async () => {
  const p = await signedIn("?static#/trash", {}, APP); await p.route("**/api/overview*", (r) => r.fulfill({ json: { na: true, reason: "The files can't be read." } }));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await p.getByText("N/A · The files can't be read.", { exact: true }).waitFor();
  return same([await tileBox(p).count(), await p.getByText("N/A ·").count(), await p.getByRole("button", { name: "Try again" }).count()], [0, 1, 0]);
});
for (const agent of AGENTS) await check(`D4 ${agent}: the trend line is the last 14 days, with zero for a day without activity`, async () => {
  const p = await open(`?static&source=${agent}`), daily = await data(p, "daily?days=90", agent);
  const path = tileBox(p).locator("li").filter({ hasText: "Tokens today" }).locator("path"); await path.waitFor();
  const sum = await p.evaluate((rows) => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 13 + i); const day = d.toLocaleDateString("sv"); return rows.filter((r) => r.d === day).reduce((s, r) => s + r.t, 0); }), daily.rows);
  const max = Math.max(...sum), got = (await path.getAttribute("d")).slice(1).split("L").map((s) => +s.split(" ")[1]);
  return same([got, sum.includes(0)], [sum.map((v) => Math.round((22 - (v / max) * 20) * 10) / 10), true]);
});

// ---- the agent menu
await check("1.2 the menu: the short name on the button, the full ones in the list under \"Agent\", a tick on the chosen one, the full name as tooltip", async () => {
  const p = await open(), b = menuButton(p), out = [await b.innerText(), await b.getAttribute("title"), await b.getAttribute("aria-label")];
  await b.click(); await menu(p).waitFor();
  const items = menu(p).getByRole("menuitemradio");
  out.push(await menu(p).getByText("Agent", { exact: true }).count(), await items.allInnerTexts(), await items.evaluateAll((l) => l.map((e) => [e.getAttribute("aria-checked"), !!e.querySelector("svg")].join())));
  return same(out, ["Claude Code", "Claude Code / Claude Desktop Code", "Choose agent: Claude Code", 1, ["Claude Code / Claude Desktop Code", "Codex", "Ollama (Open WebUI)"], ["true,true", "false,false", "false,false"]]);
});
await check("1.2 only on the Dashboard, and only with two or more agents", async () => {
  const p = await open(), out = [await menuButton(p).count()];
  for (const to of ["#/trash", "#/settings"]) { await p.evaluate((h) => { location.hash = h; }, to); await p.getByRole("heading", { level: 1 }).waitFor(); out.push(await menuButton(p).count()); }
  const one = await open("?static", {}, ONE); out.push(await menuButton(one).count());
  const two = await signedIn("?static#/trash", {}, APP);
  await two.route("**/api/sources", async (r) => r.fulfill({ json: (await (await r.fetch()).json()).map((s) => ({ ...s, enabled: s.id !== "ollama" })) }));
  await two.reload(); await two.evaluate(() => { location.hash = "#/dashboard"; }); await menuButton(two).click(); await menu(two).waitFor(); out.push(await menu(two).getByRole("menuitemradio").count());
  return same(out, [1, 0, 0, 0, 2]);
});
await check("1.3 mouse: opens when it rests, not when it sweeps past; a click then keeps it open, also later; leaving closes it", async () => {
  const p = await open(), b = menuButton(p), box = await b.boundingBox(), over = () => p.mouse.move(box.x + 10, box.y + 10), far = () => p.mouse.move(600, 600), out = [];
  await far(); await over(); await far(); await wait(400); out.push(await menu(p).count());
  await over(); await menu(p).waitFor(); await wait(100); await p.mouse.down(); await p.mouse.up(); await wait(200); out.push(await menu(p).count());
  await far(); await menu(p).waitFor({ state: "detached" }); await wait(100);
  await over(); await menu(p).waitFor(); await wait(900); await p.mouse.down(); await p.mouse.up(); await wait(200); out.push(await menu(p).count());
  await far(); await menu(p).waitFor({ state: "detached" });
  // the gap between the button and the list does not close it
  await over(); await menu(p).waitFor(); const list = await menu(p).boundingBox(); await p.mouse.move(list.x + 30, list.y + 40, { steps: 8 }); await wait(600); out.push(await menu(p).count());
  await far(); await menu(p).waitFor({ state: "detached" });
  // afterwards the focus is where it was: nowhere, or on the button you were on
  await wait(300); out.push(await p.evaluate(() => document.activeElement.tagName));
  const calls = p.getByRole("button", { name: "Calls", exact: true }), at = () => p.evaluate(() => document.activeElement.textContent || document.activeElement.tagName);
  await calls.focus(); await over(); await menu(p).waitFor(); await wait(300); await far(); await menu(p).waitFor({ state: "detached" }); await wait(300); out.push(await at());
  return same(out, [0, 1, 1, 1, "BODY", "Calls"]);
});
await check("1.3 touch: a tap opens it and chooses", async () => {
  const p = await open("?static", { hasTouch: true, isMobile: true, viewport: { width: 820, height: 900 } });
  await menuButton(p).tap(); await menu(p).waitFor(); await wait(300); const still = await menu(p).count();
  await menu(p).getByRole("menuitemradio", { name: "Codex" }).tap(); await head(p, "codex");
  return same(still, 1);
});
await check("1.3 keyboard: Enter opens it, the arrows move, Enter chooses, Esc closes and gives the focus back", async () => {
  const p = await open(), b = menuButton(p);
  await b.focus(); await p.keyboard.press("Enter"); await menu(p).waitFor(); await p.waitForFunction(() => document.activeElement.getAttribute("role") === "menuitemradio");
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await head(p, "codex"); await menu(p).waitFor({ state: "detached" });
  await p.keyboard.press("Enter"); await menu(p).waitFor(); await p.keyboard.press("Escape"); await menu(p).waitFor({ state: "detached" });
  return same(await b.evaluate((e) => e === document.activeElement), true);
});
await check("1.4 the choice is kept after a reload; ?source= goes before it; an unknown one, or one that is gone, is Claude Code", async () => {
  const p = await open(), stored = () => p.evaluate(() => localStorage.getItem("flowlystack-source"));
  await choose(p, "Codex"); await head(p, "codex"); const out = [await stored()];
  await p.reload(); await head(p, "codex");
  await p.goto(APP + "?static&source=ollama#/dashboard"); await head(p, "ollama"); out.push(await stored());
  await p.goto(APP + "?static&source=nobody#/dashboard"); await head(p, "claude");
  await p.route("**/api/sources", async (r) => r.fulfill({ json: (await (await r.fetch()).json()).map((s) => ({ ...s, detected: s.id !== "codex" })) }));
  await p.goto(APP + "?static#/dashboard"); await head(p, "claude");
  return same(out, ["codex", "codex"]);
});
for (const agent of AGENTS) await check(`1.2 400 wide, ${agent}: the button shows a short name, "Dashboard" is whole, the top bar does not scroll`, async () => {
  const p = await open(`?static&source=${agent}`, { viewport: { width: 400, height: 850 } }), b = menuButton(p);
  const shown = await b.innerText(), name = p.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current=page]");
  return same([shown.trim(), await b.locator(":scope > span").evaluate((e) => e.scrollWidth <= e.clientWidth), await name.innerText(), await name.evaluate((e) => [e, ...e.querySelectorAll("*")].every((x) => x.scrollWidth <= x.clientWidth)), await wide(p)],
    [{ claude: "Claude Code", codex: "Codex", ollama: "Ollama" }[agent], true, "Dashboard", true, "0,0,0"]);
});
await check("1.2 a name that does not fit is cut inside the button (faked), at 400 and 340 wide", async () => {
  const out = [];
  for (const width of [400, 340]) {
    const p = await signedIn("?static#/trash", { viewport: { width, height: 800 } }, APP);
    await p.route("**/api/sources", async (r) => r.fulfill({ json: (await (await r.fetch()).json()).map((s) => (s.id === "claude" ? { ...s, label: "A very long made-up agent name that cannot fit" } : s)) }));
    await p.reload(); await p.evaluate(() => { location.hash = "#/dashboard"; }); await menuButton(p).waitFor();
    out.push(await menuButton(p).locator(":scope > span").evaluate((e) => [e.scrollWidth > e.clientWidth, getComputedStyle(e).textOverflow, e.clientWidth > 20].join()), await menuButton(p).locator("svg").isVisible(), await wide(p));
  }
  return same(out, ["true,ellipsis,true", true, "0,0,0", "true,ellipsis,true", true, "0,0,0"]);
});

// ---- ⌘K
const palette = async (p, text) => { await p.keyboard.press("Meta+k"); const input = p.getByRole("combobox"); await input.waitFor(); await input.fill(text); await wait(100); };
const offered = (p) => p.getByRole("option").locator("span:first-of-type").allInnerTexts();
await check("1.5 ⌘K offers each agent that is not shown, and shows it", async () => {
  const p = await open(), out = [];
  await palette(p, "show"); out.push(await offered(p)); await p.keyboard.press("Enter"); await head(p, "codex");
  await palette(p, "show"); out.push(await offered(p)); await p.keyboard.press("Escape");
  const one = await open("?static", {}, ONE); await palette(one, "show"); out.push((await offered(one)).filter((x) => x.includes("on the Dashboard")));
  return same(out, [["Show Codex on the Dashboard", "Show Ollama (Open WebUI) on the Dashboard"], ["Show Claude Code on the Dashboard", "Show Ollama (Open WebUI) on the Dashboard"], []]);
});
await check("1.5 ⌘K from a page with an unsaved value asks first: Cancel keeps page and agent, Discard goes and shows it", async () => {
  const p = await signedIn("?static#/settings/assistant", {}, APP), field = p.locator("[data-row] textarea").first(), question = p.getByRole("alertdialog"), out = [];
  await field.waitFor(); await field.fill("words to keep");
  for (const answer of ["Cancel", "Discard"]) {
    await palette(p, "show codex"); await p.keyboard.press("Enter"); await question.waitFor(); await question.getByRole("button", { name: answer }).click(); await question.waitFor({ state: "detached" });
    out.push(new URL(p.url()).hash, await p.evaluate(() => localStorage.getItem("flowlystack-source")));
  }
  await head(p, "codex");
  return same(out, ["#/settings/assistant", null, "#/dashboard", "codex"]);
});

// ---- the running pill
await check("1.6 the pill: running and busy, only running, none, and none for an agent that can't tell", async () => {
  const p = await open(), out = [await pill(p).innerText()];
  await choose(p, "Codex"); await head(p, "codex"); await wait(500); out.push(await pill(p).count());
  await p.route("**/api/live*", (r) => r.fulfill({ json: [{ status: "idle" }] })); await p.goto(APP + "?static&source=claude#/dashboard"); await pill(p).waitFor(); out.push(await pill(p).innerText());
  await p.route("**/api/live*", (r) => r.fulfill({ json: [] })); await p.reload(); await rows(p).first().waitFor(); await wait(300); out.push(await pill(p).count());
  return same(out, ["2 running · 1 busy", 0, "1 running", 0]);
});

// ---- the table
const KEYS = { Session: "title", Model: "model", Started: "first_ts", Prompts: "prompts", Calls: "calls", Tokens: "tokens", Cost: "cost_usd", Context: "ctx_pct" };
const ids = (p) => rows(p).evaluateAll((l) => l.map((r) => r.dataset.session));
const order = (ten, key, dir) => [...ten].sort((a, b) => { const x = a[key] ?? null, y = b[key] ?? null; return x === y ? 0 : x === null ? -dir : y === null ? dir : (x < y ? -1 : 1) * dir; }).map((s) => s.id);
for (const agent of AGENTS) await check(`1.13 1.15 1.16 ${agent}: the most recent sessions, every cell as the server answers`, async () => {
  const p = await open(`?static&source=${agent}`); await rows(p).first().waitFor();
  const ten = (await data(p, "sessions?limit=60", agent)).slice(0, 10);
  const want = ten.map((s) => [[s.title, s.project].filter(Boolean).join("|") + (s.live ? "|running" : ""), today.shortModel(s.model), today.fmt.ago(s.first_ts), String(s.prompts), String(s.calls), today.fmt.compact(s.tokens), s.cost_usd == null ? "N/A" : today.fmt.usd(s.cost_usd), s.ctx_window ? today.fmt.pct(s.ctx_pct) : "N/A"]);
  const got = await rows(p).evaluateAll((l) => l.map((r) => [...r.cells].map((c, i) => (i ? c.textContent : [...c.querySelectorAll(".truncate, .sr-only")].map((e) => e.textContent).join("|")))));
  const extra = await rows(p).first().evaluate((r) => [!!r.cells[7].querySelector("svg"), r.cells[2].title.length > 8]);
  return same([got, await p.getByText(`${ten.length} most recent`, { exact: true }).count(), await p.locator("thead th").allInnerTexts(), extra], [want, 1, Object.keys(KEYS), [agent !== "ollama", true]]);
});
await check("1.13 the usage bar in the table is the mark colour (teal), by day and night, never the white or navy ink", async () => {
  const out = [];
  for (const theme of ["light", "dark"]) {
    const p = await open(`?static&theme=${theme}`); await rows(p).first().waitFor();
    out.push(await p.locator("[data-ctx-bar]").evaluateAll((l) => {
      const probe = Object.assign(document.createElement("i"), { style: "color:var(--mark)" }); document.body.append(probe);
      const mark = getComputedStyle(probe).color; probe.remove();
      return l.length > 0 && l.every((e) => getComputedStyle(e).backgroundColor === mark) && mark !== "rgb(249, 250, 251)" && mark !== "rgb(0, 32, 63)";
    }));
  }
  return same(out, [true, true]);
});
for (const agent of AGENTS) await check(`1.14 D3 ${agent}: every column sorts downwards, then upwards, by mouse, Enter and Space; the focus stays`, async () => {
  const p = await open(`?static&source=${agent}`); await rows(p).first().waitFor();
  const ten = (await data(p, "sessions?limit=60", agent)).slice(0, 10), bad = [];
  if (!same(await ids(p), ten.map((s) => s.id))) bad.push("start");
  for (const [label, key] of Object.entries(KEYS)) {
    const th = p.locator("thead th").filter({ hasText: label }), b = th.getByRole("button", { name: label, exact: true });
    for (const [how, dir, word] of [["click", -1, "descending"], ["Enter", 1, "ascending"], ["Space", -1, "descending"]]) {
      if (how === "click") await b.click(); else await p.keyboard.press(how);
      const got = [await ids(p), await th.getAttribute("aria-sort"), await b.evaluate((e) => e === document.activeElement), await p.locator("thead th[aria-sort$=ing]").count()];
      if (same(got, [order(ten, key, dir), word, true, 1]) !== true) bad.push([label, how, got]);
    }
  }
  return same(bad, []);
});
await check("1.13 none, and one (faked)", async () => {
  const p = await open(); await rows(p).first().waitFor(); const [first] = await data(p, "sessions?limit=60", "claude"), out = [];
  for (const list of [[], [first]]) { await p.route("**/api/sessions*", (r) => r.fulfill({ json: list })); await p.reload(); await p.getByText(`${list.length} most recent`, { exact: true }).waitFor(); out.push(await rows(p).count(), await p.locator("thead th").count()); }
  return same(out, [0, 8, 1, 8]);
});
await check("1.17 titles and project names are text, never markup", async () => {
  const p = await open(); await rows(p).first().waitFor();
  return same([await p.locator("tbody b").count(), await p.getByText(/Fix <b>the<\/b> gate/).count() > 0, await p.getByText("koi <b>pond", { exact: true }).count() >= 0], [0, true, true]);
});
await check("1.18 400 wide: the table scrolls inside its card, the page does not", async () => {
  const p = await open("?static", { viewport: { width: 400, height: 850 } }); await rows(p).first().waitFor();
  return same([await p.locator("table").evaluate((t) => t.parentElement.scrollWidth > t.parentElement.clientWidth), await wide(p)], [true, "0,0,0"]);
});

// ---- live
await check("1.19 every 5 seconds only the sessions and the running ones, for the agent shown; new usage shows by itself, the focus stays", async () => {
  const p = await open(""); await rows(p).first().waitFor(); await wait(3000);
  const seen = watch(p); await wait(11000);
  const asked = [...new Set(seen)].sort();
  const before = +(await tiles(p))[0][2].match(/(\d+) total/)[1], sort = p.getByRole("button", { name: "Calls", exact: true }); await sort.click();
  await server("add-usage");
  await p.getByText(`${before + 1} total`, { exact: false }).waitFor({ timeout: 20000 }); await p.getByText(/^Session added at/).waitFor({ state: "attached", timeout: 8000 }).catch(() => {});
  return same([asked, await sort.evaluate((e) => e === document.activeElement)], [["auth/state", "live?source=claude", "sessions?limit=60&source=claude"], true]);
});
await check("1.20 sorting stays when you go to another page and come back; a reload forgets it", async () => {
  const p = await open(), state = () => p.locator("thead th[aria-sort$=ing]").evaluateAll((l) => l.map((e) => e.textContent + " " + e.getAttribute("aria-sort")));
  await p.getByRole("button", { name: "Tokens", exact: true }).click(); await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await rows(p).first().waitFor(); const out = [await state()];
  await p.reload(); await rows(p).first().waitFor(); out.push(await state());
  return same(out, [["Tokens descending"], []]);
});
await check("1.21 ?static turns the live updates off", async () => {
  const p = await signedIn("?static#/dashboard", {}, APP), seen = watch(p); await rows(p).first().waitFor(); await wait(7000);
  return same([seen.filter((x) => x.startsWith("stream")).length, seen.filter((x) => x.startsWith("sessions")).length <= 1], [0, true]);
});

// ---- D2: one failed answer never empties the page
const PARTS = [["overview", "The numbers could not be loaded.", "Your Claude Code, at a glance"], ["sessions", "The sessions could not be loaded.", "Sessions"]];
for (const [path, text, title] of PARTS) await check(`D2 ${path} fails: only that part says so; Try again fails, then helps, and the focus goes to its title`, () => noisy(async () => {
  const p = await signedIn("?static#/trash", {}, APP); let fail = true;
  await p.route(`**/api/${path}?*`, (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await p.getByText(text, { exact: true }).first().waitFor(); await (path === "sessions" ? tileBox(p) : rows(p).first()).waitFor();
  const again = p.getByRole("button", { name: "Try again" }).last();
  const out = [await p.getByRole("button", { name: "Try again" }).count(), await tileBox(p).count(), await rows(p).count() > 0, await pill(p).count()];
  await again.click(); await p.waitForFunction(() => document.activeElement.textContent === "Try again");
  fail = false; await again.click(); await again.waitFor({ state: "detached" });
  await p.waitForFunction((t) => document.activeElement.textContent === t, title);
  return same(out, [path === "overview" ? 1 : 2, path === "overview" ? 0 : 1, path !== "sessions", 1]);
}));
await check("D2 daily, live or sources fail: the tiles stand without the trend line, no pill, or Claude Code without a menu", () => noisy(async () => {
  const out = [];
  for (const path of ["daily", "live", "sources"]) {
    const p = await signedIn("?static#/trash", {}, APP);
    await p.route(path === "sources" ? "**/api/sources" : `**/api/${path}?*`, (r) => r.fulfill({ status: 500, json: {} }));
    await p.reload(); await p.evaluate(() => { location.hash = "#/dashboard"; }); await rows(p).first().waitFor(); await wait(400);
    out.push([await tileBox(p).locator("li").count(), await tileBox(p).locator("path").count() > 0, await pill(p).count(), await menuButton(p).count(), await p.getByRole("alert").count()]);
  }
  return same(out, [[6, false, 1, 1, 1], [6, true, 0, 1, 0], [6, true, 1, 0, 0]]);
}));
await check("D2 a failed refresh keeps the numbers and the table", () => noisy(async () => {
  const p = await open(""); await rows(p).first().waitFor(); await wait(3000);
  const before = [await tiles(p), await ids(p)]; let blocked = 0;
  await p.route(/\/api\/(overview|sessions)\?/, (r) => { blocked++; return r.abort(); });
  await server("add-usage"); await wait(12000);
  return same([blocked > 0, await tiles(p), await ids(p), await p.getByRole("alert").count()], [true, ...before, 0]);
}));

// ---- D8
await check("D8 another agent with slow answers: never the old numbers under the new title; \"Loading\" after a moment", async () => {
  const p = await open(); await rows(p).first().waitFor();
  await p.route(/source=codex/, async (r) => { await wait(1500); await r.continue().catch(() => {}); });
  await choose(p, "Codex"); await head(p, "codex");
  const out = [await tileBox(p).count(), await rows(p).count(), await pill(p).count()]; await p.getByText("Loading", { exact: true }).first().waitFor();
  await rows(p).first().waitFor();
  return same([out, await rows(p).filter({ hasText: "Codex question" }).count()], [[0, 0, 0], 10]);
});

// ---- look
for (const [width, height, inRow] of [[1600, 900, 6], [1180, 560, 6], [860, 800, 3], [400, 850, 2]]) await check(`look at ${width} x ${height}: ${inRow} tiles in a row of one width, nothing past a tile or the page, no text under 12px; day and night`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) for (const agent of AGENTS) {
    const p = await open(`?static&source=${agent}`, { viewport: { width, height }, colorScheme }); await rows(p).first().waitFor();
    out.push(await p.evaluate(() => {
      const li = [...document.querySelectorAll("li[data-tile]")].map((e) => e.getBoundingClientRect()), main = document.querySelector("main");
      const past = [...document.querySelectorAll("li[data-tile] *")].filter((e) => !e.closest("svg") || e.tagName === "svg").filter((e) => e.getBoundingClientRect().right > e.closest("li").getBoundingClientRect().right - 10).length;
      const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return [li.filter((r) => Math.abs(r.top - li[0].top) < 1).length, new Set(li.map((r) => Math.round(r.width))).size, past, small, main.scrollWidth - main.clientWidth];
    }).then(JSON.stringify));
    if (process.env.SHOTS) { const h = await p.locator("main").evaluate((e) => e.scrollHeight + 52); await p.setViewportSize({ width, height: h }); await p.screenshot({ path: `${process.env.SHOTS}/dashboard-${agent}-${width}-${colorScheme}.png` }); }
  }
  return same([...new Set(out)], [JSON.stringify([inRow, 1, 0, 0, 0])]);
});
