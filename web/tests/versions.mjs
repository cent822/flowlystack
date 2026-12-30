// Versions and export of one Library prompt. The numbers are the lines of the agreed list for stage 4 (R4 to R6: its repairs). It has its
// own throwaway server (8393, the app on 5194), because it saves and deletes versions. Real build. Each check takes a prompt of its own:
// open(n) is the n-th of the list, given two more versions first.
import { readFile } from "node:fs/promises";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8393, false, false, true);
await serveApp(8393, 5194, false);
const APP = "http://127.0.0.1:5194/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const saved = (p) => get(p, "prompts/" + p.id);

const main = (p) => p.locator("main"), text = (p) => p.locator('textarea[aria-label="Prompt text"]'), title = (p) => p.getByRole("textbox", { name: "Title" });
const button = (p, name) => main(p).getByRole("button", { name, exact: true }), versions = (p) => main(p).locator("[data-versions]"), menu = (p) => p.getByRole("dialog", { name: "Versions" });
const row = (p, hash) => menu(p).locator(`[data-version="${hash}"]`), pickRow = (p, hash) => row(p, hash).locator("button").first(), old = (p) => main(p).locator("[data-old]");
const question = (p) => p.getByRole("alertdialog"), gone = (l) => l.waitFor({ state: "hidden" });
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await gone(question(p)); };
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const status = (p) => main(p).locator("section [role=status]:not(.sr-only):not(:empty)").innerText();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const more = async (p, n) => { await p.getByRole("button", { name: "More actions" }).click(); await p.getByRole("menuitem", { name: n }).click(); };

const FIRST = "Name five quiet colours for a koi pond.\n\nOne line each, with a reason.\nKeep it short.";
const LAST = "Name five quiet colours for a koi pond in autumn.\n\nOne line each, with a reason.\nKeep it short. <b>as text</b>";
// Prompts nobody has edited, in an order that does not change when they are: by when they were captured
let untouched;
const unedited = async (p) => (untouched ??= (await get(p, "prompts?page_size=100&sort=created")).items.filter((x) => !x.edited).map((x) => x.id));
/** Opens the n-th prompt with three versions: captured, "Five <i>colours</i>" and "Autumn". */
async function open(n, options, plain) {
  const p = await signedIn("#/dashboard", options, APP);
  p.id = (await unedited(p))[n];
  if (!plain) {
    await send(p, "PUT", `prompts/${p.id}/text`, { text: FIRST, message: "Five <i>colours</i>" });
    await send(p, "PUT", `prompts/${p.id}/text`, { text: LAST, message: "Autumn" });
  }
  await p.evaluate((id) => { location.hash = "#/prompts/" + id; }, p.id);
  await text(p).waitFor();
  p.revs = (await saved(p)).revisions;
  return p;
}
/** Picks the version `i` places down the list (0 is the current one). */
async function show(p, i) { await versions(p).click(); await pickRow(p, p.revs[i].hash).click(); await (i ? old(p) : text(p)).waitFor(); }

