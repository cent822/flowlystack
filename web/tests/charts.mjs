// The Dashboard, stage 3 step 3: the other charts. The numbers are the lines of the agreed list (react-stage3-checklist.md).
// Its own throwaway server (8390, test_server.py --rich) and the real build on 5192.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as format from "../src/lib/format.ts";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8390, false, true);
await serveApp(8390, 5192, false);
const APP = "http://127.0.0.1:5192/";
const AGENTS = ["claude", "codex", "ollama"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const today = { fmt: { compact: format.compact, n: format.count, pct: format.pct, usd: format.usd, ago: format.shortAge }, shortModel: format.shortModel };   // the same words as the released app: dashboard.mjs 1.12 compares format.ts with tests/format-0.2.3.json
const c = today.fmt.compact, n = today.fmt.n, name = today.shortModel;

const card = (p, title) => p.locator("main section").filter({ has: p.getByRole("heading", { level: 2, name: title, exact: true }) });
const daily = (p) => card(p, "Tokens per day");
const plot = (p) => daily(p).locator("[data-daily]");
const legend = (p) => daily(p).locator("[data-legend] li").evaluateAll((l) => l.map((e) => [e.textContent, getComputedStyle(e.firstChild).backgroundColor]));
// one line per model with use in the range: its name, the days it has use, its colour
const bars = (p) => plot(p).locator("[data-line]").evaluateAll((l) => l.map((e) => [e.dataset.days, e.dataset.line, getComputedStyle(e).stroke]));
const lines = (p) => p.locator("[data-chart-tip] p").allInnerTexts();
const tips = (p) => p.locator("[data-chart-tip]").count();
const range = (p, days) => daily(p).getByRole("button", { name: `${days}d`, exact: true }).click();
const table = (p) => daily(p).getByRole("button", { name: "Table", exact: true }).click();
const calendar = (p) => card(p, "Activity calendar"), hours = (p) => card(p, "When you work");
const listNames = { claude: ["Projects", "Tools Claude reaches for"], codex: ["Projects", "Tools Codex reaches for"], ollama: ["Models", "Speed by model"] };
const rowsOf = (p, title) => card(p, title).locator("[data-row-bar]").evaluateAll((l) => l.map((e) => [e.querySelector("[data-name]").textContent, e.querySelector("[data-value]").textContent]));
const data = async (p, path, agent = "claude") => (await p.context().request.get(`${APP}api/${path}${path.includes("?") ? "&" : "?"}source=${agent}`)).json();
const ready = async (p) => { await plot(p).locator("svg").waitFor(); await calendar(p).locator("[data-cell]").first().waitFor(); await p.locator("[data-row-bar]").nth(1).waitFor(); };
const open = async (query = "?static", options) => { const p = await signedIn(query + "#/dashboard", options, APP); await ready(p); return p; };
/** A scroll takes a tooltip away, so scroll first, then hover. */
const hover = async (locator) => { await locator.scrollIntoViewIfNeeded(); await wait(150); await locator.hover(); };
/** The page with a changed answer: signed in elsewhere first, so the route is there before the Dashboard asks. */
const faked = async (routes, query = "?static", options) => {
  const p = await signedIn(query + "#/trash", options, APP);
  for (const [path, answer] of Object.entries(routes)) await p.route(`**/api/${path}?*`, (r) => (typeof answer === "number" ? r.fulfill({ status: answer, json: {} }) : r.fulfill({ json: answer })));
  await p.evaluate(() => { location.hash = "#/dashboard"; });
  return p;
};
const key = (d) => d.toLocaleDateString("sv");   // the local day, as the server writes it
const back = (days) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - days); return d; };
const long = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

