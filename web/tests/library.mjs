// The Prompt Library list. The numbers are the lines of the agreed list for stage 4 (R1, R2: its repairs). It has its own throwaway server
// (8391, the app on 5193) with many more prompts (test_server.py --library), because it deletes, imports and switches live sync. Real build.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8391, false, false, true, true);
await serveApp(8391, 5193, false);
const APP = "http://127.0.0.1:5193/", API = APP + "api/";
const server = (...words) => promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", ...words, "--port", "8391"]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = async (query = "", options = {}) => { const p = await signedIn("#/prompts" + query, options, APP); await p.getByRole("heading", { level: 1, name: "Prompt Library" }).waitFor(); await rows(p).first().or(p.locator("main").getByText(/^No prompts saved|^Nothing matches/)).first().waitFor(); return p; };
const status = async (r) => { const a = await r; return a.ok() ? a.json() : a.status(); };
const get = (p, path) => status(p.context().request.get(API + path)), send = (p, method, path, data) => status(p.context().request.fetch(API + path, { method, data }));
const rows = (p) => p.locator("[aria-label=Prompts] li"), names = (p) => p.locator("[data-name]").allInnerTexts();
const filters = (p) => p.getByRole("region", { name: "Filters" }), count = (p) => filters(p).getByRole("status"), counts = (p, text) => count(p).filter({ hasText: new RegExp(`^${text}$`) }).waitFor();
const field = (p) => p.getByRole("searchbox", { name: "Search prompts" });
const pick = async (p, name, option) => { await p.getByRole("combobox", { name, exact: true }).click(); await p.getByRole("option", { name: option }).click(); await p.getByRole("listbox").waitFor({ state: "hidden" }); };
const tagsButton = (p) => p.locator("[data-tags-menu]"), panel = (p) => p.locator("[data-slot=popover-popup]"), tag = (p, name) => panel(p).getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) });
const sort = (p, name) => p.getByRole("group", { name: "Sort by" }).getByRole("button", { name: new RegExp("^" + name) });
const hash = (p) => decodeURIComponent(new URL(p.url()).hash).replaceAll("+", " "), until = (p, want) => p.waitForFunction((w) => decodeURIComponent(location.hash).replaceAll("+", " ") === w, want);
const card = (p) => p.getByRole("region", { name: "Capture setup" }), fold = (p) => card(p).locator("h2 button");
const setup = async (p) => { await fold(p).click(); await card(p).getByText("Claude Code", { exact: true }).waitFor(); };
const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
const says = async (p, text) => { await toast(p).getByText(text, { exact: true }).waitFor(); return toast(p).getAttribute("data-type"); };
const dialog = (p) => p.getByRole("alertdialog"), bin = (row) => row.getByRole("button", { name: "Move to trash" });
const trash = async (p, row) => { await bin(row).click(); await dialog(p).getByRole("button", { name: "Move to trash" }).click(); await dialog(p).waitFor({ state: "hidden" }); };
const lit = (p) => p.locator("[data-row=lit] [data-name]").allInnerTexts();
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.getAttribute("aria-label") ?? e.textContent; });
const api = (q = "") => "prompts?page_size=30" + q;

