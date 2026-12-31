// The editor of one Library prompt. The numbers are the lines of the agreed list for stage 4 (R3: its repair). It has its own throwaway
// server (8392, the app on 5183) with many prompts (test_server.py --library), because it saves them. Real build. Each check that writes
// takes a prompt of its own: open(n) is the n-th of the list.
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8392, false, false, true);
await serveApp(8392, 5183, false);
const APP = "http://127.0.0.1:5183/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const listed = async (p, n) => (await get(p, "prompts?page_size=60")).items[n];
const saved = (p) => get(p, "prompts/" + p.id);

const main = (p) => p.locator("main"), title = (p) => p.getByRole("textbox", { name: "Title" }), tags = (p) => p.locator("input[data-tags]"), text = (p) => p.locator('textarea[aria-label="Prompt text"]');   // by label, not by role: behind a question it has none
const star = (p) => p.getByRole("button", { name: "Star", exact: true }), back = (p) => main(p).getByRole("button", { name: "Back", exact: true }), save = (p) => main(p).getByRole("button", { name: "Save", exact: true });
const note = (p) => main(p).getByRole("button", { name: /^\+ Note/ }), line = (p) => p.locator("[data-count-line]").innerText(), status = (p) => main(p).locator("section [role=status]:not(.sr-only):not(:empty)");
const says = (p, words) => status(p).filter({ hasText: words }).waitFor().then(() => status(p).innerText());
const dialog = (p, name) => p.getByRole("dialog", { name }), question = (p) => p.getByRole("alertdialog"), gone = (l) => l.waitFor({ state: "hidden" });
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await gone(question(p)); };
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const hash = (p) => new URL(p.url()).hash, until = (p, want) => p.waitForFunction((w) => location.hash === w, want);
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.getAttribute("aria-label") ?? e.textContent; });
const crumb = (p) => p.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current=page]").innerText();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ready = (p) => text(p).waitFor();
/** Opens the n-th prompt of the list by its address. */
async function open(n, options) {
  const p = await signedIn("#/dashboard", options, APP);
  p.id = (await listed(p, n)).id;
  await p.evaluate((id) => { location.hash = "#/prompts/" + id; }, p.id);
  await ready(p);
  return p;
}
/** The list first, then the first row: the way most people come. */
async function fromList(query = "") {
  const p = await signedIn("#/prompts" + query, {}, APP);
  await p.locator("[data-name]").first().click();
  await ready(p);
  p.id = decodeURIComponent(hash(p).split("/")[2]);
  return p;
}
const writes = (p) => { const seen = []; p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/prompts")) seen.push(r.method() + (r.url().endsWith("/text") ? " text" : "")); }); return seen; };

await check("2.3 2.4 2.6 the title, the line under it, tags, text and count are the server's; the breadcrumb ends with the title; opening writes nothing", async () => {
  const p = await open(0), out = [], seen = writes(p), d = await saved(p), sub = await p.locator("[data-sub] > span").allInnerTexts();
  out.push(await title(p).inputValue() === d.title, await tags(p).inputValue() === d.meta.tags.join(", "), await text(p).inputValue() === d.text, sub.slice(0, 3), sub[3].startsWith("Captured ") && sub[3].endsWith(" · " + d.source), await crumb(p) === d.title,
    await line(p) === `${d.text.trim().split(/\s+/).length} words · ${d.text.length} characters`, await text(p).getAttribute("spellcheck"), await status(p).count(), await p.getByRole("heading", { level: 1 }).innerText() === d.title);
  await p.reload(); await ready(p); out.push(seen);
  return same(out, [true, true, true, [d.id, d.project || "unknown", (d.agent || "claude") + (d.model ? " · " + d.model : "")], true, true, true, "false", 0, true, []]);
});
await check("2.7 a changed text asks what changed: Cancel keeps it, Enter saves a new version with the message; the captured original stays", async () => {
  const p = await open(1), out = [], seen = writes(p), before = await saved(p);
  await text(p).fill(before.text + "\nAnd one more line."); out.push((await line(p)).endsWith("· unsaved changes"));
  await save(p).click(); const d = dialog(p, "Save new version"); await d.waitFor(); out.push(await d.getByRole("textbox").evaluate((e) => e === document.activeElement), await d.getByRole("button").allInnerTexts());
  await d.getByRole("button", { name: "Cancel" }).click(); await gone(d); await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Prompt text"); out.push(seen.length);
  await p.keyboard.press("Meta+s"); await d.waitFor(); await d.getByRole("textbox").fill("  Longer  "); await p.keyboard.press("Enter"); await gone(d);
  const said = await says(p, /^Saved · version [0-9a-f]{7}$/), after = await saved(p);
  out.push(said === "Saved · version " + after.revisions[0].short, after.revisions.map((r) => r.message), after.text === before.text + "\nAnd one more line.", after.prompt === before.prompt, await line(p).then((l) => l.includes("unsaved")), seen);
  return same(out, [true, true, ["Cancel", "Save"], 0, true, ["Longer", "Initial version"], true, true, false, ["PUT text"]]);
});
await check("2.5 2.7 the title, tags (doubles removed) and note are saved without a question; an empty title becomes the one made from the text; then nothing to save", async () => {
  const p = await open(2), out = [], seen = writes(p), before = await saved(p);
  await title(p).fill("  A <b>bold</b> heron  "); await tags(p).fill(" heron, pond ,heron,, "); await save(p).click(); out.push(await says(p, "Saved"), await p.getByRole("dialog").count());
  let d = await saved(p); out.push(d.title, d.meta.tags, await title(p).inputValue(), await crumb(p), await main(p).locator("b").count(), seen.splice(0));
  await save(p).click(); out.push(await says(p, "No changes to save"), seen.splice(0));
  await title(p).fill(""); await p.keyboard.press("Meta+s"); await says(p, /^Saved$/); d = await saved(p); out.push(await title(p).inputValue() === d.title, d.title.length > 0 && !d.title.includes("heron"));
  await title(p).fill("x".repeat(300)); await p.keyboard.press("Meta+s"); await says(p, /^Saved$/); out.push((await saved(p)).text === before.text, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return same(out, ["Saved", 0, "A <b>bold</b> heron", ["heron", "pond"], "A <b>bold</b> heron", "A <b>bold</b> heron", 0, ["PATCH"], "No changes to save", [], true, true, true, true]);
});
await check("2.7 twice fast saves once; a save that fails says why and keeps everything typed", async () => {
  const p = await open(3), out = [], seen = writes(p);
  await p.route("**/api/prompts/*", async (r) => { if (r.request().method() === "PATCH") await wait(500); await r.continue(); });
  await title(p).fill("Saved once"); await p.keyboard.press("Meta+s"); await p.keyboard.press("Meta+s"); await save(p).click(); await says(p, /^Saved$/); out.push(seen.splice(0));
  await p.route("**/api/prompts/*/text", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } }));
  await noisy(async () => { await text(p).fill("kept words"); await save(p).click(); await dialog(p, "Save new version").getByRole("textbox").fill("why"); await p.keyboard.press("Enter"); out.push(await says(p, /^Could not save/)); });
  out.push(await text(p).inputValue(), (await line(p)).endsWith("unsaved changes"));
  await save(p).click(); out.push(await dialog(p, "Save new version").getByRole("textbox").inputValue());
  return same(out, [["PATCH"], "Could not save: The disk is full.", "kept words", true, "why"]);
});
await check("2.2 R3 the star is saved at once, both ways, and is not an unsaved edit; one that can't be saved goes back, with a message", async () => {
  const p = await open(4), out = [], on = () => star(p).getAttribute("aria-pressed"), stored = async () => (await saved(p)).meta.starred, was = await stored();
  for (let i = 0; i < 2; i++) { await star(p).click(); await p.waitForTimeout(300); out.push(await on() === String(await stored()), (await stored()) !== was); }
  await noisy(async () => { await p.route("**/api/prompts/*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: {} }) : r.fallback())); await star(p).click(); await toast(p, "Couldn't save the star"); });
  out.push(await on() === String(was), await stored() === was);
  await back(p).click(); await p.getByRole("heading", { level: 1, name: "Prompt Library" }).waitFor(); out.push(await question(p).count());
  return same(out, [true, true, true, false, true, true, 0]);
});
await check("2.5 the Tags key puts the cursor at the end of the tags", async () => {
  const p = await open(5); await tags(p).fill("one, two"); await text(p).click(); await p.keyboard.press("Meta+Alt+t");
  return same(await tags(p).evaluate((e) => [e === document.activeElement, e.selectionStart, e.value.length]), [true, 8, 8]);
});
await check("2.8 the note: button and key, a dot when there is one; Cancel drops it, Done keeps it until Save", async () => {
  const p = await open(6), out = [], seen = writes(p), d = dialog(p, "Note"), dot = () => note(p).locator("[data-dot]").count();
  await send(p, "PATCH", "prompts/" + p.id, { note: "" }); await p.reload(); await ready(p); out.push(await dot());
  await note(p).click(); await d.waitFor(); out.push(await d.getByRole("textbox").evaluate((e) => e === document.activeElement), await d.getByRole("button").allInnerTexts());
  await d.getByRole("textbox").fill("dropped"); await d.getByRole("button", { name: "Cancel" }).click(); await gone(d); out.push(await dot(), await status(p).count());
  await text(p).click(); await p.keyboard.press("Meta+Shift+E"); await d.waitFor(); out.push(await d.getByRole("textbox").inputValue()); await d.getByRole("textbox").fill("Worked well."); await p.keyboard.press("Meta+Enter"); await gone(d);
  out.push(await says(p, /^Note changed/), await dot(), seen.length, (await saved(p)).meta.note); await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Prompt text");
  await p.keyboard.press("Meta+s"); await says(p, /^Saved$/); out.push((await saved(p)).meta.note);
  return same(out, [0, true, ["Cancel", "Done"], 0, 0, "", "Note changed. Press Save to keep it.", 1, 0, "", "Worked well."]);
});
await check("2.9 Copy takes the text on screen, with the tick; a copy that fails says so", async () => {
  const p = await open(7, { permissions: ["clipboard-read", "clipboard-write"] }), out = [], copy = p.getByRole("button", { name: "Copy prompt" });
  await text(p).fill("not saved yet"); await copy.click(); await copy.locator(".lucide-check").waitFor(); out.push(await p.evaluate(() => navigator.clipboard.readText()));
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no")); document.execCommand = () => false; }); await copy.click(); await toast(p, "Could not copy. Select the text and copy it by hand."); out.push(true);
  return same(out, ["not saved yet", true]);
});
await check("2.1 Back and its key return to the same search and page, as the browser's Back would; so does the breadcrumb", async () => {
  const p = await fromList("?show=starred&sort=title&dir=desc"), out = [], list = "#/prompts?show=starred&sort=title&dir=desc", steps = () => p.evaluate(() => navigation.currentEntry.index);
  const at = await steps();
  await back(p).click(); await until(p, list); out.push(await steps() - at);
  await p.locator("[data-name]").first().click(); await ready(p); await text(p).click(); await p.keyboard.press("Meta+Shift+B"); await until(p, list); out.push(true);
  await p.locator("[data-name]").first().click(); await ready(p); await p.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Prompt Library" }).click(); await until(p, list); out.push(true);
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.evaluate((id) => { location.hash = "#/prompts/" + id; }, p.id); await ready(p);
  await back(p).click(); await until(p, list); out.push(true);
  return same(out, [-1, true, true, true]);
});
await check("2.1 opened from a link, with no list seen yet, Back goes to the list", async () => {
  const p = await open(8); await back(p).click(); await until(p, "#/prompts"); await p.locator("[data-name]").first().waitFor();
});
await check("2.10 with unsaved edits, Back, its key, a link and ⌘K ask; Cancel keeps the text; Discard goes; a saved prompt asks nothing", async () => {
  const p = await fromList(), out = [], at = hash(p);
  const ways = [() => back(p).click(), () => p.keyboard.press("Meta+Shift+B"), () => p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Trash" }).click(),
    async () => { await p.keyboard.press("Meta+k"); await p.getByRole("combobox").fill("trash"); await p.keyboard.press("Enter"); }];
  for (const [i, leave] of ways.entries()) {
    if (hash(p) !== at) { await p.evaluate((h) => { location.hash = h; }, at); await ready(p); }
    await title(p).fill("typed " + i); await p.mouse.move(900, 500); await leave(); await question(p).waitFor(); const stayed = hash(p) === at;
    await answer(p, "Cancel"); const kept = await title(p).inputValue();
    await leave(); await answer(p, "Discard"); await p.waitForFunction((h) => location.hash !== h, at);
    out.push([stayed, kept === "typed " + i]);
  }
  await p.evaluate((h) => { location.hash = h; }, at); await ready(p); out.push(await title(p).inputValue() === (await saved(p)).title);
  await title(p).fill("now saved"); await p.keyboard.press("Meta+s"); await says(p, /^Saved$/); await back(p).click(); await p.getByRole("heading", { level: 1, name: "Prompt Library" }).waitFor(); out.push(await question(p).count());
  return same(out, [[true, true], [true, true], [true, true], [true, true], true, 0]);
});
/** The list, then a prompt, with something typed. */
async function typed(query = "?show=starred") { const p = await fromList(query); p.at = hash(p); p.list = "#/prompts" + query; await text(p).fill("half a sentence"); return p; }
const stays = async (p) => { await question(p).waitFor(); return [hash(p) === p.at, await text(p).inputValue()]; };
await check("2.10 Q2 browser Back asks and keeps the text; Cancel, then Back asks again; Discard goes back; Forward returns to the saved text", async () => {
  const p = await typed(), out = [];
  await p.goBack(); out.push(await stays(p)); await answer(p, "Cancel"); out.push(await text(p).inputValue(), hash(p) === p.at);
  await p.goBack(); out.push(await stays(p)); await answer(p, "Discard"); await until(p, p.list); await p.locator("[data-name]").first().waitFor();
  await p.goForward(); await ready(p); out.push(hash(p) === p.at, await text(p).inputValue() === (await saved(p)).text, await question(p).count());
  return same(out, [[true, "half a sentence"], "half a sentence", true, [true, "half a sentence"], true, true, 0]);
});
await check("2.10 Q2 Back pressed again while the question is open changes nothing", async () => {
  const p = await typed(), out = [];
  await p.goBack(); await question(p).waitFor(); await p.goBack(); await wait(500); out.push(await question(p).count(), await stays(p)); await answer(p, "Discard"); await until(p, p.list); out.push(true);
  return same(out, [1, [true, "half a sentence"], true]);
});
await check("2.10 Q2 several steps at once, from the history menu, and Forward, ask too", async () => {
  const p = await signedIn("#/trash", {}, APP), out = [];
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await p.evaluate(() => { location.hash = "#/prompts"; }); await p.locator("[data-name]").first().click(); await ready(p); p.at = hash(p);
  await text(p).fill("half a sentence"); await p.evaluate(() => history.go(-3)); out.push(await stays(p)); await answer(p, "Cancel");
  await p.evaluate(() => history.go(-3)); await question(p).waitFor(); await answer(p, "Discard"); await until(p, "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
  await p.evaluate(() => history.go(3)); await ready(p); await p.goBack(); await p.locator("[data-name]").first().waitFor(); await p.goForward(); await ready(p); await p.goBack(); await p.locator("[data-name]").first().waitFor();
  // Forward away from an edit: the list is ahead
  await p.goBack(); await p.goForward(); await p.goForward(); await ready(p); await p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Trash" }).click(); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
  await p.goBack(); await ready(p); await text(p).fill("half a sentence"); await p.goForward(); out.push(await stays(p)); await answer(p, "Discard"); await until(p, "#/trash");
  return same(out, [[true, "half a sentence"], [true, "half a sentence"]]);
});
await check("2.10 Q2 an address typed by hand asks too; with nothing unsaved nothing is asked; reload warns only with unsaved edits", async () => {
  const p = await typed(), out = [], warned = []; p.on("dialog", (d) => { warned.push(d.type()); d.dismiss(); });
  await p.goto(APP + "#/dashboard"); out.push(await stays(p)); await answer(p, "Cancel");
  await p.evaluate(() => location.reload()); await wait(500); out.push(warned.splice(0));
  await text(p).fill((await saved(p)).text); await p.goBack(); await p.locator("[data-name]").first().waitFor(); out.push(await question(p).count(), hash(p) === p.list);
  await p.goForward(); await ready(p); await p.reload(); await ready(p); out.push(warned);
  await p.goBack(); await p.locator("[data-name]").first().waitFor(); out.push(hash(p) === p.list);
  return same(out, [[true, "half a sentence"], ["beforeunload"], 0, true, [], true]);
});
await check("2.11 a prompt that is gone, and one that can't be loaded, say so; Back still works", () => noisy(async () => {
  const p = await signedIn("#/prompts/20260101-000000-no-such-prompt", {}, APP), out = [];
  await p.getByText("This prompt no longer exists (it may have been moved to the trash).").waitFor(); await back(p).click(); await until(p, "#/prompts");
  await p.route("**/api/prompts/broken", (r) => r.fulfill({ status: 500, json: {} })); await p.evaluate(() => { location.hash = "#/prompts/broken"; }); await p.getByText("Could not load this prompt.").waitFor(); out.push(await text(p).count());
  return same(out, [0]);
}));
await check("2.12 a change of the same prompt elsewhere leaves the open editor alone", async () => {
  const p = await open(9), was = await text(p).inputValue();
  await send(p, "PUT", `prompts/${p.id}/text`, { text: "changed somewhere else", message: "elsewhere" }); await wait(7000);
  return same(await text(p).inputValue(), was);
});
await check("2.13 the page fits the window and the text takes the height that is left; 400 wide without a sideways scroll; day and night", async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
    const p = await open(10, { viewport: { width, height }, colorScheme });
    await text(p).fill("a line\n".repeat(200));
    out.push(await p.evaluate(() => { const m = document.querySelector("main"), t = document.querySelector("textarea"), s = document.querySelector("[data-hotkey=save]").getBoundingClientRect(); return [m.scrollWidth <= m.clientWidth, t.clientHeight >= 150, t.scrollHeight > t.clientHeight, innerWidth === 400 || (m.scrollHeight <= m.clientHeight && s.bottom <= innerHeight)]; }));
    if (process.env.SHOTS) { await text(p).fill((await saved(p)).text); await p.screenshot({ path: `${process.env.SHOTS}/editor-${width}-${colorScheme}.png` }); }
  }
  return same(out, Array(6).fill([true, true, true, true]));
});
await check("2.2 2.7 touch: the star, Note and Save answer to a tap", async () => {
  const p = await open(11, { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } }), was = await star(p).getAttribute("aria-pressed");
  await star(p).tap(); await note(p).tap(); await dialog(p, "Note").getByRole("textbox").fill("tapped"); await dialog(p, "Note").getByRole("button", { name: "Done" }).tap(); await gone(dialog(p, "Note"));
  await save(p).tap(); await says(p, /^Saved$/); const d = await saved(p);
  return same([String(d.meta.starred) !== was, d.meta.note], [true, "tapped"]);
});