await check("3.1 the version menu: Original for a prompt never edited; else each version with message and age, the current one marked and without a trash icon", async () => {
  const p = await open(0, {}, true), out = [await versions(p).innerText()];
  await versions(p).click(); out.push((await menu(p).locator("li").allInnerTexts()).map((t) => /original\s*Captured prompt\s*.+ago|original\s*Captured prompt\s*just now/.test(t)));
  const q = await open(1); out.push(await versions(q).innerText() === `${q.revs[0].short} · current`);
  await versions(q).click(); const rows = await menu(q).locator("[data-version]").allInnerTexts();
  out.push(rows.map((t, i) => t.includes(q.revs[i].short) && t.includes(q.revs[i].message) && /ago|just now/.test(t)), rows.map((t) => t.includes("· current")), await menu(q).getByRole("button", { name: /^Delete version/ }).count(), await row(q, q.revs[0].hash).getByRole("button", { name: /^Delete/ }).count(), await menu(q).locator("i").count());
  await q.keyboard.press("Escape"); await gone(menu(q));
  return same(out, ["Original", [true], true, [true, true, true], [true, false, false], 2, 0, 0]);
});
await check("3.2 an older version: its text, read only, with what it is; no Save or Note; the current one brings back the editor with what was typed", async () => {
  const p = await open(2, { permissions: ["clipboard-read", "clipboard-write"] }), out = [], writes = []; p.on("request", (r) => { if (r.method() !== "GET") writes.push(r.method()); });
  await text(p).fill("not saved"); await show(p, 1);
  out.push(await old(p).innerText() === FIRST, await text(p).count(), await versions(p).innerText() === p.revs[1].short, await main(p).getByText("Viewing an older version. Nothing changes until you edit it as a new version.").count(),
    (await main(p).locator("[data-old-line]").innerText()).startsWith(p.revs[1].short + " · ") && (await main(p).locator("[data-old-line]").innerText()).endsWith(" · Five <i>colours</i>"),
    await button(p, "Save").count(), await main(p).getByRole("button", { name: /^\+ Note/ }).count(), await main(p).locator("i").count());
  await p.keyboard.press("Meta+s"); await p.keyboard.press("Meta+Shift+E"); await wait(300); out.push(await p.getByRole("dialog").count());
  await p.getByRole("button", { name: "Copy prompt" }).click(); await main(p).locator(".lucide-check").waitFor(); out.push(await p.evaluate(() => navigator.clipboard.readText()) === FIRST);
  await show(p, 0); out.push(await text(p).inputValue(), writes);
  return same(out, [true, 0, true, 1, true, 0, 0, 0, 0, true, "not saved", []]);
});
await check("3.2 R4 an older version that can't be loaded says so, and the editor stays; a slow one does not replace what was picked after it", async () => {
  const p = await open(3), out = [];
  await noisy(async () => { await p.route("**/api/prompts/*/revisions/*", (r) => r.fulfill({ status: 500, json: {} })); await versions(p).click(); await pickRow(p, p.revs[1].hash).click(); await toast(p, "Couldn't load this version"); });
  out.push(await text(p).inputValue() === LAST);
  await p.unroute("**/api/prompts/*/revisions/*");
  await p.route(`**/revisions/${p.revs[1].hash}`, async (r) => { await wait(1000); await r.continue(); });
  await versions(p).click(); await pickRow(p, p.revs[1].hash).click(); await show(p, 2); await wait(1300); out.push(await versions(p).innerText() === p.revs[2].short);
  await show(p, 0); await versions(p).click(); await pickRow(p, p.revs[1].hash).click(); await versions(p).click(); await pickRow(p, p.revs[0].hash).click(); await wait(1300); out.push(await old(p).count(), await text(p).count());
  return same(out, [true, true, 0, 1]);
});
await check("3.3 compare: the server's rows, split with two heads, or unified with signs; changed words marked; close goes back to the editor", async () => {
  const p = await open(4), out = [];
  await show(p, 1); await button(p, "Compare to current").click(); const diff = main(p).locator("[data-diff]"); await diff.waitFor();
  const d = await get(p, `prompts/${p.id}/diff?a=${p.revs[1].hash}`), words = (r, s) => (r[s] ? r[s].segs.map((x) => x[0]).join("") || "\u200b" : "");
  out.push(await diff.getAttribute("data-diff"), await diff.locator("[data-head]").allInnerTexts(), same(await diff.locator("[data-side]").evaluateAll((e) => e.map((x) => x.textContent)), d.rows.flatMap((r) => [words(r, "a"), words(r, "b")])),
    (await diff.locator("[data-side=b] mark").allInnerTexts()).join("|").includes("autumn"), await main(p).locator("b").count(), await button(p, "Compare to current").count(), await button(p, "Edit as new version").count(), await p.getByRole("button", { name: "Copy prompt" }).count());
  await button(p, "Unified").click(); out.push(await diff.getAttribute("data-diff"), (await diff.locator("[data-sign]").allInnerTexts()).filter(Boolean));
  await button(p, "Close compare").click(); await text(p).waitFor(); out.push(await versions(p).innerText() === `${p.revs[0].short} · current`);
  await show(p, 1); await button(p, "Compare to current").click(); await diff.waitFor(); out.push(await diff.getAttribute("data-diff"));
  return same(out, ["split", [`Selected version ${p.revs[1].short}`, "Current"], true, true, 0, 0, 1, 0, "unified", ["−", "+", "−", "+"], true, "unified"]);
});
await check("3.3 narrow: unified unless picked; unchanged lines are folded; nothing scrolls sideways", async () => {
  const p = await open(5, { viewport: { width: 400, height: 850 } }), lines = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
  await send(p, "PUT", `prompts/${p.id}/text`, { text: lines.join("\n"), message: "lines" }); await send(p, "PUT", `prompts/${p.id}/text`, { text: ["changed", ...lines.slice(1)].join("\n"), message: "first line" });
  await p.reload(); await text(p).waitFor(); p.revs = (await saved(p)).revisions;
  await show(p, 1); await button(p, "Compare to current").click(); const diff = main(p).locator("[data-diff]"); await diff.waitFor();
  return same([await diff.getAttribute("data-diff"), await diff.locator("[data-gap]").allInnerTexts(), await p.evaluate(() => document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth)], ["unified", ["⋯ 26 unchanged lines"], true]);
});
await check("3.3 R5 a compare that fails says so, with Try again", async () => {
  const p = await open(6), out = [];
  await show(p, 1);
  await noisy(async () => { await p.route("**/api/prompts/*/diff*", (r) => r.fulfill({ status: 500, json: {} })); await button(p, "Compare to current").click(); await main(p).getByText("Could not be loaded").waitFor(); });
  await p.unroute("**/api/prompts/*/diff*"); await button(p, "Try again").click(); await main(p).locator("[data-diff]").waitFor(); out.push(await main(p).getByText("Could not be loaded").count());
  return same(out, [0]);
});
await check("3.4 Edit as new version: into the editor with the message Restore, saved only by Save, as a new version on top", async () => {
  const p = await open(7), out = [], was = await saved(p);
  await show(p, 1); await button(p, "Edit as new version").click(); await text(p).waitFor();
  out.push(await text(p).inputValue() === FIRST, await status(p), await question(p).count(), (await saved(p)).revisions.length);
  await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Prompt text");
  await button(p, "Save").click(); const d = p.getByRole("dialog", { name: "Save new version" }); await d.waitFor(); out.push(await d.getByRole("textbox").inputValue() === `Restore ${p.revs[1].short}`);
  await p.keyboard.press("Enter"); await gone(d); await main(p).getByText(/^Saved · version/).waitFor(); const after = await saved(p);
  out.push(after.revisions.length, after.revisions[0].message === `Restore ${p.revs[1].short}`, after.text === FIRST, after.prompt === was.prompt);
  return same(out, [true, "Loaded into the editor. Save to make it a new version.", 0, 3, true, 4, true, true, true]);
});
await check("3.4 R6 with unsaved text it asks first: Cancel keeps it, Replace loads the version; an unsaved title alone is not asked about and stays", async () => {
  const p = await open(8), out = [];
  await text(p).fill("half a sentence"); await show(p, 1); await button(p, "Edit as new version").click(); await question(p).waitFor(); await answer(p, "Cancel");
  out.push(await old(p).count()); await show(p, 0); out.push(await text(p).inputValue());
  await show(p, 1); await button(p, "Edit as new version").click(); await answer(p, "Replace"); await text(p).waitFor(); out.push(await text(p).inputValue() === FIRST);
  await text(p).fill(LAST); await title(p).fill("A new title"); await show(p, 2); await button(p, "Edit as new version").click(); await text(p).waitFor(); out.push(await question(p).count(), await title(p).inputValue());
  return same(out, [1, "half a sentence", true, 0, "A new title"]);
});
await check("3.5 delete a version: asks; the menu stays open; only the list changes, so unsaved edits stay; the captured original stays", async () => {
  const p = await open(9), out = [], was = await saved(p);
  await title(p).fill("Typed title"); await text(p).fill("typed text");
  await versions(p).click(); await row(p, p.revs[1].hash).getByRole("button", { name: /^Delete/ }).click(); await question(p).waitFor(); out.push(await question(p).innerText().then((t) => t.includes("Delete this version for good? The current text is not affected.")));
  await answer(p, "Cancel"); out.push(await menu(p).locator("[data-version]").count());
  await row(p, p.revs[1].hash).getByRole("button", { name: /^Delete/ }).click(); await answer(p, "Delete"); await toast(p, "Version deleted.");
  out.push(await menu(p).locator("[data-version]").count(), (await saved(p)).revisions.map((r) => r.message === "Five <i>colours</i>").includes(true), await title(p).inputValue(), await text(p).inputValue(), (await saved(p)).prompt === was.prompt, (await saved(p)).text === LAST);
  return same(out, [true, 3, 2, false, "Typed title", "typed text", true, true]);
});
await check("3.5 deleting the version on screen brings back the editor; one that can't be deleted says so and stays", async () => {
  const p = await open(10), out = [];
  await show(p, 1); await versions(p).click();
  await noisy(async () => { await p.route("**/api/prompts/*/revisions/*", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, json: {} }) : r.fallback())); await row(p, p.revs[1].hash).getByRole("button", { name: /^Delete/ }).click(); await answer(p, "Delete"); await toast(p, "Could not delete this version."); });
  out.push(await menu(p).locator("[data-version]").count(), await old(p).count()); await p.unroute("**/api/prompts/*/revisions/*");
  await row(p, p.revs[1].hash).getByRole("button", { name: /^Delete/ }).click(); await answer(p, "Delete"); await text(p).waitFor(); out.push(await old(p).count(), await menu(p).locator("[data-version]").count());
  return same(out, [3, 1, 0, 2]);
});