// ---- the page
await check("1.1 1.4 1.18 the heading, the folded card with its number, and a row says what the server says", async () => {
  const p = await open(), d = await get(p, api()), o = d.items[0], first = rows(p).first();
  const badges = await first.locator("[data-slot=badge]").allInnerTexts(), line = await first.locator(".num").innerText();
  return same([await p.locator("main p").first().innerText(), await p.getByText("// workspace").count(), await fold(p).getAttribute("aria-expanded"), await fold(p).innerText().then((t) => t.includes(`${d.total} saved`)), await names(p).then((n) => n.length),
    badges, line.startsWith(o.project + " · "), line.endsWith(o.edited ? " · edited" : "ago") || line.endsWith("just now"), await first.locator("[data-preview]").innerText()],
  ["Every prompt you submit, saved as files on this machine. Open one to rewrite it, tag it and keep its version history.", 0, "false", true, 30, [o.agent, ...o.meta.tags], true, true, o.preview]);
});
await check("1.11 1.12 1.16 search as you type: matches are marked in title, preview and tags, a match in the note shows the note; text stays text", async () => {
  const p = await open(), out = [];
  await field(p).pressSequentially("bold", { delay: 40 }); await counts(p, "1 of 70"); out.push(await rows(p).first().locator("mark").allInnerTexts(), await names(p), await p.locator("main b").count(), hash(p));
  await field(p).fill("boathouse"); await until(p, "#/prompts?q=boathouse"); await rows(p).first().locator("[data-note]").waitFor(); out.push(await rows(p).first().locator("[data-note] mark").innerText());
  await field(p).fill("garden"); await until(p, "#/prompts?q=garden"); await p.locator("[data-slot=badge] mark").first().waitFor(); out.push(true);
  await field(p).fill("zzzz"); await p.getByText("Nothing matches these filters.").waitFor(); await counts(p, "0 of 70");
  return same(out, [["Bold", "bold"], ["<b>Bold</b> is only text"], 0, "#/prompts?q=bold", "boathouse", true]);
});
await check("1.2 1.13 1.14 Show, Project and Agent: each in the address, with no new step back; a reload and a bookmark keep them", async () => {
  const p = await open(), out = [], d = await get(p, api()), steps = await p.evaluate(() => history.length);
  const many = async (q) => (await get(p, api(q))).matched;
  await pick(p, "Show", "Starred"); await counts(p, `${await many("&starred=true")} of 70`);
  await pick(p, "Show", "Edited"); await counts(p, `${await many("&edited=true")} of 70`);
  await pick(p, "Show", "All"); await counts(p, "70 of 70");
  const name = "koi & pond? #2", n = d.projects.find((x) => x.name === name).n;
  await pick(p, "Project", `${name} (${n})`); await counts(p, `${n} of 70`);
  const both = await many(`&project=${encodeURIComponent(name)}&agent=claude`);
  await pick(p, "Agent", new RegExp("^claude ")); await counts(p, `${both} of 70`);
  out.push(hash(p), await p.evaluate(() => history.length) - steps);
  await p.reload(); await counts(p, `${both} of 70`); out.push(await p.getByRole("combobox", { name: "Project" }).innerText(), (await p.getByRole("combobox", { name: "Agent" }).innerText()).startsWith("claude"));
  return same(out, [`#/prompts?project=${name}&agent=claude`, 0, `${name} (${n})`, true]);
});
await check("1.14 with one agent there is no Agent filter", async () => {
  const p = await signedIn("", {}, APP); await p.route("**/api/prompts?*", async (r) => { const a = await r.fetch(), d = await a.json(); await r.fulfill({ response: a, json: { ...d, agents: d.agents.slice(0, 1) } }); });
  await p.goto(APP + "#/prompts"); await rows(p).first().waitFor();
  return same(await p.getByRole("combobox").evaluateAll((l) => l.map((e) => e.getAttribute("aria-label"))), ["Show", "Project"]);
});
await check("1.15 Tags: find one, pick several (all must match), the panel stays open, 0 is dimmed; the button and the chips follow; Clear from two", async () => {
  const p = await open(), out = [], d = await get(p, api());
  out.push(await tagsButton(p).innerText().then((t) => t.startsWith(`Tags (${d.tags.length})`)));
  await tagsButton(p).click(); await panel(p).waitFor(); out.push(await active(p));
  await panel(p).getByRole("searchbox").fill("col"); out.push(await panel(p).locator("button").count()); await panel(p).getByRole("searchbox").fill("qqq"); await panel(p).getByText("No tag matches.").waitFor(); await panel(p).getByRole("searchbox").fill("");
  await tag(p, "writing").click(); await counts(p, "24 of 70"); out.push(await tag(p, "writing").getAttribute("aria-pressed"), await tag(p, "garden").evaluate((e) => getComputedStyle(e).opacity), await tagsButton(p).innerText().then((t) => t.startsWith("Tags · 1")), await filters(p).getByRole("button", { name: "Clear" }).count());
  await tag(p, "review").click(); const both = (await get(p, api("&tag=writing&tag=review"))).matched; await counts(p, `${both} of 70`); out.push(await panel(p).count(), hash(p), await filters(p).getByRole("button", { name: "Clear" }).count());
  await p.keyboard.press("Escape"); await panel(p).waitFor({ state: "hidden" });
  await filters(p).getByRole("button", { name: "review", exact: true }).click(); await counts(p, "24 of 70");
  await p.goBack().catch(() => {}); await p.goto(APP + "#/prompts?tag=writing&tag=review"); await filters(p).getByRole("button", { name: "Clear" }).click(); await counts(p, "70 of 70"); out.push(hash(p));
  return same(out, [true, "Find a tag", 1, "true", "0.5", true, 0, 1, "#/prompts?tag=writing&tag=review", 1, "#/prompts"]);
});
await check("1.15 a tag with any character is sent as it is", async () => {
  const p = await open(); await tagsButton(p).click(); await tag(p, "a&b <b>").click(); await counts(p, "4 of 70"); await tag(p, "c#").click(); await counts(p, "4 of 70");
  return same([hash(p), await p.locator("main b").count()], ["#/prompts?tag=a&b <b>&tag=c#", 0]);
});
await check("1.17 sorting: Updated at newest first; a second click turns it; Title from A; while searching relevance until a column is chosen", async () => {
  const p = await open(), out = [], first = async (q) => (await get(p, api(q))).items[0].title, shows = async (q) => p.locator("[data-name]").first().filter({ hasText: await first(q) }).waitFor();
  await sort(p, "Updated at").click(); await shows("&desc=false"); out.push(hash(p));
  await sort(p, "Updated at").click(); await shows(""); out.push(hash(p));
  await field(p).fill("boats"); await until(p, "#/prompts?q=boats&sort=updated&dir=desc"); out.push(await sort(p, "Updated at").getAttribute("aria-pressed"), await sort(p, "Relevance").count());   // "newest first" was chosen
  await p.goto(APP + "#/prompts"); await p.reload(); await rows(p).first().waitFor();
  await field(p).fill("boats"); await sort(p, "Relevance").waitFor(); out.push(await sort(p, "Relevance").getAttribute("aria-pressed"));
  await sort(p, "Title").click(); await until(p, "#/prompts?q=boats&sort=title&dir=asc"); await shows("&q=boats&sort=title&desc=false");
  await sort(p, "Title").click(); await until(p, "#/prompts?q=boats&sort=title&dir=desc"); await shows("&q=boats&sort=title&desc=true");
  return same(out, ["#/prompts?sort=updated&dir=asc", "#/prompts", "true", 1, "true"]);
});
await check("1.19 a row is a link to its prompt; with ⌘ it opens in a new tab; a star is shown filled", async () => {
  const p = await open("?show=starred"), link = rows(p).first().locator("[data-name]"), id = await link.getAttribute("data-name"), out = [await rows(p).first().getByRole("img", { name: "Starred" }).count(), await rows(p).first().locator("svg[aria-label=Starred]").evaluate((e) => getComputedStyle(e).fill)];
  const [tab] = await Promise.all([p.context().waitForEvent("page"), link.click({ modifiers: ["Meta"] })]); await tab.waitForURL(new RegExp(id)); out.push(hash(p));
  await rows(p).first().click({ position: { x: 300, y: 50 } }); await p.getByRole("textbox", { name: "Prompt text" }).waitFor(); out.push(hash(p) === "#/prompts/" + id);
  return same(out, [1, "rgb(224, 138, 46)", "#/prompts?show=starred", true]);
});
await check("1.21 30 on a page; Previous, numbers, Next; a new page starts at the top; a page that is not there becomes the last", async () => {
  const p = await open(), out = [], pager = p.getByRole("navigation", { name: "Pagination" }), at = () => pager.locator("[aria-current=page]").innerText();
  const top = () => p.locator("main").evaluate((e) => e.scrollTop);
  out.push(await rows(p).count(), await pager.getByRole("button", { name: "Previous page" }).isDisabled(), await pager.innerText().then((t) => t.split(/\s+/).join(" ")));
  await pager.getByRole("button", { name: "Next page" }).click(); await until(p, "#/prompts?page=2"); await wait(300); out.push(await at(), await top());
  await pager.getByRole("button", { name: "3", exact: true }).click(); await p.waitForFunction(() => document.querySelectorAll("[aria-label=Prompts] li").length === 10); out.push(await pager.getByRole("button", { name: "Next page" }).isDisabled());
  await p.goto(APP + "#/prompts?page=99"); await until(p, "#/prompts?page=3"); await rows(p).first().waitFor(); out.push(await rows(p).count());
  await p.goto(APP + "#/prompts?tag=writing"); await counts(p, "24 of 70"); out.push(await pager.count());
  return same(out, [30, true, "1 2 3", "2", 0, true, 10, 0]);
});
await check("1.21 with many pages the numbers are shortened with …", async () => {
  const p = await signedIn("", {}, APP); await p.route("**/api/prompts?*", async (r) => { const a = await r.fetch(), d = await a.json(); await r.fulfill({ response: a, json: { ...d, pages: 7, page: +new URL(r.request().url()).searchParams.get("page") } }); });
  const read = async (n) => { await p.goto(APP + "#/prompts?page=" + n); await p.getByRole("navigation", { name: "Pagination" }).locator(`[aria-current=page]`).filter({ hasText: String(n) }).waitFor(); return (await p.getByRole("navigation", { name: "Pagination" }).innerText()).split(/\s+/).join(" "); };
  return same([await read(1), await read(4), await read(7)], ["1 2 … 7", "1 … 3 4 5 … 7", "1 … 6 7"]);
});
await check("1.22 nothing saved: the words, and the card opens by itself", async () => {
  const p = await signedIn("", {}, APP);
  await p.route("**/api/prompts?*", (r) => r.fulfill({ json: { total: 0, matched: 0, page: 1, pages: 1, tags: [], projects: [], agents: [], items: [] } }));
  await p.route("**/api/prompts/setup", async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: { ...(await a.json()), saved: 0 } }); });
  await p.goto(APP + "#/prompts"); await p.getByText("No prompts saved yet. Open Capture setup to turn on Live sync, install the hook or import past prompts.").waitFor(); await card(p).getByText("Claude Code", { exact: true }).waitFor();
  return same([await fold(p).getAttribute("aria-expanded"), await fold(p).innerText().then((t) => t.includes("0 saved"))], ["true", true]);
});

