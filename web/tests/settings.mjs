// Settings, stage 2 step 1: the frame, General, About, Updates, Prompt Studio and Keyboard. The numbers are the lines of the agreed list
// (react-stage2-checklist.md). It has its own throwaway server (8384, the test build on 5186), started with --open-settings, because it
// changes shortcuts and settings and adds sample content; the shared server (8381, real build on 5181) is the one where the environment
// locks the update check and link previews.
import { readFileSync } from "node:fs";
import { URL_, check, noisy, problems, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8384, true);
await serveApp(8384, 5186, true);
const APP = "http://127.0.0.1:5186/", API = APP + "api/";
const open = (to = "#/settings", options) => signedIn(to, options, APP);
const locked = (to = "#/settings", options) => signedIn(to, options, URL_);

const SECTIONS = [["Basics", ["General", "Account", "About", "Updates", "Keyboard"]], ["Services", ["Connections", "MCP"]], ["Studio", ["Knowledge", "Assistant", "Prompt Studio"]]];
const IDS = { General: "general", Account: "account", About: "about", Updates: "updates", Keyboard: "keyboard", Connections: "connections", MCP: "mcp", Knowledge: "knowledge", Assistant: "assistant", "Prompt Studio": "studio" };
const BUILT = ["general", "account", "about", "updates", "keyboard", "connections", "mcp", "knowledge", "assistant", "studio"];
const nav = (p) => p.getByRole("navigation", { name: "Settings sections" });
const title = (p) => p.locator("#set-title");
const at = (p, name) => p.waitForFunction((n) => document.querySelector("#set-title")?.textContent === n, name);
const hash = (p) => new URL(p.url()).hash;
const until = (p, want) => p.waitForFunction((h) => location.hash === h, want);
const go = (p, to) => p.goto(p.url().split("#")[0] + to);
const bar = (p) => p.getByRole("navigation", { name: "Breadcrumb" });
const trail = (p) => bar(p).evaluate((n) => [...n.querySelectorAll("a, button, [aria-current]")].filter((e) => e.getClientRects().length).map((e) => e.textContent));
const rows = (p) => p.locator("[data-row]");
const row = (p, name) => rows(p).filter({ has: p.getByText(name, { exact: true }) }).first();
const save = (p) => p.getByRole("button", { name: "Save", exact: true });
const status = (p) => save(p).locator("xpath=..").locator("[role=status]").innerText();
const question = (p) => p.getByRole("alertdialog");
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await question(p).waitFor({ state: "detached" }); };
const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-title]");
const keyButton = (p, name) => p.getByRole("button", { name: `${name} shortcut, press to change`, exact: true });
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.id === "set-title" ? "title" : e.getAttribute("aria-label") ?? e.textContent; });
const switchOf = (p, name) => row(p, name).getByRole("switch");
const settings = async (p) => (await p.context().request.get(API + "settings")).json();
const put = async (p, section, data) => { const r = await p.context().request.put(API + "settings/" + section, { data, headers: { Origin: APP.slice(0, -1) } }); if (!r.ok()) throw new Error(`not saved: ${r.status()} ${await r.text()}`); };
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DEFAULT_KEYS = { search: "mod+shift+s", new: "mod+alt+n", tags: "mod+alt+t", back: "mod+shift+b", paneldone: "mod+alt+o", save: "mod+s", studioquick: "mod+enter", note: "mod+shift+e", details: "mod+shift+d", lsadd: "mod+alt+p", lsref: "mod+alt+r", lsnote: "mod+alt+s", lsframe: "mod+alt+f", lstidy: "mod+alt+l", lscopy: "mod+shift+c", lsdone: "mod+enter", cofocus: "mod+alt+k", cosend: "mod+alt+e", conewchat: "mod+alt+h", cosources: "mod+alt+g", codocs: "mod+alt+d", assistant: "mod+shift+a" };
const resetKeys = (p) => put(p, "hotkeys", Object.fromEntries(Object.keys(DEFAULT_KEYS).map((k) => [k, null])));

