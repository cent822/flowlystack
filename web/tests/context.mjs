// The Dashboard, stage 3 step 2: Context windows. The numbers are the lines of the agreed list (react-stage3-checklist.md).
// Its own throwaway server (8389, test_server.py --rich) and the real build on 5191.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as format from "../src/lib/format.ts";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8389, false, true);
await serveApp(8389, 5191, false);
const APP = "http://127.0.0.1:5191/";
const server = (...words) => promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", ...words, "--port", "8389"]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const today = { fmt: { compact: format.compact, n: format.count, pct: format.pct, usd: format.usd, ago: format.shortAge }, shortModel: format.shortModel };   // the same words as the released app: dashboard.mjs 1.12 compares format.ts with tests/format-0.2.3.json

const card = (p) => p.locator("main section").filter({ has: p.getByRole("heading", { level: 2, name: "Context windows", exact: true }) });
const rows = (p) => card(p).locator("button[data-id]");
const chosen = (p) => card(p).locator("[data-chosen]");
const chart = (p) => card(p).locator("[data-growth]");
const tip = (p) => p.locator("[data-chart-tip]");
const lines = (p) => tip(p).locator("p").allInnerTexts();
const data = async (p, path, agent = "claude") => (await p.context().request.get(`${APP}api/${path}${path.includes("?") ? "&" : "?"}source=${agent}`)).json();
const open = async (query = "?static", options) => { const p = await signedIn(query + "#/dashboard", options, APP); await rows(p).first().waitFor(); await chart(p).locator("svg").waitFor(); return p; };
/** The page with a changed answer: signed in elsewhere first, so the route is there before the Dashboard asks. */
const faked = async (routes, query = "?static", options) => {
  const p = await signedIn(query + "#/trash", options, APP);
  for (const [path, change] of Object.entries(routes)) await p.route(`**/api/${path}?*`, async (r) => { const real = await (await r.fetch()).json(); await r.fulfill({ json: change(real, new URL(r.request().url())) }); });
  await p.evaluate(() => { location.hash = "#/dashboard"; });
  return p;
};
const six = (all) => [...all].sort((a, b) => b.live - a.live || b.last_ts - a.last_ts).slice(0, 6);
const ids = (p) => rows(p).evaluateAll((l) => l.map((e) => e.dataset.id));
const state = async (p) => ({
  chosen: await chosen(p).getAttribute("data-chosen"),
  pressed: await rows(p).evaluateAll((l) => l.filter((e) => e.getAttribute("aria-pressed") === "true").map((e) => e.dataset.id)),
  tab: await rows(p).evaluateAll((l) => l.filter((e) => e.tabIndex === 0).map((e) => e.dataset.id)),
  focus: await p.evaluate(() => document.activeElement.dataset.id ?? null),
});
const at = (id, focus = id) => ({ chosen: id, pressed: [id], tab: [id], focus });
const watch = (p) => { const seen = []; p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname === "/api/context") seen.push(u.searchParams.get("session")); }); return seen; };
const detail = (series, compactions = [], more = {}) => () => ({ series, compactions, report: null, breakdown: true, ...more });
const points = Array.from({ length: 40 }, (_, i) => [i + 1, 1_700_000_000 + i * 60, 1000 * (i + 1)]);