// ---- capture setup
await check("1.3 ?setup=1 and ⌘K Capture setup open the card, and the flag leaves the address", async () => {
  const p = await open("?setup=1&tag=writing"), out = [await fold(p).getAttribute("aria-expanded")]; await until(p, "#/prompts?tag=writing"); out.push(hash(p));
  await p.goto(APP + "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("capture setup"); await p.keyboard.press("Enter");
  await card(p).getByText("Claude Code", { exact: true }).waitFor(); await until(p, "#/prompts"); out.push(await fold(p).getAttribute("aria-expanded"));
  return same(out, ["true", "#/prompts?tag=writing", "true"]);
});
await check("1.5 1.10 the folder, what was imported, and Live sync on and off; a switch that fails says so and stays", () => noisy(async () => {
  const p = await open(); await setup(p); const s = await get(p, "prompts/setup"), live = card(p).getByRole("switch", { name: "Live sync for Claude Code" }), on = async () => (await get(p, "prompts/sync")).claude.enabled;
  const out = [await card(p).getByText(s.dir).count(), await card(p).getByText("0 imported").count() > 0, await on()];
  await live.click(); await p.waitForFunction(() => document.querySelector("[aria-label='Live sync for Claude Code']").getAttribute("aria-checked") === "true"); out.push(await on());
  await live.click(); await p.waitForFunction(() => document.querySelector("[aria-label='Live sync for Claude Code']").getAttribute("aria-checked") === "false"); out.push(await on());
  await p.route("**/api/prompts/sync/claude", (r) => r.fulfill({ status: 500, body: "" })); await live.click(); await card(p).getByText("Could not change live sync", { exact: true }).waitFor(); out.push(await live.getAttribute("aria-checked"));
  return same(out, [1, true, false, true, false, "false"]);
}));
await check("1.6 1.9 1.10 the two hooks are shown as the server gives them, and copied; a copy that fails says so", async () => {
  const p = await open(); await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await setup(p); const s = await get(p, "prompts/setup"), copy = card(p).getByRole("button", { name: /^Copy hook JSON/ }), out = [];
  for (const [i, hook] of [s, s.codex].entries()) {
    await copy.nth(i).click(); await card(p).getByRole("status").getByText("Copied").first().waitFor({ state: "attached" });
    out.push(await p.evaluate(() => navigator.clipboard.readText()) === JSON.stringify(hook.snippet, null, 2), await card(p).getByText(hook.settings_file, { exact: true }).count()); await wait(1600);
  }
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no")); document.execCommand = () => false; }); await copy.first().click(); await says(p, "Could not copy. Select the text and copy it by hand.");
  return same(out, [true, 1, true, 1]);
});
await check("1.7 Import past prompts: each answer", () => noisy(async () => {
  const p = await open(), out = []; await setup(p); const b = card(p).getByRole("button", { name: "Import past prompts from transcripts" });
  const answer = async (json, text, status = 200) => { await p.route("**/api/prompts/import", async (r) => { await wait(300); await r.fulfill({ status, json }); }); await b.click(); await card(p).getByText("Importing…").waitFor(); await card(p).getByText(text).waitFor(); out.push(true); await p.unroute("**/api/prompts/import"); };
  await answer({ imported: 3, skipped: 2, files: 4 }, "Imported 3, skipped 2 already saved");
  await answer({ imported: 0, skipped: 0, files: 0 }, "No Claude Code history found. Claude Code writes it to ~/.claude/projects once you have used it.");
  await answer({}, "Import failed", 500);
  await p.route("**/api/prompts/setup", async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: { ...(await a.json()), in_docker: true } }); }); await p.reload(); await setup(p);
  await answer({ imported: 0, skipped: 0, files: 0 }, /^No Claude Code history found\. In Docker, set CLAUDE_PROJECTS_DIR/);
  return same(out, [true, true, true, true]);
}));
await check("1.8 other agents: their names, Import (twice) and Live sync with its sentence; none of them: no such part", async () => {
  const p = await open(); await setup(p); const box = card(p).locator("[data-agent=codex]"), webui = card(p).locator("[data-agent=ollama]"), before = (await get(p, api())).total, out = [];
  out.push(await box.getByText("Codex", { exact: true }).count(), await webui.getByText("Ollama (Open WebUI)", { exact: true }).count(), (await get(p, api())).total - before);
  for (const [who, b] of [["Codex", box], ["Ollama (Open WebUI)", webui]]) {
    await b.getByRole("button", { name: `Import ${who} prompts` }).click(); await b.getByText("Imported 1 · 0 already saved").waitFor();
    await b.getByRole("button", { name: `Import ${who} prompts` }).click(); await b.getByText("Imported 0 · 1 already saved").waitFor(); await b.getByText("1 imported").waitFor();
    out.push(await b.getByText(`Live sync off for ${who}`).count()); await b.getByRole("switch").click(); await b.getByText(`Live sync on for ${who}: new prompts arrive within seconds`).waitFor(); await b.getByRole("switch").click(); await b.getByText(`Live sync off for ${who}`).waitFor();
  }
  await counts(p, `${before + 2} of ${before + 2}`);
  await p.route("**/api/prompts/sync", async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: { claude: (await a.json()).claude } }); }); await p.reload(); await setup(p); await card(p).getByRole("switch").first().waitFor();
  out.push(await card(p).getByText("Other agents").count(), await card(p).getByRole("switch").count());
  return same(out, [1, 1, 0, 1, 1, 0, 1]);
});

