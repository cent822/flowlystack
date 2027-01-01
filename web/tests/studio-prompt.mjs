// One Studio prompt and a new one. The numbers are the lines of the agreed list for stage 5 (S5-R4: its repair). It has its own throwaway
// server (8395, the app on 5196), because it makes and saves prompts. Real build. Each check makes the prompt it writes to.
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8395, false, false, true);
await serveApp(8395, 5196, false);
const APP = "http://127.0.0.1:5196/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const saved = (p) => get(p, "studio/" + p.id);
/** A property of the saved prompt by its key (the note is a property too). */
const propOf = (d, key) => d.meta.properties.find((x) => x.key === key)?.value;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const main = (p) => p.locator("main"), title = (p) => p.getByRole("textbox", { name: "Title" }), tags = (p) => p.locator("input[data-tags]"), text = (p) => p.locator('textarea[aria-label="Prompt text"]');
const button = (p, name) => main(p).getByRole("button", { name, exact: true }), save = (p) => button(p, "Save"), back = (p) => button(p, "Back");
const chosen = (p) => p.getByRole("group", { name: "Status" }).locator("button[aria-pressed=true]").innerText(), pick = (p, name) => p.getByRole("group", { name: "Status" }).getByRole("button", { name }).click();
const hint = (p) => main(p).getByText("You are changing a Final prompt.");
const status = (p) => main(p).locator("section [role=status]:not(.sr-only):not(:empty)"), says = (p, words) => status(p).filter({ hasText: words }).waitFor().then(() => status(p).innerText());
const dialog = (p, name) => p.getByRole("dialog", { name }), question = (p) => p.getByRole("alertdialog"), gone = (l) => l.waitFor({ state: "hidden" });
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await gone(question(p)); };
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const hash = (p) => new URL(p.url()).hash, until = (p, want) => p.waitForFunction((w) => location.hash === w, want);
const crumb = (p) => p.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current=page]").innerText();
const writes = (p) => { const seen = []; p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/studio")) seen.push(r.method() + (r.url().endsWith("/text") ? " text" : "")); }); return seen; };
const focusOn = (p, label) => p.waitForFunction((l) => document.activeElement?.getAttribute("aria-label") === l, label);
const props = (p) => dialog(p, "Properties"), names = (p) => props(p).locator("input[aria-label='Property name']"), values = (p) => props(p).locator("textarea[aria-label='Property value']");
const propsButton = (p) => main(p).getByRole("button", { name: /^Properties/ }), done = (p) => props(p).getByRole("button", { name: "Done" }).click();
const pairs = async (p) => { const n = await names(p).all(), v = await values(p).all(); return Promise.all(n.map(async (x, i) => [await x.inputValue(), await v[i].inputValue()])); };

const WORDS = "Name the colours of {{subject}}.";
/** Makes a prompt, changes it as asked, and opens it. */
async function open(change, options, body = {}) {
  const p = await signedIn("#/dashboard", options, APP);
  p.id = (await send(p, "POST", "studio", { title: "Pond colour namer", text: WORDS, tags: ["writing"], ...body })).id;
  if (change) await send(p, "PATCH", "studio/" + p.id, change);
  await p.evaluate((id) => { location.hash = "#/studio/" + id; }, p.id);
  await text(p).waitFor();
  return p;
}
async function fresh(options) {
  const p = await signedIn("#/studio/new", options, APP);
  await text(p).waitFor();
  return p;
}

await check("2.1 a new prompt: the words, the cursor in the title, the count, the breadcrumb; no star, versions or Properties", async () => {
  const p = await fresh(), out = [await title(p).evaluate((e) => e === document.activeElement), await title(p).getAttribute("placeholder"), await p.locator("[data-sub] > span").allInnerTexts(), await text(p).getAttribute("placeholder"), await crumb(p), await p.locator("[data-count-line]").innerText()];
  await text(p).fill("three short words"); out.push(await p.locator("[data-count-line]").innerText(), await main(p).getByRole("button", { name: /^(Star|Properties|More actions|\+ Note|Copy)/ }).count());
  return same(out, [true, "Title (optional)", ["New prompt", "Not saved yet"], "Write the prompt. Use {{name}} for a part that changes each time.", "New prompt", "0 words · 0 characters", "3 words · 17 characters", 0]);
});
await check("2.2 2.3 no text is refused and nothing is written; ⌘S from the tags saves; the address is replaced, so Back goes to the list", async () => {
  const p = await signedIn("#/studio", {}, APP), out = [], seen = writes(p);
  await p.locator("[data-hotkey=new]").click(); await text(p).waitFor(); await title(p).fill("  A new heron  "); await tags(p).fill("pond, pond ,heron"); await save(p).click();
  out.push(await says(p, "Write some text first"), seen.length); await focusOn(p, "Prompt text");
  await text(p).fill("Count the herons."); await tags(p).focus(); await p.keyboard.press("Meta+s");
  await p.waitForFunction(() => location.hash.startsWith("#/studio/ps-")); await toast(p, "Prompt created."); await button(p, "Star").waitFor();
  p.id = hash(p).split("/")[2]; const d = await saved(p); out.push(d.title, d.meta.tags, d.text, await question(p).count(), seen);
  await p.goBack(); await p.getByRole("heading", { level: 1, name: "Prompt Studio" }).waitFor(); await p.getByRole("link", { name: "A new heron" }).waitFor(); out.push(hash(p));
  return same(out, ["Write some text first", 0, "A new heron", ["pond", "heron"], "Count the herons.", 0, ["POST"], "#/studio"]);
});
await check("2.2 2.3 a save that fails says why and keeps everything; two fast saves make one prompt", async () => {
  const p = await fresh(), out = [], seen = writes(p);
  await noisy(async () => { await p.route("**/api/studio", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } })); await text(p).fill("kept words"); await save(p).click(); out.push(await says(p, /^Could not save/), await text(p).inputValue()); await p.unroute("**/api/studio"); });
  seen.splice(0);
  await p.route("**/api/studio", async (r) => { await wait(500); await r.continue(); }); await p.keyboard.press("Meta+s"); await p.keyboard.press("Meta+s"); await p.waitForFunction(() => location.hash.startsWith("#/studio/ps-")); out.push(seen);
  return same(out, ["Could not save: The disk is full.", "kept words", ["POST"]]);
});
await check("2.4 unsaved new text: Back, a link and the browser's Back ask; Cancel keeps it; reload warns; an empty form asks nothing", async () => {
  const p = await signedIn("#/studio", {}, APP), out = [], warned = []; p.on("dialog", (d) => { warned.push(d.type()); d.dismiss(); });
  await p.locator("[data-hotkey=new]").click(); await text(p).waitFor(); await back(p).click(); await until(p, "#/studio"); out.push(await question(p).count());
  await p.locator("[data-hotkey=new]").click(); await text(p).waitFor(); await tags(p).fill("half");
  for (const leave of [() => back(p).click(), () => p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Trash" }).click(), () => p.goBack()]) { await leave(); await question(p).waitFor(); await answer(p, "Cancel"); out.push(hash(p), await tags(p).inputValue()); }
  await p.evaluate(() => location.reload()); await wait(500); out.push(warned);
  await p.goBack(); await answer(p, "Discard"); await until(p, "#/studio");
  return same(out, [0, "#/studio/new", "half", "#/studio/new", "half", "#/studio/new", "half", ["beforeunload"]]);
});

await check("2.5 2.6 the star, title, id and date, tags and breadcrumb are the server's; Derived from links to the Library prompt, or says it is gone", async () => {
  const p = await open(), out = [], d = await saved(p), sub = await p.locator("[data-sub] > span").allInnerTexts();
  out.push(await title(p).inputValue(), await tags(p).inputValue(), await crumb(p), sub.length, sub[0] === p.id, sub[1].startsWith("Created "), await button(p, "Star").getAttribute("aria-pressed"), await main(p).getByRole("button", { name: /\+ Note|Trash/ }).count(), d.text === await text(p).inputValue());
  await button(p, "Star").click(); await wait(300); out.push((await saved(p)).meta.starred);
  const source = (await get(p, "prompts?page_size=1")).items[0], copy = (await send(p, "POST", "studio", { from_library: source.id })).id;
  await p.evaluate((id) => { location.hash = "#/studio/" + id; }, copy); await p.getByText("Derived from").waitFor();
  const link = p.locator("[data-sub] a"); out.push(await link.getAttribute("href") === "#/prompts/" + source.id, await link.innerText() === source.title);
  await p.route("**/api/studio/" + copy, async (r) => { const a = await (await r.fetch()).json(); a.derived_from.title = null; await r.fulfill({ json: a }); });
  await p.reload(); await p.getByText("Derived from").waitFor(); out.push((await p.locator("[data-sub] > span").last().innerText()));
  return same(out, ["Pond colour namer", "writing", "Pond colour namer", 2, true, true, "false", 0, true, true, true, true, "Derived from a Library prompt (no longer in the Library)"]);
});
await check("2.7 status is chosen on screen and written by Save, without a question; leaving with it unsaved asks", async () => {
  const p = await open(), out = [await chosen(p)], seen = writes(p);
  await pick(p, "Refined"); out.push(await chosen(p), seen.length);
  await back(p).click(); await question(p).waitFor(); await answer(p, "Cancel"); out.push(await chosen(p));
  await save(p).click(); out.push(await says(p, "Saved"), await dialog(p, "Save new version").count(), (await saved(p)).meta.status, seen.splice(0));
  await pick(p, "Final"); await back(p).click(); await answer(p, "Discard"); out.push((await saved(p)).meta.status);
  return same(out, ["Draft", "Refined", 0, "Refined", "Saved", 0, "refined", ["PATCH"], "refined"]);
});
await check("2.8 the Final hint shows while the words differ; Mark as Refined takes it away and Save writes both", async () => {
  const p = await open({ status: "final" }), out = [await hint(p).count()];
  await text(p).fill(WORDS + " Briefly."); out.push(await hint(p).count()); await text(p).fill(WORDS); out.push(await hint(p).count());
  await text(p).fill(WORDS + " Briefly."); await button(p, "Mark as Refined").click(); out.push(await hint(p).count(), await chosen(p));
  await save(p).click(); await dialog(p, "Save new version").getByRole("textbox").fill("shorter"); await p.keyboard.press("Enter"); await says(p, /^Saved · version/);
  const d = await saved(p); out.push(d.meta.status, d.text, d.revisions.map((r) => r.message));
  return same(out, [0, 1, 0, 0, "Refined", "refined", WORDS + " Briefly.", ["shorter", "Created"]]);
});
await check("2.9 S5-R4 an emptied prompt is not saved: nothing at all is written; a stored empty one can still be renamed", async () => {
  const p = await open(), out = [], seen = writes(p);
  await title(p).fill("Other title"); await pick(p, "Final"); await text(p).fill("  \n "); await p.keyboard.press("Meta+s");
  out.push(await says(p, "Write some text first"), await dialog(p, "Save new version").count(), seen.length, await title(p).inputValue());
  await send(p, "PUT", `studio/${p.id}/text`, { text: "", message: "emptied" }); await back(p).click(); await answer(p, "Discard"); await p.evaluate((id) => { location.hash = "#/studio/" + id; }, p.id); await text(p).waitFor();
  seen.splice(0); await title(p).fill("Still renamed"); await save(p).click(); await says(p, "Saved"); const d = await saved(p); out.push(d.title, d.text, seen);
  return same(out, ["Write some text first", 0, 0, "Other title", "Still renamed", "", ["PATCH"]]);
});
await check("2.10 versions work on a Studio prompt: older, compare, delete, edit as new, Copy", async () => {
  const p = await open(null, { permissions: ["clipboard-read", "clipboard-write"] }), out = [];
  await send(p, "PUT", `studio/${p.id}/text`, { text: "second words", message: "Second" }); await send(p, "PUT", `studio/${p.id}/text`, { text: "third words", message: "Third" }); await p.reload(); await text(p).waitFor();
  const revs = (await saved(p)).revisions, versions = main(p).locator("[data-versions]"), menu = dialog(p, "Versions"), row = (h) => menu.locator(`[data-version="${h}"]`);
  await versions.click(); await row(revs[2].hash).locator("button").first().click(); await main(p).locator("[data-old]").waitFor(); out.push(await main(p).locator("[data-old]").innerText(), await propsButton(p).count(), await save(p).count());
  await p.getByRole("button", { name: "Copy prompt" }).click(); await wait(100); out.push(await p.evaluate(() => navigator.clipboard.readText()));
  await button(p, "Compare to current").click(); await main(p).locator("[data-diff]").waitFor(); await button(p, "Close compare").click();
  await versions.click(); await row(revs[1].hash).getByRole("button", { name: /^Delete/ }).click(); await answer(p, "Delete"); await toast(p, "Version deleted."); await p.keyboard.press("Escape"); out.push((await saved(p)).revisions.length);
  await versions.click(); await row(revs[2].hash).locator("button").first().click(); await button(p, "Edit as new version").click(); await text(p).waitFor(); out.push(await text(p).inputValue(), await status(p).innerText());
  return same(out, [WORDS, 0, 0, WORDS, 2, WORDS, "Loaded into the editor. Save to make it a new version."]);
});

// Chrome's Save dialog, faked: what was asked for and written is kept on the page
const fakePicker = () => { window.saved = []; window.showSaveFilePicker = async (o) => { const f = { name: o.suggestedName, types: o.types, body: "" }; window.saved.push(f); return { createWritable: async () => ({ write: async (b) => { f.body += b; }, close: async () => {} }) }; }; };
const exportAll = async (p) => { for (const name of ["JSON (.json)", "Plain text (.txt)", "Markdown (.md)"]) { await button(p, "More actions").click(); await p.getByRole("menuitem", { name }).click(); await wait(150); } return p.evaluate(() => window.saved.splice(0)); };
/** One header line as the released app wrote it (tag v0.2.3, frontend/js/studio.js `yamlField`): a single line is a quoted string, several lines a YAML block. */
function yamlField(key, value) {
  const k = /^[A-Za-z_][\w-]*$/.test(key) ? key : JSON.stringify(key), v = value.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  if (!v.includes("\n") || /^\s/.test(v)) return `${k}: ${JSON.stringify(v)}`;
  return `${k}: |-\n` + v.split("\n").map((l) => (l ? "  " + l : "")).join("\n");
}
/** The three files as the released app wrote them (tag v0.2.3, frontend/js/editor.js `exportBody` with the Studio's `exportFront` and `exportJson`, written out here by hand: the old page can no longer be run), except the note (since 0.3.1): not a line of the Markdown header and not in the JSON `properties`, it goes under the text of the Markdown and plain text files after a `---` line. `shown` is what is on the screen: title, tags, text and status, saved or not. */
function files(d, shown) {
  const { title, tags, text, status } = shown, all = d.meta.properties, id = (k) => k.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/^when_to_use(_it)?$/, "use_when"), field = (k) => all.find((x) => id(x.key) === k)?.value ?? "", props = all.filter((x) => id(x.key) !== "note");
  const note = field("note").replace(/\r\n/g, "\n").replace(/\n+$/, ""), under = (t) => (note.trim() ? t + (t.endsWith("\n") ? "" : "\n") + "\n---\n\n" + note + "\n" : t);
  const slug = d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "prompt", version = d.revisions[0]?.short ?? "original";
  const front = ["---", `title: ${JSON.stringify(title)}`, ...(tags.length ? [`tags: ${JSON.stringify(tags)}`] : []), `status: ${JSON.stringify(status)}`, ...props.filter((x) => x.value.trim()).map((x) => yamlField(x.key, x.value)), "---", ""].join("\n");
  const json = JSON.stringify({ id: d.id, title, text, tags, note: d.meta.note, starred: d.meta.starred, status, purpose: field("purpose"), use_when: field("use_when"), target: field("target"), example: field("example"),
    properties: Object.fromEntries(props.map((x) => [x.key, x.value])), variables: d.variables, derived_from: d.derived_from ?? null, created: new Date(d.ts * 1000).toISOString(), version }, null, 2) + "\n";
  const kinds = [["JSON", { "application/json": [".json"] }, ".json"], ["Plain text", { "text/plain": [".txt"] }, ".txt"], ["Markdown", { "text/markdown": [".md"] }, ".md"]], bodies = [json, under(text), front + "\n" + under(text + (text.endsWith("\n") ? "" : "\n"))];
  return kinds.map(([label, accept, ext], i) => ({ name: slug + ext, types: [{ description: label, accept }], body: bodies[i] }));
}
const onScreen = async (p) => ({ title: (await title(p).inputValue()).trim(), tags: [...new Set((await tags(p).inputValue()).split(",").map((t) => t.trim()).filter(Boolean))], text: await text(p).inputValue(), status: (await chosen(p)).toLowerCase() });
await check("2.11 export: the three files are those the released app wrote (as saved, with unsaved edits, with a status not yet saved): names, types, and every byte of the text", async () => {
  // Until step 3 of stage 11 this was compared with the released page running on the same server; the old app is gone, so the expected files are written out from its code (tag v0.2.3).
  const p = await open({ status: "refined", starred: true, properties: [{ key: "purpose", value: "Name colours: 5 & more" }, { key: "When to use", value: "Mornings.\nAnd evenings.\n\n" }, { key: "note", value: "  indented\nnext" }, { key: "my key: odd", value: "\"quoted\"" }, { key: "empty", value: "" }] }, {}, { title: "Quiet “pond” colours!" });
  await p.evaluate(fakePicker);
  const d = await saved(p), both = async () => same(await exportAll(p), files(d, await onScreen(p))), out = [await both()];
  await title(p).fill("  Typed, not saved  "); await text(p).fill("typed\ntext\n"); await tags(p).fill("one, two ,one"); out.push(await both());
  await pick(p, "Final"); out.push(await both());
  return same(out, [true, true, true]);
});

const button_ = (p, name) => props(p).getByRole("button", { name, exact: true }).click();
await check("2.12 2.13 Properties: the count, the key, one empty row when there are none, suggestions, Enter goes to the value, empty rows are dropped", async () => {
  const p = await open(), out = [await propsButton(p).innerText().then((t) => t.startsWith("Properties") && !t.includes("("))];
  await text(p).click(); await p.keyboard.press("Meta+Shift+D"); await props(p).waitFor(); out.push(await pairs(p));
  await names(p).first().click(); await p.getByRole("option").first().waitFor(); out.push(await p.getByRole("option").allInnerTexts());
  await p.getByRole("option", { name: "target" }).click(); await values(p).first().fill("Claude");
  await button_(p, "Add property"); await focusOn(p, "Property name"); await p.keyboard.type("season"); await p.keyboard.press("Enter"); await focusOn(p, "Property value"); out.push(await props(p).count()); await p.keyboard.type("autumn");
  await button_(p, "Add property"); await done(p); await gone(props(p)); await toast(p, "Properties saved.");
  out.push((await saved(p)).meta.properties, await propsButton(p).innerText().then((t) => t.startsWith("Properties (2)"))); await focusOn(p, "Prompt text");
  await propsButton(p).click(); await props(p).waitFor(); await props(p).getByRole("button", { name: "Remove this property" }).first().click(); await props(p).getByRole("button", { name: "Cancel" }).click(); await gone(props(p)); out.push((await saved(p)).meta.properties.length);
  return same(out, [true, [["", ""]], ["purpose", "target", "use_when", "example"], 1, [{ key: "target", value: "Claude" }, { key: "season", value: "autumn" }], true, 2]);
});
await check("2.14 refused with the same words: a value without a name, a name twice, title, tags or status; nothing is written", async () => {
  const p = await open(), out = [], seen = writes(p), why = () => props(p).getByRole("alert").innerText();
  await propsButton(p).click(); await props(p).waitFor();
  await values(p).first().fill("x"); await done(p); out.push(await why());
  for (const name of ["Tags", "status", "title", "Note"]) { await names(p).first().fill(name); await p.keyboard.press("Tab"); await done(p); out.push(await why()); }
  await names(p).first().fill("Use when"); await p.keyboard.press("Escape"); await button_(p, "Add property"); await names(p).nth(1).fill("when to use"); await p.keyboard.press("Tab"); await done(p); out.push(await why(), seen.length);
  return same(out, ["Give each property a name.", "“Tags” is already in every export: title, tags and status are added for you.", "“status” is already in every export: title, tags and status are added for you.", "“title” is already in every export: title, tags and status are added for you.", "“Note” has its own window: use Notes & pictures.", "“when to use” appears twice.", 0]);
});
await check("2.15 Done writes only the properties: unsaved text, title, tags and status stay; when it fails Save tries again", async () => {
  const p = await open(), out = [], seen = writes(p);
  await title(p).fill("Typed"); await text(p).fill("typed words"); await tags(p).fill("typed"); await pick(p, "Final");
  await propsButton(p).click(); await names(p).first().fill("purpose"); await values(p).first().fill("Worked."); await done(p); await toast(p, "Properties saved.");
  let d = await saved(p); out.push(propOf(d, "purpose"), d.title, d.text, d.meta.status, await title(p).inputValue(), await text(p).inputValue(), await tags(p).inputValue(), await chosen(p), seen.splice(0));
  await save(p).click(); await dialog(p, "Save new version").getByRole("textbox").fill(""); await p.keyboard.press("Enter"); await says(p, /^Saved · version/); d = await saved(p); out.push(propOf(d, "purpose"), d.meta.properties.length);
  await noisy(async () => {
    await p.route("**/api/studio/ps-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "disk full" } }) : r.fallback()));
    await propsButton(p).click(); await values(p).first().fill("Kept."); await done(p); out.push(await says(p, /^Could not save the properties/)); await p.unroute("**/api/studio/ps-*");
  });
  out.push(propOf(await saved(p), "purpose")); await back(p).click(); await question(p).waitFor(); await answer(p, "Cancel");
  await save(p).click(); await says(p, "Saved"); out.push(propOf(await saved(p), "purpose"));
  return same(out, ["Worked.", "Pond colour namer", WORDS, "draft", "Typed", "typed words", "typed", "Final", ["PATCH"], "Worked.", 1, "Could not save the properties (disk full). Press Save to try again.", "Worked.", "Kept."]);
});
await check("2.16 Back and ⌘⇧B return to the list, the same place, and the list shows what was changed", async () => {
  const p = await signedIn("#/studio?status=draft", {}, APP), out = [];
  const first = p.locator("[aria-label='Studio prompts'] [data-name]").first(); await first.click(); await text(p).waitFor();
  await title(p).fill("Renamed on its page"); await save(p).click(); await says(p, "Saved"); await back(p).click(); await until(p, "#/studio?status=draft"); await p.getByRole("link", { name: "Renamed on its page" }).waitFor();
  await first.click(); await text(p).click(); await p.keyboard.press("Meta+Shift+B"); await until(p, "#/studio?status=draft"); out.push(true);
  return same(out, [true]);
});
await check("2.17 a prompt that is gone, and one that can't be loaded, say so; Back still works", () => noisy(async () => {
  const p = await signedIn("#/studio/ps-000000000000", {}, APP), out = [];
  await p.getByText("This prompt no longer exists (it may have been moved to the trash).").waitFor(); await back(p).click(); await until(p, "#/studio");
  await p.route("**/api/studio/ps-broken", (r) => r.fulfill({ status: 500, json: {} })); await p.evaluate(() => { location.hash = "#/studio/ps-broken"; }); await p.getByText("Could not load this prompt.").waitFor(); out.push(await text(p).count());
  return same(out, [0]);
}));
await check("2.19 the note is not a property of this window: not listed, not counted, kept by Done; in the files it goes under the text after ---, and with no note nothing is added", async () => {
  const NOTE = "Use in the morning.", p = await open({ properties: [{ key: "purpose", value: "Colours" }, { key: "Note", value: NOTE }] }), out = [await propsButton(p).innerText().then((t) => t.startsWith("Properties (1)"))];
  await propsButton(p).click(); await props(p).waitFor(); out.push(await pairs(p));
  await values(p).first().fill("Colours of dawn"); await done(p); await toast(p, "Properties saved.");
  const d = await saved(p); out.push(d.meta.properties, d.meta.note);
  await p.evaluate(fakePicker); const [json, txt, md] = await exportAll(p), j = JSON.parse(json.body);
  out.push(txt.body === WORDS + "\n\n---\n\n" + NOTE + "\n", md.body.endsWith(WORDS + "\n\n---\n\n" + NOTE + "\n"), md.body.includes("note:"), md.body.includes("purpose: \"Colours of dawn\""), j.note, Object.keys(j.properties));
  const q = await open(); await q.evaluate(fakePicker); const [, plain, marked] = await exportAll(q);
  out.push(plain.body === WORDS, marked.body.endsWith("\n" + WORDS + "\n"), marked.body.split("\n---\n").length);
  return same(out, [true, [["purpose", "Colours"]], [{ key: "purpose", value: "Colours of dawn" }, { key: "Note", value: NOTE }], NOTE, true, true, false, true, NOTE, ["purpose"], true, true, 2]);
});
await check("2.18 ⌘K Edit prompt properties opens the dialog on a prompt, also over an older version; elsewhere it opens the list", async () => {
  const p = await open(), out = [], run = async () => { await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("edit prompt properties"); await p.keyboard.press("Enter"); };
  await run(); await props(p).waitFor(); out.push(hash(p) === "#/studio/" + p.id); await p.keyboard.press("Escape"); await gone(props(p));
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await run(); await until(p, "#/studio"); out.push(await props(p).count());
  return same(out, [true, 0]);
});

for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: fits the window, Save on screen, nothing under 12px, no sideways scroll`, async () => {
  const out = [];
  const p = await open({ status: "final", properties: [{ key: "purpose", value: "a line\n".repeat(30) }] }, { viewport: { width, height }, colorScheme });
  const read = () => p.evaluate(() => { const m = document.querySelector("main"), s = document.querySelector("[data-hotkey=save]").getBoundingClientRect(), t = document.querySelector("textarea[aria-label='Prompt text']");
    const small = [...m.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    return [m.scrollWidth <= m.clientWidth, t.clientHeight >= 100, small, innerWidth === 400 || s.bottom <= innerHeight, s.right <= innerWidth]; });
  out.push(await read()); await text(p).fill("a line\n".repeat(80)); out.push(await read());
  if (process.env.SHOTS) { await text(p).fill(WORDS); await p.screenshot({ path: `${process.env.SHOTS}/prompt-${width}-${colorScheme}.png` }); }
  await propsButton(p).click(); await props(p).waitFor(); await wait(300);
  out.push(await props(p).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && [...e.querySelectorAll("*")].every((x) => x.getBoundingClientRect().right <= r.right + 1); }));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/properties-${width}-${colorScheme}.png` });
  await p.keyboard.press("Escape"); await gone(props(p)); await text(p).fill(WORDS); await p.evaluate(() => { location.hash = "#/studio/new"; }); await answer(p, "Discard").catch(() => {}); await p.getByPlaceholder("Title (optional)").waitFor();
  out.push(await p.evaluate(() => { const m = document.querySelector("main"); return m.scrollWidth <= m.clientWidth; }));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/new-${width}-${colorScheme}.png` });
  return same(out, [[true, true, 0, true, true], [true, true, 0, true, true], true, true]);
});
await check("2.2 2.7 2.13 touch: status, Properties, Done and Save answer to a tap", async () => {
  const p = await open(null, { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  await p.getByRole("group", { name: "Status" }).getByRole("button", { name: "Refined" }).tap(); await propsButton(p).tap(); await values(p).first().fill("tapped"); await names(p).first().fill("purpose"); await p.keyboard.press("Tab"); await props(p).getByRole("button", { name: "Done" }).tap(); await toast(p, "Properties saved.");
  await save(p).tap(); await says(p, "Saved"); const d = await saved(p);
  return same([d.meta.status, propOf(d, "purpose")], ["refined", "tapped"]);
});