// Chrome's Save dialog, faked: what was asked for and written is kept on the page
const fakePicker = () => { window.saved = []; window.showSaveFilePicker = async (o) => { if (window.refuse) throw new DOMException("no", window.refuse); const f = { name: o.suggestedName, types: o.types, body: "" }; window.saved.push(f); return { createWritable: async () => ({ write: async (b) => { f.body += b; }, close: async () => {} }) }; }; };
const FORMATS = ["JSON (.json)", "Plain text (.txt)", "Markdown (.md)"];
const exportAll = async (p) => { for (const name of FORMATS) { await more(p, name); await wait(150); } return p.evaluate(() => window.saved.splice(0)); };
/** The three files as the released app wrote them (tag v0.2.3, frontend/js/editor.js `exportBody`, written out here by hand: the old page can no longer be run). `shown` is what is on the screen: title, tags and text, saved or not. */
function files(d, shown, version) {
  const slug = d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "prompt", note = d.meta.note, { title, tags, text } = shown;
  const front = ["---", `title: ${JSON.stringify(title)}`, ...(tags.length ? [`tags: ${JSON.stringify(tags)}`] : []), ...(note ? [`note: ${JSON.stringify(note)}`] : []), `project: ${JSON.stringify(d.project || "")}`, "---", ""].join("\n");
  const kinds = [["JSON", { "application/json": [".json"] }, ".json"], ["Plain text", { "text/plain": [".txt"] }, ".txt"], ["Markdown", { "text/markdown": [".md"] }, ".md"]];
  const bodies = [JSON.stringify({ id: d.id, title, text, tags, note, starred: d.meta.starred, project: d.project || "", source: d.source, captured: new Date(d.ts * 1000).toISOString(), version }, null, 2) + "\n", text, front + "\n" + text + (text.endsWith("\n") ? "" : "\n")];
  return kinds.map(([label, accept, ext], i) => ({ name: slug + ext, types: [{ description: label, accept }], body: bodies[i] }));
}
const onScreen = async (p) => ({ title: (await title(p).inputValue()).trim(), tags: [...new Set((await p.locator("input[data-tags]").inputValue()).split(",").map((t) => t.trim()).filter(Boolean))], text: (await text(p).count()) ? await text(p).inputValue() : await old(p).innerText() });