// ---- keyboard and live
await check("1.23 the arrows mark a row from the page and from the search field, which keeps the focus; Enter opens; Esc and a moved mouse remove the mark", async () => {
  const p = await open(), out = [], key = async (k) => { await p.keyboard.press(k); await wait(60); out.push((await lit(p)).length); }, n = await names(p);
  await key("Enter"); await key("ArrowDown"); await key("ArrowUp"); await field(p).focus(); await key("ArrowDown"); await key("ArrowDown"); out.push(await active(p), same(await lit(p), [n[1]]));
  await key("Escape"); await field(p).focus(); await key("ArrowDown"); await p.keyboard.press("Tab"); await wait(60); out.push((await lit(p)).length);
  await p.evaluate(() => document.activeElement.blur()); await key("ArrowDown"); await p.mouse.move(700, 600); await p.mouse.move(705, 605); await wait(60); out.push((await lit(p)).length);
  await field(p).focus(); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.getByRole("textbox", { name: "Prompt text" }).waitFor();
  return same(out, [0, 1, 0, 1, 1, "Search prompts", true, 0, 1, 0, 1, 0]);
});
await check("1.23 the arrows leave the list alone while a select, the Tags panel or a question is open", async () => {
  const p = await open(), out = [], press = async () => { await p.keyboard.press("ArrowDown"); await wait(100); out.push((await lit(p)).length); await p.keyboard.press("Escape"); await wait(400); };
  await p.getByRole("combobox", { name: "Show" }).click(); await p.getByRole("listbox").waitFor(); await press();
  await tagsButton(p).click(); await panel(p).waitFor(); await press();
  await bin(rows(p).first()).click(); await dialog(p).waitFor(); await press();
  return same(out, [0, 0, 0]);
});
await check("1.24 the Search key, the Tags key (opens and closes) and ⌘K Tags; a changed Tags key counts", async () => {
  const p = await open("?show=edited"), out = [];
  await p.keyboard.press("Meta+Shift+s"); out.push(await active(p));
  await p.keyboard.press("Meta+Alt+t"); await panel(p).waitFor(); await p.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Find a tag"); await p.keyboard.press("Meta+Alt+t"); await panel(p).waitFor({ state: "hidden" }); out.push(true);
  await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("tags"); await p.keyboard.press("Enter"); await panel(p).waitFor(); out.push(hash(p)); await p.keyboard.press("Escape"); await panel(p).waitFor({ state: "hidden" });
  await p.goto(APP + "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("tags"); await p.keyboard.press("Enter"); await panel(p).waitFor(); out.push(hash(p));
  const set = (tags) => p.context().request.put(API + "settings/hotkeys", { data: { tags }, headers: { Origin: APP.slice(0, -1) } });
  try {
    await set("mod+shift+y"); await p.reload(); await tagsButton(p).filter({ hasText: "⌘⇧Y" }).waitFor(); await rows(p).first().waitFor();
    await p.keyboard.press("Meta+Alt+t"); await wait(300); out.push(await panel(p).count()); await p.keyboard.press("Meta+Shift+y"); await panel(p).waitFor();
  } finally { await set("mod+alt+t"); }
  return same(out, ["Search prompts", true, "#/prompts?show=edited", "#/prompts", 0]);
});
await check("1.25 a new prompt appears by itself and the focused row keeps the focus; not under an open menu or question", async () => {
  const p = await open(), total = (await get(p, api())).total, row = rows(p).nth(2).locator("[data-name]"), name = await row.innerText();
  await row.focus(); await server("add-prompt"); await counts(p, `${total + 1} of ${total + 1}`); const out = [await active(p) === name], said = () => p.locator("[aria-label=Filters] [role=status]").innerText();   // an open menu hides the page from screen readers
  await p.getByRole("combobox", { name: "Show" }).click(); await p.getByRole("listbox").waitFor(); await server("add-prompt"); await wait(8000); out.push(await said(), await p.getByRole("listbox").count()); await p.keyboard.press("Escape"); await counts(p, `${total + 2} of ${total + 2}`);
  await bin(rows(p).first()).click(); await dialog(p).waitFor(); await server("add-prompt"); await wait(8000); out.push(await said()); await p.keyboard.press("Escape"); await counts(p, `${total + 3} of ${total + 3}`);
  return same(out, [true, `${total + 1} of ${total + 1}`, 1, `${total + 2} of ${total + 2}`]);
});

// ---- the Trash, and the repairs
await check("1.20 Move to trash asks; Cancel keeps; then the message with Undo, which works once and also on another page; the Trash count follows", async () => {
  const p = await open(), out = [], total = (await get(p, api())).total, badge = () => p.locator("[data-count]"), first = rows(p).first(), name = await first.locator("[data-name]").innerText();
  await bin(first).click(); await dialog(p).waitFor(); out.push(await dialog(p).locator("p").innerText()); await p.keyboard.press("Escape"); await dialog(p).waitFor({ state: "hidden" }); await counts(p, `${total} of ${total}`);
  await trash(p, first); await counts(p, `${total - 1} of ${total - 1}`); await badge().filter({ hasText: "1" }).waitFor(); out.push(await says(p, "Moved to trash."), await p.locator("[data-name]").first().innerText() !== name, await fold(p).innerText().then((t) => t.includes(`${total - 1} saved`)));
  const asked = []; p.on("request", (r) => { if (r.url().endsWith("/restore")) asked.push(1); });
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await toast(p).getByRole("button", { name: "Undo" }).dblclick(); await badge().waitFor({ state: "detached" });
  await wait(500); out.push(asked.length, (await get(p, api())).total - total);
  return same(out, ["Move this prompt to the trash? You can restore it from Trash.", "success", true, true, 1, 0]);
});
await check("1.20 F6 and Tab reach Undo, and the focus goes back to the search field; a failed Undo says where the prompt is", () => noisy(async () => {
  const p = await open(), total = (await get(p, api())).total;
  await trash(p, rows(p).first()); await says(p, "Moved to trash."); await field(p).focus(); await p.keyboard.press("F6"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); const out = [await active(p)];
  await p.keyboard.press("Enter"); await counts(p, `${total} of ${total}`); out.push(await active(p));
  await trash(p, rows(p).first()); await p.route("**/restore", (r) => r.fulfill({ status: 500, body: "" })); await toast(p).getByRole("button", { name: "Undo" }).click(); out.push(await says(p, "Could not undo. Restore it from Trash."));
  return same(out, ["Undo", "Search prompts", "error"]);
}));
await check("R2 a failed Move to trash says so and the row stays; one that is already gone just leaves the list", () => noisy(async () => {
  const p = await open(), total = (await get(p, api())).total, name = await rows(p).first().locator("[data-name]").innerText();
  await p.route("**/api/prompts/*", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "" }) : r.continue()));
  await trash(p, rows(p).first()); const out = [await says(p, "Couldn't move to Trash"), await rows(p).first().locator("[data-name]").innerText() === name, (await get(p, api())).total - total];
  await p.unroute("**/api/prompts/*"); await send(p, "DELETE", "prompts/" + await rows(p).nth(1).locator("[data-name]").getAttribute("data-name"));
  await p.route("**/api/prompts/*", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 404, json: { detail: "unknown prompt" } }) : r.continue()));
  await trash(p, rows(p).nth(1)); await counts(p, `${total - 1} of ${total - 1}`);
  return same(out, ["error", true, 0]);
}));
await check("1.21 deleting the only row of the last page goes to the page before", async () => {
  const p = await open(), total = (await get(p, api())).total;
  for (const o of (await get(p, "prompts?page_size=200&desc=false")).items.slice(0, total - 61)) await send(p, "DELETE", "prompts/" + o.id);
  await p.goto(APP + "#/prompts?page=3"); await p.waitForFunction(() => document.querySelectorAll("[aria-label=Prompts] li").length === 1); await trash(p, rows(p).first());
  await until(p, "#/prompts?page=2"); await p.waitForFunction(() => document.querySelectorAll("[aria-label=Prompts] li").length === 30); await send(p, "DELETE", "trash");
});
await check("R1 the list or Capture setup can't be loaded: each says so apart, with Try again", () => noisy(async () => {
  const p = await signedIn("", {}, APP), out = [];
  await p.route("**/api/prompts?*", (r) => r.fulfill({ status: 500, body: "" })); await p.goto(APP + "#/prompts");
  const list = p.getByRole("alert").filter({ hasText: "The prompts could not be loaded." }); await list.waitFor(); await fold(p).waitFor(); out.push(await p.getByRole("alert").count());
  await list.getByRole("button", { name: "Try again" }).click(); await wait(400); out.push(await list.count()); await p.unroute("**/api/prompts?*"); await list.getByRole("button", { name: "Try again" }).click(); await rows(p).first().waitFor();
  await p.route("**/api/prompts/setup", (r) => r.fulfill({ status: 500, body: "" })); await p.reload(); await rows(p).first().waitFor();
  const card_ = p.getByRole("alert").filter({ hasText: "Capture setup could not be loaded." }); await card_.waitFor(); await p.unroute("**/api/prompts/setup"); await card_.getByRole("button", { name: "Try again" }).click(); await fold(p).waitFor(); out.push(await p.getByRole("alert").count());
  return same(out, [1, 1, 0]);
}));