for (const agent of ["claude", "codex"]) await check(`2.1 ${agent}: six sessions, running first, then the newest, with their numbers and "estimated", as the server answers`, async () => {
  const p = await open(`?static&source=${agent}`), want = six(await data(p, "sessions?limit=60", agent)), c = today.fmt.compact;
  const got = await rows(p).evaluateAll((l) => l.map((e) => [e.dataset.id, e.querySelector("[data-name]").textContent, e.querySelector("[data-numbers]").textContent, e.textContent.includes("estimated"), e.querySelectorAll("[data-cell]").length, e.querySelectorAll("[data-name] b").length]));
  const line = await card(p).getByText(`Recent sessions, read from ${agent === "codex" ? "Codex's session files" : "your transcripts"}`, { exact: true }).count();
  return same([got, line], [want.map((s) => [s.id, s.title, `${c(s.ctx)} / ${c(s.ctx_window)} · ${today.fmt.pct(s.ctx_pct)}`, s.ctx_window_source === "estimated", 30, 0]), 1]);
});
await check("2.1 no card for Ollama", async () => {
  const p = await signedIn("?static&source=ollama#/dashboard", {}, APP);
  await p.locator("tbody tr").first().waitFor();
  return same([await card(p).count(), await p.getByRole("heading", { name: "Context windows" }).count()], [0, 0]);
});
await check("2.2 the cells: none for 0, one for a tiny share, warn from 75%, danger from 90%, never more than 30 (faked)", async () => {
  const shares = [0, 0.001, 0.749, 0.75, 0.9, 1.2];
  const p = await faked({ sessions: (all) => six(all).map((s, i) => ({ ...s, live: false, last_ts: 1000 - i, ctx: Math.round(shares[i] * 1e6), ctx_window: 1e6, ctx_pct: shares[i] })) });
  await rows(p).first().waitFor();
  const got = await rows(p).evaluateAll((l) => l.map((e) => { const on = [...e.querySelectorAll("[data-cell]")].filter((c) => c.dataset.cell !== "off"); return [on.length, [...new Set(on.map((c) => c.dataset.cell))].join()]; }));
  return same(got, [[0, ""], [1, "on"], [22, "on"], [23, "warn"], [27, "danger"], [30, "danger"]]);
});
await check("2.2 the filled cells are the mark colour (teal), by day and by night, never the white or navy ink", async () => {
  const out = [];
  for (const theme of ["light", "dark"]) {
    const p = await open(`?static&theme=${theme}`);
    out.push(await rows(p).first().evaluate((row) => {
      const probe = Object.assign(document.createElement("i"), { style: "color:var(--mark)" }); document.body.append(probe);
      const mark = getComputedStyle(probe).color; probe.remove();
      const on = [...row.querySelectorAll("[data-cell=on]")].map((c) => getComputedStyle(c).backgroundColor);
      return on.length > 0 && on.every((c) => c === mark) && mark !== "rgb(249, 250, 251)" && mark !== "rgb(0, 32, 63)";
    }));
  }
  return same(out, [true, true]);
});
await check("2.6 how it grew: the line, the area under it and the dots are the mark colour (teal) by day and night; the area fades", async () => {
  const out = [];
  for (const theme of ["light", "dark"]) {
    const p = await open(`?static&theme=${theme}`);
    const g = await chart(p).evaluate((e) => {
      const probe = Object.assign(document.createElement("i"), { style: "color:var(--mark)" }); document.body.append(probe);
      const mark = getComputedStyle(probe).color; probe.remove();
      const svg = e.querySelector("svg"), stops = [...svg.querySelectorAll("linearGradient stop")].map((x) => [getComputedStyle(x).stopColor, +x.getAttribute("stop-opacity")]);
      const area = svg.querySelector("[data-area]");
      return [getComputedStyle(svg.querySelector("[data-line]")).stroke === mark, getComputedStyle(svg.querySelector("[data-end]")).fill === mark, getComputedStyle(svg.querySelector("[data-dot]")).stroke === mark,
        stops.length === 2 && stops.every((x) => x[0] === mark) && stops[0][1] > stops[1][1] && stops[1][1] < 0.1, getComputedStyle(area).fill.startsWith("url("), mark !== "rgb(249, 250, 251)" && mark !== "rgb(0, 32, 63)"];
    });
    out.push(...g);
  }
  return same([...new Set(out)], [true]);
});
await check("2.3 click, the arrows, Home and End choose; one Tab stop", async () => {
  const p = await open(), all = await ids(p), out = [await state(p)];
  await rows(p).nth(2).click(); out.push(await state(p));
  for (const key of ["ArrowDown", "ArrowUp", "End", "ArrowDown", "Home", "ArrowUp"]) { await p.keyboard.press(key); out.push(await state(p)); }
  await chosen(p).getByRole("heading", { level: 3 }).waitFor();
  return same(out, [at(all[0], null), ...[2, 3, 2, 5, 5, 0, 0].map((i) => at(all[i]))]);
});
await check("2.3 new usage keeps the choice and the focus; a chosen session that leaves the six is replaced by the first", async () => {
  const p = await open(""), before = await ids(p), out = [];
  await rows(p).nth(2).click();
  await server("add-usage");
  await rows(p).filter({ hasText: "Session added at" }).first().waitFor({ timeout: 20000 });
  out.push(await state(p));
  const now = await ids(p); await rows(p).nth(5).click(); const last = now[5];
  await server("add-usage");
  await p.waitForFunction((id) => !document.querySelector(`button[data-id="${id}"]`), last, { timeout: 20000 });
  const after = await state(p);
  out.push(after.chosen === (await ids(p))[0], after.pressed.length);
  return same(out, [at(before[2]), true, 1]);
});
await check("2.3 a session that starts running moves up; the chosen row keeps the focus, the keyboard ring and the choice (faked)", async () => {
  let running = null;
  const p = await faked({ sessions: (all) => all.map((s) => ({ ...s, live: running ? s.id === running : s.live })) }, "");
  await rows(p).first().waitFor();
  const before = await ids(p);
  await rows(p).first().focus(); for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowDown");
  running = before[4];
  await p.waitForFunction((id) => document.querySelector("button[data-id]").dataset.id === id, running, { timeout: 20000 });
  return same([await state(p), await rows(p).first().evaluate((e) => e.matches(":focus-visible"))], [at(running), true]);
});
await check("1.20 the chosen session outlives the page; a reload forgets it; another agent starts without one", async () => {
  const p = await open(), all = await ids(p), out = [], go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); };
  await rows(p).nth(3).click(); await go("#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await go("#/dashboard"); await rows(p).first().waitFor();
  out.push((await state(p)).chosen === all[3]);
  const menu = async (name) => { await p.locator("header button[aria-label^='Choose agent']").click(); await p.getByRole("menuitemradio", { name }).click(); await p.getByRole("menu").waitFor({ state: "detached" }); };
  await menu("Codex"); await card(p).getByText("read from Codex's", { exact: false }).waitFor(); await menu("Claude Code / Claude Desktop Code"); await card(p).getByText("read from your", { exact: false }).waitFor(); await rows(p).first().waitFor();
  out.push((await state(p)).chosen === all[0]);
  await rows(p).nth(3).click(); await p.reload(); await rows(p).first().waitFor();
  out.push((await state(p)).chosen === all[0]);
  return same(out, [true, true, true]);
});
await check("2.4 the right side: title, model, state, prompts, replies, in context and free, with a recorded and an estimated window", async () => {
  const p = await open(), all = six(await data(p, "sessions?limit=60")), c = today.fmt.compact, out = [], want = [];
  for (const s of [all.find((x) => x.ctx_window_source === "recorded" && x.live), all.find((x) => x.ctx_window_source === "estimated")]) {
    await card(p).locator(`button[data-id="${s.id}"]`).click();
    out.push([await chosen(p).locator("h3").innerText(), await chosen(p).locator("[data-meta]").innerText(), (await chosen(p).locator("[data-figures] p").allInnerTexts()).map((t) => t.replace(/\s+/g, " "))]);
    want.push([s.title, `${today.shortModel(s.model)} · ${s.live ? "running now" : today.fmt.ago(s.last_ts)} · ${today.fmt.n(s.prompts)} prompt${s.prompts === 1 ? "" : "s"} · ${today.fmt.n(s.replies)} model ${s.replies === 1 ? "reply" : "replies"}`,
      [`${c(s.ctx)} in context`, `${c(s.ctx_window - s.ctx)} free of ${c(s.ctx_window)}${s.ctx_window_source === "estimated" ? " (estimated)" : ""}`]]);
  }
  return same(out, want);
});
await check("2.5 compacted after the latest reply: the card says so (faked)", async () => {
  const p = await faked({ sessions: (all) => all.map((s) => ({ ...s, compacted_since: true })) });
  await chart(p).waitFor();
  return same(await chosen(p).getByText("Compacted after the latest reply: these figures update with the next reply.", { exact: true }).count(), 1);
});
await check("2.6 how it grew: one compaction, labelled; a solid line; drawn at the card's width, again when it changes", async () => {
  const p = await open(), out = [await chosen(p).locator("[data-note]").first().innerText(), await chart(p).locator("[data-cut] text").allInnerTexts(),
    await chart(p).locator("line").evaluateAll((l) => l.filter((e) => getComputedStyle(e).strokeDasharray !== "none").length), await chart(p).locator("[data-line]").count()];
  const fits = () => chart(p).evaluate((e) => Math.abs(e.querySelector("svg").getBoundingClientRect().width - e.clientWidth) <= 1);
  out.push(await fits()); await p.setViewportSize({ width: 1000, height: 800 }); await wait(400); out.push(await fits());
  return same(out.map((x) => (Array.isArray(x) ? x.length : x)), ["1 compaction", 1, 0, 1, true, true]);
});
await check("2.6 none, two close together (the second label gives way), and no reply yet (faked)", async () => {
  const two = [{ ts: points[19][1] - 1, pre: 30000, trigger: "auto", after: 19 }, { ts: points[21][1] - 1, pre: 12000, trigger: "manual", after: 21 }], out = [];
  for (const [series, cuts, more] of [[points, []], [points, two], [[], []], [[points[0]], []], [points, [], { breakdown: false }]]) {
    const p = await faked({ context: detail(series, cuts, more) }); await chosen(p).locator("[data-note]").first().waitFor({ state: "attached" });
    out.push([await chosen(p).locator("[data-note]").first().textContent(), await chart(p).locator("[data-cut]").count(), await chart(p).locator("[data-cut] text").count(), await chosen(p).getByText("N/A · no model reply in this session yet", { exact: true }).count(), await chart(p).count()]);
  }
  return same(out, [["No compaction in this session", 0, 0, 0, 1], ["2 compactions", 2, 1, 0, 1], ["No compaction in this session", 0, 0, 1, 0], ["No compaction in this session", 0, 0, 0, 1], ["", 0, 0, 0, 1]]);
});
const cut = [{ ts: points[19][1] - 1, pre: 30000, trigger: "auto", after: 19 }];
await check("2.6 the tooltip by mouse: reply, time and tokens; the marker tells about the compaction; it goes when the mouse leaves", async () => {
  const p = await faked({ context: detail(points, cut) }); await chart(p).locator("[data-plot]").waitFor();
  const box = await chart(p).locator("[data-plot]").boundingBox(), out = [];
  await p.mouse.move(box.x + box.width - 1, box.y + box.height / 2); await tip(p).waitFor(); out.push((await lines(p)).filter((_, i) => i !== 1));
  const line = await chart(p).locator("[data-cut] line").first().boundingBox();
  await p.mouse.move(line.x + 1, line.y + line.height / 2); await p.waitForFunction(() => document.querySelector("[data-chart-tip] p").textContent === "Compacted");
  out.push((await lines(p))[2]);
  await p.mouse.move(5, 5); await tip(p).waitFor({ state: "detached" });
  return same(out, [["Reply 40", "40,000 tokens in context"], "30,000 tokens before"]);
});
await check("D9 2.6 by keyboard: one Tab stop; arrows, Home, End; the reply after a compaction says so; Escape and leaving close it", async () => {
  const p = await faked({ context: detail(points, cut) }); await chart(p).locator("[data-plot]").waitFor();
  await rows(p).first().focus(); await p.keyboard.press("Tab"); await tip(p).waitFor();
  const out = [await chart(p).evaluate((e) => e === document.activeElement)], first = async () => (await lines(p))[0];
  out.push(await first()); await p.keyboard.press("ArrowLeft"); out.push(await first()); await p.keyboard.press("ArrowRight"); out.push(await first());
  await p.keyboard.press("Home"); out.push(await first()); await p.keyboard.press("ArrowLeft"); out.push(await first());
  for (let i = 0; i < 19; i++) await p.keyboard.press("ArrowRight");
  out.push(await first(), (await lines(p))[3], await chart(p).locator("[aria-live]").textContent().then((t) => t.includes("Compacted before this reply")));
  await p.keyboard.press("ArrowRight"); out.push((await lines(p)).length);
  await p.keyboard.press("End"); out.push(await first());
  await p.keyboard.press("Escape"); out.push(await tip(p).count());   // Esc lets go of what has the focus, everywhere in the app
  await rows(p).first().focus(); await p.keyboard.press("Tab"); await tip(p).waitFor(); out.push(await first()); await p.keyboard.press("Tab"); out.push(await tip(p).count());
  return same(out, [true, "Reply 40", "Reply 39", "Reply 40", "Reply 1", "Reply 1", "Reply 20", "Compacted before this reply · auto · 30,000 tokens before", true, 3, "Reply 40", 0, "Reply 40", 0]);
});
await check("2.6 by touch: a tap shows it, inside the window at 400 wide; a tap elsewhere takes it away", async () => {
  const p = await open("?static", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 800 } });
  await chart(p).scrollIntoViewIfNeeded(); await wait(200);
  const box = await chart(p).locator("[data-plot]").boundingBox();
  await p.touchscreen.tap(box.x + box.width - 3, box.y + 30); await tip(p).waitFor();
  const r = await tip(p).boundingBox(), out = [r.x >= 0 && r.x + r.width <= 400 && r.y >= 0 && r.y + r.height <= 800, (await lines(p))[0].startsWith("Reply ")];
  await chosen(p).locator("h3").tap(); await tip(p).waitFor({ state: "detached" });
  return same(out, [true, true]);
});
await check("2.6 an open tooltip and its keyboard point stay through the live refresh and new usage", async () => {
  const p = await open("");
  await rows(p).first().click(); await rows(p).first().focus(); await p.keyboard.press("Tab"); await tip(p).waitFor();
  await p.keyboard.press("Home"); await p.keyboard.press("ArrowRight"); const before = await lines(p);
  await server("add-usage"); await wait(12000);
  return same([await lines(p), await chart(p).evaluate((e) => e === document.activeElement)], [before, true]);
});
await check("2.7 C7 what fills it: every category by name with its size; the six largest in chart colours, in the report's order, the rest grey", async () => {
  const p = await open(), s = six(await data(p, "sessions?limit=60"))[0], r = (await data(p, `context?session=${s.id}`)).report, c = today.fmt.compact;
  await card(p).locator(`button[data-id="${s.id}"]`).click();
  const list = card(p).getByRole("list", { name: "What fills it" });
  const got = await list.locator("li").evaluateAll((l) => l.map((e) => [e.children[1].textContent, e.children[2].textContent]));
  const colour = await list.locator("li > span:first-child").evaluateAll((l) => l.map((e) => e.style.background));
  const note = await chosen(p).locator("[data-note]").nth(1).textContent();
  const small = [...r.categories].sort((a, b) => b.tokens - a.tokens).slice(6).map((x) => x.name);
  let n = 0;
  return same([got, colour, note.startsWith("From the context report of today ") || note.startsWith("From the context report of "), note.endsWith(`· ${c(r.total)} then · category sizes are Claude Code's estimates`), await card(p).locator("[data-stack] [tabindex]").count()],
    [r.categories.map((x) => [x.name, `${c(x.tokens)} · ${today.fmt.pct(x.tokens / r.total)}`]), r.categories.map((x) => (small.includes(x.name) ? "var(--line-strong)" : `var(--chart-${++n})`)), true, true, 0]);
});
await check("2.7 the bar's tooltip by mouse and tap; a report from the start says so; names are text (faked)", async () => {
  const report = { ts: 1_600_000_000, model: "m", total: 1000, window: 1e6, at_start: true, categories: [{ name: "<b>Messages</b>", tokens: 750 }, { name: "Skills", tokens: 250 }] };
  const p = await faked({ context: detail(points, [], { report }) }), part = card(p).locator("[data-stack] span").first();
  await part.hover(); await tip(p).waitFor(); const out = [await lines(p)];
  await p.mouse.move(5, 5); await tip(p).waitFor({ state: "detached" });
  await part.click(); out.push((await lines(p))[0]);
  out.push((await chosen(p).locator("[data-note]").nth(1).textContent()).includes(", taken at the start of the session ·"), await card(p).getByRole("list", { name: "What fills it" }).locator("b").count());
  return same(out, [["<b>Messages</b>", "750 tokens", "75% of the report"], "<b>Messages</b>", true, 0]);
});
await check("2.7 without a report the sentence about /context; Codex has no such part", async () => {
  const p = await open(), s = six(await data(p, "sessions?limit=60"));
  await card(p).locator(`button[data-id="${s[2].id}"]`).click();
  await chosen(p).getByText("No context report in this session yet.", { exact: false }).waitFor();
  const out = [await chosen(p).getByText("Run /context in it to see what fills the window.", { exact: false }).count()];
  const codex = await open("?static&source=codex");
  out.push(await card(codex).getByText("What fills it").count(), await chosen(codex).locator("[data-note]").first().textContent());
  return same(out, [1, 0, ""]);
});
await check("2.9 no sessions, no context size, and a source that can't: each says so (faked)", async () => {
  const out = [];
  for (const [change, text] of [[() => [], "N/A · no sessions yet"], [(all) => all.map((s) => ({ ...s, ctx_window: 0 })), "N/A · this source does not report context size"], [() => ({ na: true, reason: "The files can't be read." }), "N/A · The files can't be read."]]) {
    const p = await faked({ sessions: change }); await card(p).getByText(text, { exact: true }).waitFor(); out.push(await rows(p).count(), await card(p).getByRole("button", { name: "Try again" }).count());
  }
  const p = await faked({ context: () => ({ na: true, reason: "not for this one" }) }); await chosen(p).getByText("N/A · not for this one", { exact: true }).waitFor();
  return same(out, [0, 0, 0, 0, 0, 0]);
});
await check("D2 the detail fails alone: the list and the table stand; Try again fails, then helps, and the focus goes to the session's title", () => noisy(async () => {
  const p = await signedIn("?static#/trash", {}, APP); let fail = true;
  await p.route("**/api/context?*", (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await chosen(p).getByText("This session could not be read.", { exact: true }).waitFor();
  const again = card(p).getByRole("button", { name: "Try again" }), out = [await rows(p).count(), await p.locator("tbody tr").count(), await chosen(p).locator("h3").count()];
  await again.click(); await p.waitForFunction(() => document.activeElement.textContent === "Try again");
  fail = false; await again.click(); await chart(p).locator("svg").waitFor();
  await p.waitForFunction(() => document.activeElement.tagName === "H3");
  return same(out, [6, 10, 1]);
}));
await check("2.9 a failed refresh of the detail keeps the picture (faked)", () => noisy(async () => {
  let fail = false, calls = 0;
  const p = await faked({ sessions: (all) => all.map((s) => ({ ...s, calls: s.calls + calls })) }, "");
  await p.route("**/api/context?*", (r) => (fail ? r.abort() : r.fallback()));
  await chart(p).locator("svg").waitFor(); fail = true; calls = 1; await wait(12000);
  return same([await chart(p).locator("svg").count(), await card(p).getByRole("alert").count()], [1, 0]);
}));
await check("2.10 the details are loaded when a session is chosen and when it changed, not at every refresh", async () => {
  let more = 0;
  const p = await signedIn("?#/trash", {}, APP), seen = watch(p);
  await p.route("**/api/sessions?*", async (r) => r.fulfill({ json: (await (await r.fetch()).json()).map((s) => ({ ...s, calls: s.calls + more })) }));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await chart(p).locator("svg").waitFor(); const all = await ids(p), out = [seen.length];
  await wait(11000); out.push(seen.length);
  await rows(p).nth(1).click(); await wait(800); out.push(seen.length, seen.at(-1) === all[1]);
  more = 1; await wait(11000); out.push(seen.length, seen.at(-1) === all[1]);
  return same(out, [1, 1, 2, true, 3, true]);
});
for (const [width, height, side] of [[1600, 900, true], [1180, 560, true], [400, 850, false]]) await check(`look at ${width} x ${height}: ${side ? "list beside the detail" : "list above the detail"}, nothing past the card or the page, no text under 12px; day and night`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) for (const agent of ["claude", "codex"]) {
    const p = await open(`?static&source=${agent}`, { viewport: { width, height }, colorScheme });
    out.push(await card(p).evaluate((section) => {
      const list = section.querySelector("[role=group]").getBoundingClientRect(), det = section.querySelector("[data-chosen]").getBoundingClientRect(), edge = section.getBoundingClientRect().right;
      const all = [...section.querySelectorAll("*")], main = document.querySelector("main");
      const past = all.filter((e) => !e.closest("svg, .sr-only") && e.getBoundingClientRect().right > edge - 8).length;
      const small = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return JSON.stringify([det.left > list.right, past, small, main.scrollWidth - main.clientWidth]);
    }));
    if (process.env.SHOTS) { const h = await p.locator("main").evaluate((e) => e.scrollHeight + 52); await p.setViewportSize({ width, height: h }); await wait(300); await p.screenshot({ path: `${process.env.SHOTS}/context-${agent}-${width}-${colorScheme}.png` }); }
  }
  return same([...new Set(out)], [JSON.stringify([side, 0, 0, 0])]);
});