await check("3.6 export: the three files are those the released app wrote (as saved, with unsaved edits, and of an older version): names, types, and every byte of the text", async () => {
  // Until step 3 of stage 11 this was compared with the released page running on the same server; the old app is gone, so the expected files are written out from its code (tag v0.2.3).
  const p = await open(11), out = [];
  await send(p, "PATCH", "prompts/" + p.id, { title: "Quiet “pond” colours: 5 & more!", tags: ["colour", "a b"], note: "Line one\nline two", starred: true });
  await p.evaluate(fakePicker); await p.reload(); await text(p).waitFor(); await p.evaluate(fakePicker);
  const both = async (version, d = null) => { d ??= await saved(p); return same(await exportAll(p), files(d, await onScreen(p), version)); };
  const d = await saved(p), version = d.revisions[0].short;
  out.push(await both(version, d));
  await title(p).fill("  Typed, not saved  "); await text(p).fill("typed\ntext\n"); await p.locator("input[data-tags]").fill("one, two ,one");
  out.push(await both(version, d));
  await show(p, 1); out.push(await both(p.revs[1].short, d));
  return same(out, [true, true, true]);
});
await check("3.6 a message after export; closing the Save dialog says nothing; another failure says so; without the dialog, a download with the same text", async () => {
  const p = await open(12), out = [];
  await p.evaluate(fakePicker); await more(p, "Plain text (.txt)"); await toast(p, "Exported as Plain text.");
  await p.evaluate(() => { window.refuse = "AbortError"; }); await more(p, "JSON (.json)"); await wait(400); out.push(await p.getByText("Could not export this prompt.").count());
  await p.evaluate(() => { window.refuse = "NotAllowedError"; }); await more(p, "JSON (.json)"); await toast(p, "Could not export this prompt.");
  await p.evaluate(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; });
  const [file] = await Promise.all([p.waitForEvent("download"), more(p, "Markdown (.md)")]);
  out.push(file.suggestedFilename().endsWith(".md"), (await readFile(await file.path(), "utf8")).endsWith(LAST + "\n")); await toast(p, `Sent ${file.suggestedFilename()} to your browser's downloads.`);
  return same(out, [0, true, true]);
});
await check("3.7 Save as reusable prompt: a copy of the saved text in Prompt Studio, with Open in Studio; asks with unsaved edits and when a copy exists", async () => {
  const p = await open(13), out = [], copies = async () => (await get(p, "studio?page_size=5&derived_from=" + p.id)).matched;
  await more(p, "Save as reusable prompt"); await toast(p, "Saved to Prompt Studio."); out.push(await copies(), await question(p).count());
  await more(p, "Save as reusable prompt"); await question(p).filter({ hasText: "Already in Prompt Studio" }).waitFor(); await answer(p, "Cancel"); out.push(await copies());
  await text(p).fill("unsaved words"); await more(p, "Save as reusable prompt"); await question(p).filter({ hasText: "Only the saved text is copied" }).waitFor(); await answer(p, "Cancel"); out.push(await copies());
  await more(p, "Save as reusable prompt"); await question(p).filter({ hasText: "Only the saved text" }).waitFor(); await question(p).getByRole("button", { name: "Copy saved text" }).click();
  await question(p).filter({ hasText: "Already in Prompt Studio" }).waitFor(); await answer(p, "Save another copy"); await toast(p, "Saved to Prompt Studio."); out.push(await copies(), await text(p).inputValue());
  const made = (await get(p, "studio?page_size=5&derived_from=" + p.id)).items[0];
  out.push((await get(p, "studio/" + made.id)).text === LAST);
  await p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByRole("button", { name: "Open in Studio" }).click(); await question(p).filter({ hasText: "Discard" }).waitFor(); await answer(p, "Discard"); await p.waitForFunction(() => location.hash.startsWith("#/studio/ps-"));
  return same(out, [1, 0, 1, 1, 2, "unsaved words", true]);
});
await check("3.7 a copy that fails says so", () => noisy(async () => {
  const p = await open(14);
  await p.route("**/api/studio**", (r) => r.fulfill({ status: 500, json: {} })); await more(p, "Save as reusable prompt"); await toast(p, "Could not save to Prompt Studio.");
}));
await check("3.1 to 3.3 the older view and compare fit the window: three sizes, day and night", async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
    const p = await open(15, { viewport: { width, height }, colorScheme }); const fits = () => p.evaluate((w) => { const m = document.querySelector("main"), b = [...document.querySelectorAll("section button")].at(-1).getBoundingClientRect(); return m.scrollWidth <= m.clientWidth && (w === 400 || (m.scrollHeight <= m.clientHeight && b.bottom <= innerHeight)); }, width);
    await show(p, 1); out.push(await fits()); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/older-${width}-${colorScheme}.png` });
    await button(p, "Compare to current").click(); await main(p).locator("[data-diff]").waitFor(); out.push(await fits()); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/compare-${width}-${colorScheme}.png` });
    if (process.env.SHOTS) { await button(p, "Close compare").click(); await versions(p).click(); await menu(p).waitFor(); await wait(300); await p.screenshot({ path: `${process.env.SHOTS}/menu-${width}-${colorScheme}.png` }); }
  }
  return same(out, Array(12).fill(true));
});
await check("3.2 3.5 touch: a version, Compare and the trash icon answer to a tap", async () => {
  const p = await open(16, { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  await versions(p).tap(); await pickRow(p, p.revs[1].hash).tap(); await old(p).waitFor(); await button(p, "Compare to current").tap(); await main(p).locator("[data-diff]").waitFor(); await button(p, "Close compare").tap();
  await versions(p).tap(); await row(p, p.revs[2].hash).getByRole("button", { name: /^Delete/ }).tap(); await question(p).getByRole("button", { name: "Delete" }).tap(); await toast(p, "Version deleted.");
  return same((await saved(p)).revisions.length, 2);
});