for (const agent of AGENTS) await check(`3.1 3.4 D5 ${agent}: each range has the days of the server's answer; six colours at most, then "Other"; a model keeps its colour`, async () => {
  const p = await open(`?static&source=${agent}`), d = await data(p, "daily?days=90", agent);
  const total = {}; for (const r of d.rows) total[r.model] = (total[r.model] ?? 0) + r.t;
  const six = Object.keys(total).sort((a, b) => total[b] - total[a]).slice(0, 6).sort(), others = Object.keys(total).length > 6;
  const keys = await legend(p), colour = {}, out = [same(keys.map((k) => k[0]), [...six.map(name), ...(others ? ["Other"] : [])]), new Set(keys.map((k) => k[1])).size === keys.length];
  if (agent === "claude") out.push(others);
  for (const days of [14, 30, 90]) {
    await range(p, days);
    const from = key(back(days - 1)), want = [...new Set(d.rows.filter((r) => r.d >= from && r.t > 0).map((r) => r.d))].sort(), got = await bars(p);
    out.push(same([...new Set(got.flatMap((g) => g[0].split(" ")))].sort(), want));
    for (const [, part, stroke] of got) if ((colour[part] ??= stroke) !== stroke) out.push(["colour moved", part]);
  }
  return same([...new Set(out)], [true]);
});
await check("3.2 3.1 the table: newest first, only days with use, every model in its own column; the range works and the chart comes back", async () => {
  const p = await open(), d = await data(p, "daily?days=90"), models = [...new Set(d.rows.map((r) => r.model))].sort(), out = [];
  await table(p);
  for (const days of [14, 90]) {
    await range(p, days);
    const from = key(back(days - 1)), dates = [...new Set(d.rows.filter((r) => r.d >= from && r.t > 0).map((r) => r.d))].sort().reverse();
    out.push(same(await daily(p).locator("th").allInnerTexts(), ["Day", ...models.map(name)]));
    out.push(same(await daily(p).locator("tr[data-day]").evaluateAll((l) => l.map((e) => [e.dataset.day, ...[...e.cells].slice(1).map((x) => x.textContent)])),
      dates.map((day) => [day, ...models.map((m) => n(d.rows.find((r) => r.d === day && r.model === m)?.t ?? 0))])));
  }
  out.push(await daily(p).getByRole("button", { name: "Table" }).getAttribute("aria-pressed") === "true", await plot(p).count() === 0, await daily(p).locator("[data-legend]").count() === 0);
  await table(p); out.push(await plot(p).locator("svg").count() === 1);
  return same([...new Set(out)], [true]);
});
await check("1.20 range and Table stay over another page and another agent; a reload forgets them", async () => {
  const p = await open(), state = async () => [await daily(p).locator("[aria-pressed=true]").allInnerTexts()];
  await range(p, 90); await table(p);
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await daily(p).locator("tr[data-day]").first().waitFor();
  const out = [await state()];
  await p.reload(); await ready(p); out.push(await state());
  return same(out, [[["90d", "Table"]], [["30d"]]]);
});
await check("3.3 D10 nothing to show: one sentence in each card, and no chart (faked)", async () => {
  const p = await faked({ daily: { rows: [], sessions: {} }, heatmap: { cells: [], days: [] }, projects: [], tools: [] });
  await daily(p).getByText("No activity in the last 30 days", { exact: true }).waitFor();
  await range(p, 14); await daily(p).getByText("No activity in the last 14 days", { exact: true }).waitFor();
  const out = [];
  for (const title of ["Activity calendar", "When you work", ...listNames.claude]) out.push(await card(p, title).getByText("No activity yet", { exact: true }).count());
  return same([out, await p.locator("[data-daily], [data-i], [data-row-bar]").count()], [[1, 1, 1, 1], 0]);
});
await check("D2 N/A with its reason in each card, and no Try again (faked)", async () => {
  const na = (reason) => ({ na: true, reason }), p = await faked({ daily: na("one"), heatmap: na("two"), projects: na("three"), tools: na("four") });
  await card(p, "Projects").getByText("N/A · three").waitFor();
  const out = [];
  for (const [title, reason] of [["Tokens per day", "one"], ["Activity calendar", "two"], ["When you work", "two"], ["Projects", "three"], ["Tools Claude reaches for", "four"]]) out.push(await card(p, title).getByText(`N/A · ${reason}`, { exact: true }).count());
  return same([out, await p.getByRole("button", { name: "Try again" }).count()], [[1, 1, 1, 1, 1], 0]);
});
for (const [path, titles] of [["daily", ["Tokens per day"]], ["heatmap", ["Activity calendar", "When you work"]], ["projects", ["Projects"]], ["tools", ["Tools Claude reaches for"]]]) await check(`D2 ${path} fails: only ${titles.join(" and ")} say so; Try again helps`, () => noisy(async () => {
  const p = await signedIn("?static#/trash", {}, APP); let fail = true;
  await p.route(`**/api/${path}?*`, (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await p.getByRole("button", { name: "Try again" }).first().waitFor(); await p.locator("tbody tr").first().waitFor(); await wait(500);
  const out = [];
  for (const title of titles) out.push(await card(p, title).getByRole("button", { name: "Try again" }).count());
  out.push(await p.getByRole("button", { name: "Try again" }).count());
  fail = false; await p.getByRole("button", { name: "Try again" }).first().click(); await ready(p);
  await p.waitForFunction((t) => document.activeElement.textContent === t, titles[0]);
  return same([out, await p.getByRole("button", { name: "Try again" }).count()], [[...titles.map(() => 1), titles.length], 0]);
}));
for (const agent of AGENTS) await check(`3.5 3.6 ${agent}: the calendar (26 weeks, Monday first) and the hours, each cell with its step, as the server answers`, async () => {
  const p = await open(`?static&source=${agent}`), d = await data(p, "heatmap", agent), by = new Map(d.days.map((x) => [x.d, x])), most = Math.max(...d.days.map((x) => x.n));
  const monday = (new Date().getDay() + 6) % 7, count = 25 * 7 + monday + 1;
  const want = Array.from({ length: count }, (_, i) => { const day = key(back(count - 1 - i)), v = by.get(day); return [day, String(v?.n ? Math.min(4, 1 + Math.floor((v.n / most) * 3.999)) : 0), String(i % 7 + 2), String(Math.floor(i / 7) + 2)]; });
  const got = await calendar(p).locator("[data-cell]").evaluateAll((l) => l.map((e) => [e.dataset.cell, e.dataset.level, e.style.gridRowStart, e.style.gridColumnStart]));
  const top = Math.max(...d.cells.map((x) => x.n)), days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const wantHours = days.flatMap((day, row) => Array.from({ length: 24 }, (_, hr) => { const v = d.cells.find((x) => (x.dow + 6) % 7 === row && x.hr === hr); return [`${day}-${hr}`, String(v?.n ? 1 + Math.min(4, Math.floor(Math.sqrt(v.n / top) * 4.999)) : 0)]; }));
  return same([got, await hours(p).locator("[data-cell]").evaluateAll((l) => l.map((e) => [e.dataset.cell, e.dataset.level]))], [want, wantHours]);
});
for (const agent of AGENTS) await check(`3.7 3.8 3.9 D1 ${agent}: the eight largest with their numbers, the words of the agent, a tooltip without a cost where there is none`, async () => {
  const p = await open(`?static&source=${agent}`), projects = await data(p, "projects", agent), tools = await data(p, "tools", agent), [first, second] = listNames[agent];
  const clean = (t) => t.replace(/^mcp__/, "").replace(/__/g, " · ");
  const out = [same(await rowsOf(p, first), projects.slice(0, 8).map((x) => [x.project, c(x.tokens)])), same(await rowsOf(p, second), tools.slice(0, 8).map((x) => [clean(x.name), n(x.n)]))];
  out.push(await card(p, first).getByText("tokens used", { exact: true }).count() === 1, await card(p, second).getByText(agent === "ollama" ? "tokens per second" : "calls, all time", { exact: true }).count() === 1);
  const sub = { claude: "Input + output + cache writes, by model. Cache reads excluded.", codex: "Fresh input + output (reasoning included), by model. Cached input excluded.", ollama: "Prompt + generated tokens, by model." }[agent];
  out.push(await daily(p).getByText(sub, { exact: true }).count() === 1);
  const x = projects[0];
  await hover(card(p, first).locator("[data-row-bar]").first());
  out.push(same(await lines(p), [x.project, `${c(x.tokens)} tokens`, `${x.sessions} session${x.sessions === 1 ? "" : "s"}${x.cost == null ? "" : ` · ${today.fmt.usd(x.cost)}`}`]));
  await hover(card(p, second).locator("[data-row-bar]").first());
  out.push(same(await lines(p), [clean(tools[0].name), `${n(tools[0].n)} ${agent === "ollama" ? "tokens/sec" : "calls"}`]));
  return same([...new Set(out)], [true]);
});
await check("3.7 a long name is cut with \"…\" inside its card and whole in its tooltip; a name from a file is text", async () => {
  const long_ = "a-made-up-project-with-a-name-far-too-long-to-fit-beside-its-bar-<b>bold</b>";
  const p = await faked({ projects: [{ project: long_, sessions: 1, tokens: 5, cost: 1 }] });
  const e = card(p, "Projects").locator("[data-name]"); await e.waitFor(); await hover(e);
  return same([await e.evaluate((x) => [x.scrollWidth > x.clientWidth, getComputedStyle(x).textOverflow, x.querySelectorAll("b").length]), (await lines(p))[0]], [[true, "ellipsis", 0], long_]);
});
await check("C4 D9 Tokens per day: one Tab stop; left, right, Home, End; the mouse shows the same; Esc closes and leaves", async () => {
  const p = await open(), d = await data(p, "daily?days=90"), out = [];
  const want = (ago) => { const day = key(back(ago)), rows = d.rows.filter((r) => r.d === day && r.t > 0).sort((a, b) => a.model.localeCompare(b.model)), s = d.sessions[day];
    return [long(back(ago)), ...rows.map((r) => `${name(r.model)}: ${c(r.t)}`), `Total: ${c(rows.reduce((a, r) => a + r.t, 0))}`, ...(s ? [`New sessions: ${s}`] : [])]; };
  await daily(p).getByRole("button", { name: "Table" }).focus(); await p.keyboard.press("Tab");
  out.push(await plot(p).evaluate((e) => e === document.activeElement), same(await lines(p), want(0)));
  for (const [press, ago] of [["ArrowLeft", 1], ["ArrowLeft", 2], ["ArrowRight", 1], ["Home", 29], ["End", 0]]) { await p.keyboard.press(press); out.push(same(await lines(p), want(ago))); }
  await p.keyboard.press("Escape"); out.push(await tips(p) === 0, await plot(p).evaluate((e) => e !== document.activeElement));
  const box = await plot(p).locator("svg").boundingBox(); await p.mouse.move(box.x + box.width - 8, box.y + 100);
  out.push(same(await lines(p), want(0)));
  await p.mouse.move(2, 2); out.push(await tips(p) === 0);
  return same([...new Set(out)], [true]);
});
await check("3.1 the look: smooth stacked areas, a solid crosshair with a dot per model on the marked day, the newest day at the right edge, no glow, nothing dashed", async () => {
  const p = await open("?static"), out = [];
  for (const days of [14, 30, 90]) {
    await range(p, days); await wait(150);
    const s = await plot(p).evaluate((e) => {
      const svg = e.querySelector("svg"), lines = [...svg.querySelectorAll("[data-line]")], areas = svg.querySelectorAll("[data-area]");
      const top = (path) => Math.min(...path.getAttribute("d").match(/[-\d.]+(?=[,\s]|$)/g).filter((_, i) => i % 2).map(Number));
      return { same: lines.length === areas.length && lines.length > 0, glow: [...svg.querySelectorAll("*")].some((n) => n.getAttribute("filter") || getComputedStyle(n).filter !== "none"),
        dashed: [...svg.querySelectorAll("*")].some((n) => getComputedStyle(n).strokeDasharray !== "none"), curved: lines.every((l) => /C/.test(l.getAttribute("d"))), top: top(lines.at(-1)) };
    });
    out.push(s.same, !s.glow, !s.dashed, s.curved);
  }
  await range(p, 30); await plot(p).scrollIntoViewIfNeeded(); await wait(150);
  const box = await plot(p).locator("svg").boundingBox(); await p.mouse.move(box.x + box.width - 8, box.y + 100); await wait(200);
  const m = await plot(p).evaluate((e) => {
    const svg = e.querySelector("svg"), mark = svg.querySelector("[data-mark]"), r = svg.getBoundingClientRect(), x = +mark.getAttribute("x1");
    return { shown: getComputedStyle(mark).display !== "none", edge: Math.abs(x - (r.width - 10)) < 1.5, dots: svg.querySelectorAll("[data-dots] circle").length, solid: getComputedStyle(mark).strokeDasharray === "none" };
  });
  out.push(m.shown, m.edge, m.solid, m.dots >= 1);
  await p.mouse.move(2, 2); await wait(200);
  out.push(await plot(p).locator("[data-dots] circle").count() === 0);
  return same([...new Set(out)], [true]);
});
await check("C4 D9 the calendar, the hours and both lists: one Tab stop each, the arrows of each", async () => {
  const p = await open(), d = await data(p, "heatmap"), projects = await data(p, "projects"), out = [], head = async () => (await lines(p))[0];
  const chart = (title) => card(p, title).locator("[role=group]");
  await chart("Activity calendar").focus(); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Tab"); out.push(await head());
  for (const press of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowDown"]) { await p.keyboard.press(press); out.push(await head()); }
  const v = d.days.find((x) => x.d === key(back(0)));
  out.push((await lines(p)).slice(1).join() === (v ? `${n(v.n)} API calls,${c(v.t)} tokens` : "No activity"));
  await p.keyboard.press("Tab"); out.push(await head());
  for (const press of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowUp"]) { await p.keyboard.press(press); out.push(await head()); }
  await p.keyboard.press("Tab"); out.push(await head());
  for (const press of ["ArrowDown", "End", "ArrowDown", "Home", "ArrowUp"]) { await p.keyboard.press(press); out.push(await head()); }
  await p.keyboard.press("Escape"); out.push(await tips(p));
  const last = projects.slice(0, 8).at(-1).project;
  return same(out, [long(back(0)), long(back(1)), long(back(8)), long(back(7)), long(back(0)), long(back(0)), true,
    "Mon 00:00", "Mon 01:00", "Tue 01:00", "Tue 00:00", "Mon 00:00", "Mon 00:00",
    projects[0].project, projects[1].project, last, last, projects[0].project, projects[0].project, 0]);
});
await check("C4 by touch: a tap shows the tooltip on every chart, inside the window; a tap elsewhere takes it away", async () => {
  const p = await open("?static", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } }), out = [];
  for (const target of [plot(p).locator("svg"), calendar(p).locator("[data-cell]").last(), hours(p).locator("[data-cell]").last(), card(p, "Projects").locator("[data-row-bar]").first(), card(p, "Tools Claude reaches for").locator("[data-row-bar]").last()]) {
    await target.scrollIntoViewIfNeeded(); await wait(100); await target.tap(); await wait(100);
    const b = await p.locator("[data-chart-tip]").boundingBox();
    out.push(!!b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 400 && b.y + b.height <= 850);
    await p.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded(); await p.getByRole("heading", { level: 1 }).tap(); await wait(100); out.push(await tips(p) === 0);
  }
  return same([...new Set(out)], [true]);
});
await check("D7 new usage asks for daily, heatmap, projects and tools once; the 5-second refresh asks for none and draws none again; range and Table ask for nothing", async () => {
  const p = await open(""), seen = [];
  await wait(3000);
  p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/")) seen.push(u.pathname.slice(5)); });
  await p.evaluate(() => { window.__drawn = 0; const watch = new MutationObserver((l) => { window.__drawn += l.length; }); for (const e of document.querySelectorAll("[data-daily], [data-i], [data-row-bar]")) watch.observe(e, { subtree: true, childList: true, attributes: true }); });
  await range(p, 14); await table(p); await table(p); await range(p, 30); await plot(p).locator("svg").waitFor();
  await p.evaluate(() => { window.__drawn = 0; }); await wait(11000);
  const chart = (x) => ["daily", "heatmap", "projects", "tools"].includes(x);
  const out = [seen.filter(chart), seen.includes("sessions"), await p.evaluate(() => window.__drawn)];
  seen.length = 0;
  await promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", "add-usage", "--port", "8390"]); await wait(9000);
  out.push(seen.filter(chart).sort());
  return same(out, [[], true, 0, ["daily", "heatmap", "projects", "tools"]]);
});
await check("3.10 D6 day and night, 1600 x 900, 1180 x 560 and 400 wide: drawn at the real width, no text under 12px, nothing past a card or the page", async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const agent of AGENTS) {
    const p = await open(`?static&source=${agent}`, { colorScheme, viewport: { width, height } });
    for (const days of [14, 90]) {
      await range(p, days); await wait(150);
      const bad = await p.evaluate(() => {
        const bad = [], main = document.querySelector("main");
        if (main.scrollWidth > main.clientWidth) bad.push("page scrolls sideways");
        for (const s of main.querySelectorAll("section")) {
          const r = s.getBoundingClientRect();
          for (const e of s.querySelectorAll("svg text, [data-cell], [data-line], [data-area], [data-value], [data-col-label], [data-legend] li")) {
            if (e.closest("table")) continue;
            const b = e.getBoundingClientRect();
            if (b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) bad.push(["outside", e.textContent || e.getAttribute("data-cell"), Math.round(b.right - r.right)]);
          }
          for (const e of s.querySelectorAll("*")) if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) bad.push(["small", e.textContent]);
        }
        const plot = document.querySelector("[data-daily]"), svg = plot.querySelector("svg");
        if (Math.abs(svg.getBoundingClientRect().width - plot.clientWidth) > 1) bad.push(["width", svg.getBoundingClientRect().width, plot.clientWidth]);
        const dates = [...plot.querySelectorAll("[data-date]")].map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
        if (dates.some((d, i) => i && d.left < dates[i - 1].right)) bad.push("dates touch");
        const months = [...document.querySelectorAll("[data-col-label]")].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
        if (months.some((m, i) => i && Math.abs(m.top - months[i - 1].top) < 2 && m.left < months[i - 1].right)) bad.push("labels touch");
        const tops = [...document.querySelectorAll("[data-i]")].filter((e) => e.closest("section").querySelector("h2").textContent === "Activity calendar").slice(0, 7).map((e) => e.getBoundingClientRect().top);
        const gaps = tops.slice(1).map((t, i) => t - tops[i]);
        if (Math.max(...gaps) - Math.min(...gaps) > 1) bad.push(["uneven rows", gaps]);
        return bad.slice(0, 4);
      });
      if (bad.length) out.push([colorScheme, width, agent, days, bad]);
    }
    await range(p, 30);
    for (const context of [p.context()]) await context.close();
  }
  return same(out, []);
});
await check("3.10 drawn again when the sidebar is pinned and when the window changes", async () => {
  const p = await open(), widths = () => plot(p).evaluate((e) => [e.clientWidth, Math.round(e.querySelector("svg").getBoundingClientRect().width)]), out = [await widths()];
  await p.locator("header button").first().click(); await wait(500); out.push(await widths());
  await p.setViewportSize({ width: 900, height: 700 }); await wait(500); out.push(await widths());
  return same([out.every(([a, b]) => Math.abs(a - b) <= 1), new Set(out.map((w) => w[0])).size], [true, 3]);
});