// ---- the look
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: sizes, nothing under 12px, no sideways scroll, long words`, async () => {
  const p = await open("?tag=writing&tag=review", { viewport: { width, height }, colorScheme }); await setup(p);
  const r = await p.evaluate(() => { const h = (e) => Math.round(e.getBoundingClientRect().height), main = document.querySelector("main"), q = (s) => main.querySelector(s);
    const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    return [h(q("[aria-label=Prompts] li")) >= 68, h(q("[data-slot=input-group]")), h(q("[role=combobox]")), h(q("[data-tags-menu]")), h(q("[aria-label='Selected tags'] button")), h(q("[data-slot=badge]")), small, main.scrollWidth <= main.clientWidth,
      Math.round(q("[type=search]").closest("[data-slot=input-group]").getBoundingClientRect().width) <= (innerWidth >= 640 ? 340 : innerWidth)]; });
  return same(r, [true, 32, 32, 32, 22, 22, 0, true, true]);
});
await check("touch: the trash buttons answer to 44px", async () => {
  const p = await open("", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  return same(await bin(rows(p).first()).evaluate((e) => { const s = getComputedStyle(e, "::after"); return [parseFloat(s.width) >= 44, parseFloat(s.height) >= 44]; }), [true, true]);
});

// The Gallery (stage 7) uses this server too (Q6): its made-up Library of about 70 prompts is what the charts need.
const { galleryChecks } = await import("./gallery.mjs");
await galleryChecks({ APP });
// The Lattice (stage 8) uses it too (Q7), after the Gallery: its checks add the --lattice data to this server first.
const { latticeChecks } = await import("./lattice.mjs");
await latticeChecks({ APP, server });
// Linkshell (stage 9, step 1: the project list) uses it too, after the Lattice: its checks add the --linkshell projects first and clean up what they make.
const { linkshellListChecks } = await import("./linkshell-list.mjs");
await linkshellListChecks({ APP, server });
// Linkshell (stage 9, step 2: the canvas, looking and moving) uses it too, after the list: its Big plan is added and deleted inside its own check.
const { linkshellCanvasChecks } = await import("./linkshell-canvas.mjs");
await linkshellCanvasChecks({ APP, server });
// Linkshell (stage 9, step 3: editing the plan) uses it too, after the canvas: each check makes and removes its own "Edit plan N" project; its Big plan is added and deleted inside its timing check.
const { linkshellEditChecks } = await import("./linkshell-edit.mjs");
await linkshellEditChecks({ APP, server });
// Linkshell (stage 9, step 4: the block panel and Project settings) uses it too, after the editing checks: each check makes and removes its own "Panel plan N" project and the Studio prompts it makes.
const { linkshellPanelChecks } = await import("./linkshell-panel.mjs");
await linkshellPanelChecks({ APP, server });
// Linkshell (stage 9, step 5: Follow and Copy) uses it too, after the panel checks: each check makes and removes its own "Follow plan N" project.
const { linkshellFollowChecks } = await import("./linkshell-follow.mjs");
await linkshellFollowChecks({ APP, server });
// Linkshell (stage 9, step 6: the Outline) uses it too, after the Follow checks: each check makes and removes its own "Outline plan N" project.
const { linkshellOutlineChecks } = await import("./linkshell-outline.mjs");
await linkshellOutlineChecks({ APP, server });