/** Today's names and words of the sections that are rebuilt, read from the released app (C5: the developer note of Done is left out). */
function today() {
  const js = readFileSync("../frontend/js/settings.js", "utf8"), out = {};
  const heads = [...js.matchAll(/\{ group: "[^"]+", id: "(\w+)"/g)].map((m) => [m.index, m[1]]);
  for (const m of js.matchAll(/label: "((?:[^"\\]|\\.)*)", desc: "((?:[^"\\]|\\.)*)"/g)) {
    const id = heads.filter(([i]) => i < m.index).at(-1)[1];
    if (BUILT.includes(id)) (out[id] ??= []).push([JSON.parse(`"${m[1]}"`), JSON.parse(`"${m[2]}"`).replace(' Any new Done button only needs data-hotkey="paneldone".', "")]);
  }
  return out;
}

// ---- the frame
await check("1.1 1.4 ten sections in three groups, in today's order, with icons; the page title is Settings, the section's name its heading", async () => {
  const p = await open(), groups = await nav(p).getByRole("group").evaluateAll((l) => l.map((g) => [g.querySelector("span").textContent, [...g.querySelectorAll("a")].map((a) => a.textContent)]));
  const icons = await nav(p).locator("a svg").count();
  return same([groups, icons, await p.getByRole("heading", { level: 1 }).innerText(), await p.getByRole("heading", { level: 2 }).innerText()], [SECTIONS, 10, "Settings", "General"]);
});
await check("1.2 every address opens its section; #/settings and an unknown section open General and the address stays; the open one is marked", async () => {
  const p = await open(), out = [];
  for (const [name, id] of Object.entries(IDS)) { await go(p, `#/settings/${id}`); await at(p, name); out.push([name, await nav(p).locator("[aria-current=page]").innerText(), await rows(p).count() > 0 && await p.getByText(/not rebuilt yet/).count()]); }
  for (const h of ["#/settings", "#/settings/nothing?x=1", "#/settings/"]) { await go(p, h); await at(p, "General"); out.push([hash(p), await nav(p).locator("[aria-current=page]").innerText()]); }
  return same(out, [...Object.keys(IDS).map((n) => [n, n, 0]), ["#/settings", "General"], ["#/settings/nothing?x=1", "General"], ["#/settings/", "General"]]);
});
await check("1.3 the breadcrumb ends with the section's name; Settings in it opens General", async () => {
  const p = await open("#/settings/keyboard"), out = [await trail(p)];
  await bar(p).getByRole("link", { name: "Settings" }).click(); await until(p, "#/settings"); await at(p, "General"); out.push(await trail(p));
  return same(out, [["Account", "Settings", "Keyboard"], ["Account", "General"]].map((t, i) => (i ? ["Account", "Settings", "General"] : t)));
});
await check("1.5 Back goes to the page that opened Settings, with its full address, also after several sections; after a fresh start to the Dashboard", async () => {
  const out = [], back = (p) => p.getByRole("button", { name: "Back", exact: true }).click();
  for (const from of ["#/linkshell/ps-1?x=1", "#/trash", null]) {
    const p = await open(from ?? "#/settings/about");
    if (from) { await go(p, "#/settings"); await at(p, "General"); for (const id of ["keyboard", "about", "updates"]) await p.evaluate((h) => { location.hash = h; }, `#/settings/${id}`); await at(p, "Updates"); }
    await back(p); await p.waitForFunction(() => !location.hash.startsWith("#/settings")); out.push(hash(p));
  }
  return same(out, ["#/linkshell/ps-1?x=1", "#/trash", "#/dashboard"]);
});
await check("1.6 every row has today's name and words, in today's order", async () => {
  const p = await open(), out = {}, want = today();
  for (const id of BUILT) { await go(p, `#/settings/${id}`); await at(p, Object.keys(IDS).find((n) => IDS[n] === id)); out[id] = await rows(p).evaluateAll((l) => l.map((r) => [r.querySelector("span").textContent, r.querySelector("p").textContent])); }
  return same(out, want);
});
await check("1.7 where the environment sets a value: an Environment chip whose explanation is shown and read out, and the switch is locked; elsewhere no chip", async () => {
  const p = await locked("#/settings/updates"), out = [], chip = row(p, "Tell me about new versions").locator("[data-slot=badge]");
  const sw = switchOf(p, "Tell me about new versions");
  out.push(await chip.innerText(), await sw.isDisabled(), await switchOf(p, "Show what's new after an update").isDisabled(), await row(p, "Show what's new after an update").locator("[data-slot=badge]").count());
  out.push(await sw.evaluate((e) => e.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent).at(-1)));
  await chip.locator("..").focus(); out.push(await p.locator("[data-slot=tooltip-popup]").innerText());
  await go(p, "#/settings/studio"); await at(p, "Prompt Studio"); out.push(await row(p, "Link previews").locator("[data-slot=badge]").innerText(), await switchOf(p, "Link previews").isDisabled());
  const q = await open("#/settings/updates"); out.push(await q.locator("[data-slot=badge]").count(), await switchOf(q, "Tell me about new versions").isDisabled());
  const why = "Set by an environment variable; change it there.";
  return same(out, ["Environment", true, false, 0, why, why, "Environment", true, 0, false]);
});
await check("1.7 a value from the config file has its chip, and the switch can still be changed (faked answer)", async () => {
  const p = await open("#/settings/studio");
  await p.route("**/api/settings", async (r) => { const d = await (await r.fetch()).json(); d.sources["studio.link_previews"] = "config"; return r.fulfill({ json: d }); });
  await p.reload(); await at(p, "Prompt Studio");
  const chip = row(p, "Link previews").locator("[data-slot=badge]"); await chip.hover();
  return same([await chip.innerText(), await p.locator("[data-slot=tooltip-popup]").innerText(), await switchOf(p, "Link previews").isDisabled()], ["Config file", "Set in flowlystack.config.json.", false]);
});
await check("1.8 Save is at the bottom where it is needed, grey until something changed; it counts up and down, and a value put back counts 0", async () => {
  const p = await open(), out = [];
  for (const id of ["general", "about"]) { await go(p, `#/settings/${id}`); await at(p, id === "general" ? "General" : "About"); out.push(await save(p).count()); }
  await go(p, "#/settings/updates"); await at(p, "Updates"); out.push(await save(p).isDisabled(), await status(p));
  const a = switchOf(p, "Tell me about new versions"), b = switchOf(p, "Show what's new after an update");
  await a.click(); out.push(await status(p)); await b.click(); out.push(await status(p), await save(p).isDisabled()); await a.click(); out.push(await status(p)); await b.click(); out.push(await status(p), await save(p).isDisabled());
  const box = await save(p).boundingBox(); out.push(box.y + box.height <= 900);
  return same(out, [0, 0, true, "", "1 unsaved change", "2 unsaved changes", false, "1 unsaved change", "", true, true]);
});
await check("1.9 1.16 S2 Save: Settings saved, the values are on the server, the page stays where it was scrolled, the focus goes to the section's title", async () => {
  const p = await open("#/settings/keyboard", { viewport: { width: 1180, height: 560 } }), out = [];
  try {
    await keyButton(p, "Show or hide Sources").scrollIntoViewIfNeeded(); await keyButton(p, "Show or hide Sources").click(); await p.keyboard.press("Meta+Shift+Alt+g");
    const y = await p.locator("main").evaluate((e) => e.scrollTop); await save(p).click(); await toast(p).getByText("Settings saved.").waitFor();
    out.push(y > 300, await p.locator("main").evaluate((e) => e.scrollTop) === y, await active(p), (await settings(p)).sections.hotkeys.cosources, await save(p).isDisabled());
    await go(p, "#/settings/updates"); await at(p, "Updates"); await switchOf(p, "Show what's new after an update").click(); await save(p).click(); await toast(p).getByText("Settings saved.").waitFor();
    out.push((await settings(p)).sections.updates.whatsnew, await switchOf(p, "Show what's new after an update").getAttribute("aria-checked"));
    await p.reload(); await at(p, "Updates"); out.push(await switchOf(p, "Show what's new after an update").getAttribute("aria-checked"));
  } finally { await resetKeys(p); await put(p, "updates", { whatsnew: null }); }
  return same(out, [true, true, "title", "mod+shift+alt+g", true, false, "false", "false"]);
});
await check("1.10 a failed Save says why beside the button and keeps what was changed: a refusal, and no server", () => noisy(async () => {
  const p = await open("#/settings/updates"), out = [];
  await switchOf(p, "Show what's new after an update").click();
  await p.route("**/api/settings/updates", (r) => r.fulfill({ status: 409, json: { detail: "updates.whatsnew is set by the environment variable X; change it there" } }));
  await save(p).click(); await p.getByText(/^Could not save/).waitFor(); out.push(await status(p), await save(p).isDisabled(), await switchOf(p, "Show what's new after an update").getAttribute("aria-checked"));
  await p.unroute("**/api/settings/updates"); await p.route("**/api/settings/updates", (r) => r.abort());
  await save(p).click(); await p.getByText(/running\.$/).waitFor(); out.push(await status(p), await save(p).isDisabled());
  const i = problems.findIndex((m) => m.includes("status of 409")); if (i >= 0) problems.splice(i, 1);
  return same(out, ["Could not save: updates.whatsnew is set by the environment variable X; change it there", false, "false", "Could not save: check that FlowlyStack is running.", false]);
}));
await check("1.11 unsaved changes: another section, Back, the sidebar, the breadcrumb, ⌘K and ⌘⇧B ask; Cancel keeps, Discard drops", async () => {
  const p = await open("#/trash"), out = [];
  const ways = {
    section: [() => nav(p).getByRole("link", { name: "About" }).click(), "#/settings/about"],
    back: [() => p.getByRole("button", { name: "Back", exact: true }).click(), "#/trash"],
    sidebar: [() => p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Gallery" }).click(), "#/gallery"],
    breadcrumb: [() => bar(p).getByRole("link", { name: "Settings" }).click(), "#/settings"],
    palette: [async () => { await p.keyboard.press("Meta+k"); await p.getByRole("combobox").fill("lattice"); await p.keyboard.press("Enter"); }, "#/lattice"],
    "back to main page": [() => p.keyboard.press("Meta+Shift+b"), "#/trash"],
  };
  for (const [name, [leave, to]] of Object.entries(ways)) {
    await go(p, "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await go(p, "#/settings/updates"); await at(p, "Updates");
    await switchOf(p, "Show what's new after an update").click();
    await leave(); await question(p).waitFor(); await answer(p, "Cancel"); const kept = [hash(p), await status(p)];
    await leave(); await question(p).waitFor(); await answer(p, "Discard"); await until(p, to);
    if (same(kept, ["#/settings/updates", "1 unsaved change"]) !== true) out.push([name, kept]);
  }
  const seen = []; p.on("dialog", (d) => { seen.push(d.type()); d.accept(); });
  await go(p, "#/settings/keyboard"); await at(p, "Keyboard"); await p.reload(); await at(p, "Keyboard"); await keyButton(p, "Tags").click(); await p.keyboard.press("Meta+Shift+Alt+t"); await p.reload(); await at(p, "Keyboard");
  return same([out, seen, (await settings(p)).sections.updates.whatsnew], [[], ["beforeunload"], true]);
});
await check("1.12 a section loads the settings again when it is opened; a late answer never overwrites what was changed", async () => {
  const p = await open("#/settings/updates"), out = [];
  try {
    await put(p, "updates", { whatsnew: false }); await go(p, "#/settings/about"); await at(p, "About"); await p.evaluate(() => { location.hash = "#/settings/updates"; });
    await p.waitForFunction(() => document.querySelectorAll("[role=switch]")[1]?.getAttribute("aria-checked") === "false"); out.push(true);
    let release; await p.route("**/api/settings", async (r) => { await new Promise((ok) => { release = ok; }); return r.fallback(); });
    await p.evaluate(() => { location.hash = "#/settings/about"; }); await at(p, "About"); await p.evaluate(() => { location.hash = "#/settings/updates"; }); await at(p, "Updates");
    await switchOf(p, "Show what's new after an update").click(); await put(p, "updates", { whatsnew: null }); await wait(200); release?.(); await wait(800);
    out.push(await switchOf(p, "Show what's new after an update").getAttribute("aria-checked"));
    await p.unroute("**/api/settings");
  } finally { await put(p, "updates", { whatsnew: null }); }
  return same(out, [true, "true"]);
});
await check("S3 when the settings can't be loaded: it says so, with Try again, which works and puts the focus on the title", () => noisy(async () => {
  const p = await open("#/settings/updates"); let fail = true;
  await p.route("**/api/settings", (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await p.reload(); await p.getByText("Could not load the settings.").waitFor(); const out = [await save(p).count()];
  fail = false; await p.getByRole("button", { name: "Try again" }).click(); await switchOf(p, "Show what's new after an update").waitFor(); await p.waitForFunction(() => document.activeElement.id === "set-title");
  const i = problems.findIndex((m) => m.includes("status of 500")); if (i >= 0) problems.splice(i, 1);
  return same([...out, await save(p).count()], [0, 1]);
}));

// ---- General
await check("1.13 Theme: System, Day and Night apply at once and are kept; the choice follows the top bar; System forgets it", async () => {
  const p = await open(), stored = () => p.evaluate(() => localStorage.getItem("flowlystack-theme")), dark = () => p.evaluate(() => document.documentElement.classList.contains("dark")), pressed = () => row(p, "Theme").locator("[aria-pressed=true]").innerText();
  const out = [await pressed()];
  await p.getByRole("button", { name: "Night", exact: true }).click(); out.push(await dark(), await stored()); await p.reload(); await at(p, "General"); out.push(await dark(), await pressed());
  await p.locator("header").getByRole("button", { name: "Switch to day mode" }).click(); out.push(await pressed(), await stored());
  await p.getByRole("button", { name: "System", exact: true }).click(); out.push(await stored(), await pressed());
  await p.getByRole("button", { name: "Night", exact: true }).focus(); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Space"); out.push(await pressed());
  return same(out, ["System", true, "dark", true, "Night", "Day", "light", null, "System", "Day"]);
});
await check("1.14 sample content: Add asks and lists what comes, then the line and Remove; Remove asks; the messages open Studio and the Trash; the Trash count follows; a changed one is kept", async () => {
  const p = await open(), out = [], r = row(p, "Sample content"), count = () => p.locator("[data-count]").textContent().catch(() => "");
  await r.getByRole("button", { name: "Add sample content" }).click(); await question(p).waitFor();
  out.push(await question(p).locator("[data-slot=dialog-description]").innerText().then((t) => t.startsWith("This adds 4 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents, all tagged Sample.")));
  await answer(p, "Cancel"); out.push(await active(p));
  await r.getByRole("button", { name: "Add sample content" }).click(); await answer(p, "Add samples"); await toast(p).getByText("Sample content added.").waitFor();
  await r.getByRole("button", { name: "Remove sample content" }).waitFor(); await p.waitForFunction(() => document.activeElement?.textContent === "Remove sample content");
  out.push(await r.locator("p[role=status]").innerText());
  await p.locator("[data-slot=toast-action]").click(); await until(p, "#/studio"); await go(p, "#/settings"); await at(p, "General");
  const studio = await (await p.context().request.get(API + "studio")).json(), one = studio.items.find((x) => x.meta.tags.includes("Sample"));
  await p.context().request.patch(API + "studio/" + one.id, { data: { tags: ["Mine"] }, headers: { Origin: APP.slice(0, -1) } });
  await p.reload(); await at(p, "General"); out.push(await r.locator("p[role=status]").innerText());
  const before = await count(); await r.getByRole("button", { name: "Remove sample content" }).click(); await answer(p, "Remove samples");
  await toast(p).getByText(/^Moved to the Trash/).waitFor(); out.push(await toast(p).innerText(), before, await count());
  await r.getByRole("button", { name: "Add sample content" }).waitFor(); await p.waitForFunction(() => document.activeElement?.textContent === "Add sample content");
  await p.locator("[data-slot=toast-action]").click(); await until(p, "#/trash");
  return same(out, [true, "Add sample content", "Added: 4 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents.", "Added: 3 Studio prompts, 1 Linkshell project and 1 collection with 3 short documents; 1 item you changed will be kept.", "Moved to the Trash: 3 prompts, 1 project, 1 collection. Kept 1 you changed.", "", "5"]);
});
await check("1.14 ⌘K offers the action that fits, and it asks the same question", async () => {
  const p = await open("#/trash"), names = () => p.getByRole("option").locator("span:first-of-type").allInnerTexts(), out = [];
  // ⌘K takes the sample status as it is when it opens, so right after the start it may not offer the action yet: open it again until it does
  for (let i = 0; ; i++) {
    await p.keyboard.press("Meta+k"); await p.getByRole("combobox").fill("sample");
    if (await p.getByRole("option").count() || i > 40) break;
    await p.keyboard.press("Escape"); await p.getByRole("combobox").waitFor({ state: "detached" }); await wait(100);
  }
  out.push(await names()); await p.keyboard.press("Enter");
  await question(p).waitFor(); out.push(await question(p).getByRole("heading").innerText()); await answer(p, "Cancel");
  return same(out, [["Add sample content"], "Add sample content?"]);
});
await check("1.14 S3 when the sample status can't be read: it says so, with Try again", () => noisy(async () => {
  const p = await open(); let fail = true;
  await p.route("**/api/samples", (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback())); await p.reload(); await at(p, "General");
  const r = row(p, "Sample content"); await r.getByText("Could not read the sample content status.").waitFor();
  fail = false; await r.getByRole("button", { name: "Try again" }).click(); await r.getByRole("button", { name: "Add sample content" }).waitFor();
  for (let i = problems.length - 1; i >= 0; i--) if (problems[i].includes("status of 500")) problems.splice(i, 1);
}));

// ---- About
await check("1.15 About: the version, a link to What's new, the credits; unknown when the version is not known", async () => {
  const p = await open("#/settings/about"), v = row(p, "Version"), out = [/^v\d+\.\d+\.\d+/.test(await v.locator("b").innerText())];
  await v.getByRole("link", { name: "What's new" }).click(); await until(p, "#/whatsnew");
  await p.route("**/api/about", (r) => r.fulfill({ json: { name: "FlowlyStack", version: "unknown" } })); await p.goto(APP + "?again#/settings/about"); await at(p, "About");
  out.push(await row(p, "Version").locator("b").innerText());
  return same(out, [true, "unknown"]);
});

// ---- Updates and Prompt Studio
await check("1.16 1.17 the switches change nothing and ask nothing until Save; Save sends only them", async () => {
  const p = await open("#/settings/studio"), seen = []; p.on("request", (r) => { if (r.url().includes("/api/") && r.method() !== "GET") seen.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData()}`); });
  try {
    await switchOf(p, "Link previews").click(); await wait(500); const before = seen.length;
    await save(p).click(); await toast(p).getByText("Settings saved.").waitFor();
    return same([before, seen, (await settings(p)).sections.studio.link_previews, (await settings(p)).sources["studio.link_previews"]], [0, ['PUT /api/settings/studio {"link_previews":false}'], false, "settings"]);
  } finally { await put(p, "studio", { link_previews: null }); }
});

// ---- Keyboard
const keys = (p) => p.locator("[data-row^='hotkeys.']").evaluateAll((l) => l.map((r) => [r.dataset.row.slice(8), r.querySelector("span").textContent, r.querySelector("button").textContent]));
await check("1.18 22 shortcuts in five groups, with their keys, as the server has them", async () => {
  const p = await open("#/settings/keyboard"), s = await settings(p), out = await keys(p);
  const label = (c) => { const parts = c.split("+"), k = parts.pop(); return `⌘${parts.includes("shift") ? "⇧" : ""}${parts.includes("alt") ? "⌥" : ""}${k === "enter" ? "↵" : k.toUpperCase()}`; };
  return same([out.length, await p.getByRole("heading", { level: 3 }).allInnerTexts(), out.map(([k, , b]) => b === label(s.sections.hotkeys[k]) || k).filter((x) => x !== true), Object.keys(s.defaults.hotkeys).sort().join() === Object.keys(DEFAULT_KEYS).sort().join()], [22, ["Global", "Prompt editor", "Linkshell", "Collections", "Assistant"], [], true]);
});
await check("1.19 press the button, then the keys; Esc, a click elsewhere and a second click cancel; while it waits ⌘K, ⌘⇧B and Esc do nothing else", async () => {
  const p = await open("#/settings/keyboard"), b = keyButton(p, "Tags"), out = [];
  await b.click(); out.push(await b.innerText()); await p.keyboard.press("Escape"); out.push(await b.innerText(), await active(p));
  await b.click(); await p.mouse.click(1000, 120); out.push(await b.innerText());
  await b.click(); await b.click(); out.push(await b.innerText());
  await b.click(); await p.keyboard.press("Meta+k"); await wait(200); out.push(await p.getByRole("dialog").count(), await b.innerText()); await p.keyboard.press("Escape");
  await b.click(); await p.keyboard.press("Meta+Shift+b"); await wait(200); out.push(hash(p), await row(p, "Tags").locator("p[role=status]").innerText()); await p.keyboard.press("Escape");
  await b.click(); await p.keyboard.press("Meta+Shift+Alt+t"); out.push(await b.innerText(), await status(p), await active(p));
  return same(out, ["Press the keys…", "⌘⌥T", "Tags shortcut, press to change", "⌘⌥T", "⌘⌥T", 0, "Press the keys…", "#/settings/keyboard", "Already used by Back to main page.", "⌘⇧⌥T", "1 unsaved change", "Tags shortcut, press to change"]);
});
await check("1.20 S1 refused, and it goes on waiting: reserved keys, keys of another action, keys without Cmd; the allowed pair may share ⌘↵, also by Reset", async () => {
  const p = await open("#/settings/keyboard"), out = [], note = (name) => row(p, name).locator("p[role=status]").innerText();
  const b = keyButton(p, "Search"); await b.click();
  for (const k of ["Meta+c", "Meta+Shift+d", "Shift+x", "Tab"]) { await p.keyboard.press(k); out.push(await note("Search"), await b.innerText()); }
  await p.keyboard.press("Escape");
  await keyButton(p, "Save quick prompt").click(); await p.keyboard.press("Meta+Shift+Alt+q"); await row(p, "Save quick prompt").getByRole("button", { name: "Reset" }).click(); out.push(await keyButton(p, "Save quick prompt").innerText(), await note("Save quick prompt"));
  await keyButton(p, "Mark done").click(); await p.keyboard.press("Meta+Shift+Alt+m"); await keyButton(p, "Mark done").click(); await p.keyboard.press("Meta+Enter"); out.push(await keyButton(p, "Mark done").innerText(), await status(p));
  await keyButton(p, "Save prompt").click(); await p.keyboard.press("Meta+Enter"); out.push(await note("Save prompt"));
  return same(out, ["The browser or text editing already uses that. Try another.", "Press the keys…", "Already used by Properties.", "Press the keys…", "Press Cmd (and optionally Shift or Option/Alt) together with a letter, digit or Enter.", "Press the keys…", "Press Cmd (and optionally Shift or Option/Alt) together with a letter, digit or Enter.", "Press the keys…", "⌘↵", "", "⌘↵", "", "Already used by Save quick prompt (Studio)."]);
});
await check("1.21 after Save the new keys work at once, without a reload, also on badges and in tooltips", async () => {
  const p = await open("#/settings/keyboard"), out = [];
  try {
    await keyButton(p, "Search").click(); await p.keyboard.press("Meta+Shift+y"); await save(p).click(); await toast(p).getByText("Settings saved.").waitFor();
    await p.evaluate(() => { location.hash = "#/prompts"; }); const field = p.getByRole("searchbox", { name: "Search prompts" }); await field.waitFor();
    await p.waitForFunction(() => document.querySelector("section[aria-label=Filters] kbd")?.textContent === "⌘⇧Y");
    await p.keyboard.press("Meta+Shift+y"); out.push(await field.evaluate((e) => e === document.activeElement), await field.getAttribute("title"));
  } finally { await resetKeys(p); }
  return same(out, [true, "Search (⌘⇧Y)"]);
});
await check("1.22 Windows and Linux show Ctrl instead of ⌘, and the recorder takes Ctrl", async () => {
  const p = await open(); await p.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "Win32" })); await p.goto(APP + "?again#/settings/keyboard"); await at(p, "Keyboard");
  const b = keyButton(p, "Tags"), out = [await keyButton(p, "Search").innerText(), await keyButton(p, "Save quick prompt").innerText()];
  await b.click(); await p.keyboard.press("Meta+Shift+t"); out.push(await row(p, "Tags").locator("p[role=status]").innerText()); await p.keyboard.press("Control+Shift+Alt+t"); out.push(await b.innerText());
  return same(out, ["Ctrl+Shift+S", "Ctrl+Enter", "Press Ctrl (and optionally Shift or Option/Alt) together with a letter, digit or Enter.", "Ctrl+Shift+Alt+T"]);
});

// ---- narrow, look
await check("C2 narrow: one choice list of the sections above the rows; it opens the chosen one and asks about unsaved changes first", async () => {
  const p = await open("#/settings/updates", { viewport: { width: 400, height: 850 } }), out = [await nav(p).isVisible()], pick = p.getByRole("combobox", { name: "Section" });
  out.push(await pick.innerText()); await pick.click(); await p.getByRole("option", { name: "Keyboard" }).click(); await at(p, "Keyboard"); out.push(hash(p));
  await keyButton(p, "Tags").click(); await p.keyboard.press("Meta+Shift+Alt+t"); await pick.click(); await p.getByRole("option", { name: "About" }).click();
  await question(p).waitFor(); await answer(p, "Cancel"); out.push(hash(p), await pick.innerText());
  await pick.click(); await p.getByRole("option", { name: "About" }).click(); await answer(p, "Discard"); await at(p, "About"); out.push(hash(p));
  return same(out, [false, "Updates", "#/settings/keyboard", "#/settings/keyboard", "Keyboard", "#/settings/about"]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) await check(`look at ${width} x ${height}: nothing scrolls sideways, no text under 12px, a 34 x 20 switch, controls at the right edge or under the text`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open("#/settings/updates", { viewport: { width, height }, colorScheme }); await switchOf(p, "Show what's new after an update").waitFor();
    out.push(await p.evaluate(() => {
      const sw = document.querySelector("[role=switch]").getBoundingClientRect(), card = document.querySelector("section[aria-labelledby=set-title]").getBoundingClientRect(), small = [...document.querySelectorAll("main *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return [document.documentElement.scrollWidth <= innerWidth, small, sw.width, sw.height, card.right - sw.right < 40 || sw.left - card.left < 40];
    }));
    if (process.env.SHOTS) for (const id of ["general", "keyboard", "updates", "about", "studio"]) { await go(p, `#/settings/${id}`); await p.locator("[data-row]").first().waitFor(); await settled(p); await p.screenshot({ path: `${process.env.SHOTS}/settings-${id}-${width}-${colorScheme}.png` }); }
  }
  return same([...new Set(out.map((x) => JSON.stringify(x)))], [JSON.stringify([true, 0, 34, 20, true])]);
});
