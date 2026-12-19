// One collection and its Documents tab. The numbers are the lines of the agreed list for stage 6, step 2 (S6-R6 to R10: its repairs). It
// has its own throwaway server (8396, the app on 5200), because it adds and removes documents and changes the embedding model. The model
// server is a fake Ollama started here, which can be made slow or broken: nothing leaves the computer. Real build.
import { fakeOllama } from "./fake-models.mjs";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8396, true);
await serveApp(8396, 5200, false);
const APP = "http://127.0.0.1:5200/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const ollama = await fakeOllama({ models: ["embeddinggemma:latest", "nomic-embed-text:latest"] });

const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const put = (p, id, name, text) => json(p.context().request.put(API + `collections/${id}/documents?name=${encodeURIComponent(name)}`, { data: Buffer.from(text), headers: ORIGIN }));
const make = async (p, name) => (await send(p, "POST", "collections", { name })).id;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const main = (p) => p.locator("main"), hash = (p) => new URL(p.url()).hash, dialog = (p) => p.getByRole("dialog"), alert = (p) => dialog(p).getByRole("alert");
const list = (p) => main(p).getByRole("list", { name: "Documents" }), rows = (p) => list(p).getByRole("listitem"), names = (p) => rows(p).locator("a[data-name]").allInnerTexts();
const row = (p, name) => rows(p).filter({ has: p.locator("a[data-name]", { hasText: new RegExp("^" + name.replace(/[.]/g, "\\.") + "$") }) });
const drop = (p) => main(p).getByRole("button", { name: "Add documents" }), zone = (p) => drop(p).locator("strong");
const strip = (p) => main(p).locator("[data-strip]"), counts = (p) => main(p).locator("[data-counts]");
const said = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor({ timeout: 15000 });
const press = (l, name) => l.getByRole("button", { name, exact: true }).click();
const undo = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-action]").click();
const more = async (p, name, item) => { await row(p, name).getByRole("button", { name: "More" }).click(); await p.getByRole("menuitem", { name: item }).click(); };
const files = (...n) => n.map((name) => ({ name, mimeType: "text/plain", buffer: Buffer.from("# " + name + " " + Math.random()) }));
const give = (p, ...n) => main(p).locator("input[type=file]").setInputFiles(files(...n));
/** Waits until `read` gives `want`, at most 15 s; says what it gave last. */
async function until(read, want) { let got; for (let i = 0; i < 150; i++) { got = await read(); if (JSON.stringify(got) === JSON.stringify(want)) return got; await wait(100); } return got; }
async function open(id, options, tab = "documents") {
  const p = await signedIn("#/dashboard", options, APP);
  await p.evaluate((h) => { location.hash = h; }, `#/collections/${id}${tab && "/" + tab}`);
  await counts(p).waitFor();
  return p;
}

let shelf = "", other = "";
await check("2.1 2.2 2.3 a new collection opens on Documents: top bar, tabs, counts, breadcrumb, the drop area; Chat says not rebuilt; Back", async () => {
  const p = await signedIn("#/dashboard", undefined, APP);
  await send(p, "PUT", "settings/connections", { ollama: { url: ollama.url } });
  shelf = await make(p, "Shelf"); other = await make(p, "Other shelf");
  await p.evaluate(() => { location.hash = "#/collections"; }); await main(p).getByRole("link", { name: "Shelf", exact: true }).click(); await counts(p).waitFor();
  const nav = main(p).getByRole("navigation", { name: "Collection" });
  const out = [hash(p) === `#/collections/${shelf}/documents`, await main(p).getByRole("heading", { level: 1 }).innerText(), await nav.getByRole("link").allInnerTexts(), await nav.locator("[aria-current=page]").innerText(),
    await counts(p).innerText(), (await p.getByRole("navigation", { name: "Breadcrumb" }).innerText()).replace(/\s+/g, " "), await zone(p).innerText(), await main(p).getByText("No documents yet. Drop files above to add the first one.").count()];
  await nav.getByRole("link", { name: "Chat" }).click(); await main(p).getByText("Chat is not rebuilt yet. Use the released app for it.").waitFor(); out.push(hash(p).endsWith("/chat"));
  await press(main(p), "Back to collections"); await main(p).getByRole("region", { name: "Collections" }).waitFor(); out.push(hash(p));
  await p.evaluate((h) => { location.hash = h; }, "#/collections/" + shelf); await counts(p).waitFor(); out.push(hash(p).endsWith("/documents"));
  await p.keyboard.press("Meta+Shift+B"); await main(p).getByRole("region", { name: "Collections" }).waitFor(); out.push(hash(p));
  return same(out, [true, "Shelf", ["Chat", "Documents"], "Documents", "0 documents · 0 passages · no documents yet", "Knowledge / Collections / Shelf", "Drop files here, or choose them", 1, true, "#/collections", true, "#/collections"]);
});

await check("2.7 2.8 click, Enter, Space and a drop add files; the newest batch is first, in the order chosen; words after; a stored file says so", async () => {
  const p = await open(shelf), out = [];
  for (const key of ["click", "Enter", " "]) {
    const chooser = p.waitForEvent("filechooser");
    if (key === "click") await drop(p).click(); else { await drop(p).focus(); await p.keyboard.press(key); }
    out.push((await chooser).isMultiple());
  }
  await give(p, "a.md", "b.md"); await said(p, "Added 2 files.");
  out.push(await until(() => names(p), ["a.md", "b.md"]));
  const data = await p.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(["# dropped"], "dropped.md")); return d; });
  await drop(p).dispatchEvent("drop", { dataTransfer: data }); await said(p, "Added 1 file.");
  out.push(await until(() => names(p), ["dropped.md", "a.md", "b.md"]));
  await (await open(other)).locator("input[type=file]").setInputFiles([{ name: "same.md", mimeType: "text/plain", buffer: Buffer.from("# dropped") }]);
  await wait(800); out.push((await get(p, `collections/${other}/documents`)).items.length);
  return same(out, [true, true, true, ["a.md", "b.md"], ["dropped.md", "a.md", "b.md"], 1]);
});

await check("2.8 a refused file is named, the others go in; the server's own reason; 2.10 an unreadable file is kept, with Try again", async () => {
  const p = await open(shelf), out = []; let n = 0;
  await p.route("**/documents?name=*", (r) => (++n === 2 ? r.fulfill({ status: 400, json: { detail: "The file is too large." } }) : r.fallback()));
  await noisy(async () => { await give(p, "c.md", "bad.md", "d.md"); await said(p, "Could not add bad.md: The file is too large."); });
  out.push(await until(async () => (await names(p)).slice(0, 2), ["c.md", "d.md"]));
  await p.unrouteAll();
  await main(p).locator("input[type=file]").setInputFiles([{ name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") }]);
  await row(p, "broken.pdf").locator("[data-error]").waitFor();
  out.push(await row(p, "broken.pdf").locator("[data-state]").innerText(), await strip(p).filter({ hasText: "could not be read" }).innerText().then((t) => t.split("\n")[0]));
  const asked = []; p.on("request", (r) => { if (r.url().endsWith("/reindex")) asked.push(1); });
  await press(strip(p).filter({ hasText: "could not be read" }), "Try again"); await wait(600); out.push(asked.length);
  await more(p, "broken.pdf", "Remove from this collection"); await said(p, "Moved “broken.pdf” to the Trash");
  return same(out, [["c.md", "d.md"], "Failed", "1 file could not be read. Each one says why below.", 1]);
});

await check("S6-R6 2.9 files added during an upload wait their turn, are counted and all arrive; leaving the page stops nothing, each goes to its own collection", async () => {
  const p = await open(shelf), out = [], sent = [];
  const first = await make(p, "Queue one"), second = await make(p, "Queue two");
  p.on("request", (r) => { if (r.method() === "PUT") sent.push(r.url().includes(first) ? "one " + new URL(r.url()).searchParams.get("name") : "two " + new URL(r.url()).searchParams.get("name")); });
  await p.route("**/documents?name=*", async (r) => { await wait(700); await r.continue(); });
  await p.evaluate((h) => { location.hash = h; }, `#/collections/${first}/documents`); await counts(p).filter({ hasText: "0 documents" }).waitFor();
  await give(p, "q1.md", "q2.md"); await zone(p).filter({ hasText: "Adding 1 of 2: q2.md" }).waitFor();
  await give(p, "q3.md"); out.push(await until(() => zone(p).innerText(), "Adding 1 of 3: q2.md"));
  await p.evaluate((h) => { location.hash = h; }, `#/collections/${second}/documents`); await counts(p).filter({ hasText: "0 documents" }).waitFor();
  out.push(await zone(p).innerText());
  await said(p, "Added 3 files.");
  out.push((await get(p, `collections/${first}/documents`)).items.map((d) => d.name), (await get(p, `collections/${second}/documents`)).items.length, sent);
  return same(out, ["Adding 1 of 3: q2.md", "Drop files here, or choose them", ["q3.md", "q1.md", "q2.md"], 0, ["one q2.md", "one q1.md", "one q3.md"]]);
});

await check("2.11 a row: type, size, passages, also in, its state; the row opens the document, which says not rebuilt", async () => {
  const p = await open(other), out = [];
  const id = await make(p, "Row shelf"); await put(p, id, "lilies.md", "# Lilies\n\nA made up line.");
  const doc = (await get(p, `collections/${id}/documents`)).items[0]; await send(p, "POST", `collections/${id}/documents/${doc.id}/add-to`, { collection: other });
  await p.evaluate((h) => { location.hash = h; }, `#/collections/${id}/documents`); await row(p, "lilies.md").waitFor();
  out.push(await row(p, "lilies.md").locator("[data-meta]").innerText(), await until(() => row(p, "lilies.md").locator("[data-state]").innerText(), "Waiting for a model"));
  await row(p, "lilies.md").click({ position: { x: 300, y: 8 } }); await main(p).getByText("This page is not rebuilt yet. Use the released app for it.").waitFor();
  out.push(hash(p) === `#/collections/${id}/documents/${doc.id}`);
  return same(out, ["MARKDOWN · 25 B · also in Other shelf", "Waiting for a model", true]);
});

await check("2.13 2.12 waiting for a model, indexing with Cancel, cancelled with Resume, and the page asks again every 1.5 s only while working", async () => {
  const p = await open(shelf), out = [];
  out.push(await until(() => strip(p).first().innerText(), "Documents wait until an embedding model is chosen. Choose one in Settings > Knowledge or on the Collections page."));
  out.push((await counts(p).innerText()).endsWith("waiting for a model"));
  const asked = []; p.on("request", (r) => { if (r.url().endsWith(`/api/collections/${shelf}/documents`)) asked.push(Date.now()); });
  ollama.delay = 2500;
  await send(p, "PUT", "settings/knowledge", { embedding_model: "embeddinggemma:latest" });
  await p.reload(); await counts(p).waitFor();
  await strip(p).filter({ hasText: "Indexing" }).waitFor();
  out.push(/^Indexing \d+ documents · now \d+ of \d+/.test(await strip(p).innerText()));
  asked.length = 0; await wait(4700); out.push(asked.length >= 3 && asked.slice(1).every((t, i) => t - asked[i] >= 1400 && t - asked[i] < 2200) || asked);
  await press(strip(p), "Cancel"); await strip(p).filter({ hasText: "Indexing was cancelled." }).waitFor();
  ollama.delay = 0;
  await press(strip(p), "Resume"); out.push(await until(async () => (await counts(p).innerText()).split(" · ").at(-1), "ready"), await strip(p).count());
  out.push(await until(async () => (await get(p, "collections/index")).state === "running", false)); await wait(3500); asked.length = 0; await wait(3500); out.push(asked.length);
  return same(out, ["Documents wait until an embedding model is chosen. Choose one in Settings > Knowledge or on the Collections page.", true, true, true, "ready", 0, false, 0]);
});

await check("2.13 automatic indexing off with Index now; an error with Try now; a changed model", async () => {
  const p = await open(shelf), out = [], words = () => strip(p).allInnerTexts().then((l) => l.map((t) => t.replace(/\n/g, " | ")));
  await send(p, "PUT", "settings/knowledge", { auto_index: false }); await put(p, shelf, "off.md", "# off " + Date.now()); await p.reload(); await counts(p).waitFor();
  out.push(await until(words, ["Automatic indexing is off (Settings > Knowledge). 1 item waiting. | Index now"]));
  await press(strip(p), "Index now"); out.push(await until(() => strip(p).count(), 0));
  await send(p, "PUT", "settings/knowledge", { auto_index: true });
  ollama.broken = true; await put(p, shelf, "err.md", "# err " + Date.now()); await p.reload(); await counts(p).waitFor();
  await strip(p).getByRole("button", { name: "Try now" }).waitFor({ timeout: 15000 }); out.push((await strip(p).innerText()).includes("the model crashed"));
  ollama.broken = false; await press(strip(p), "Try now"); out.push(await until(() => strip(p).count(), 0));
  await send(p, "PUT", "settings/knowledge", { embedding_model: "nomic-embed-text:latest" }); await p.reload(); await counts(p).waitFor();
  out.push(await until(words, ["The embedding model changed. Search stays keyword-only until everything is indexed again (Settings > Knowledge)."]));
  await send(p, "PUT", "settings/knowledge", { embedding_model: "embeddinggemma:latest" });
  return same(out, [["Automatic indexing is off (Settings > Knowledge). 1 item waiting. | Index now"], 0, true, 0, ["The embedding model changed. Search stays keyword-only until everything is indexed again (Settings > Knowledge)."]]);
});

await check("2.14 S6-R8 the row menu: Rename keeps the extension out of the selection, asks for a name, keeps the dialog on a refusal; Re-index", async () => {
  const p = await open(shelf), out = [];
  await row(p, "a.md").getByRole("button", { name: "More" }).click(); await p.getByRole("menuitem").first().waitFor(); out.push(await p.getByRole("menuitem").allInnerTexts()); await p.keyboard.press("Escape");
  await more(p, "a.md", "Rename"); const field = dialog(p).getByLabel("Name"); await field.waitFor(); await wait(300);
  out.push(await field.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd)), await dialog(p).getByText("This document is in more than one collection", { exact: false }).count());
  await field.fill(" "); await field.press("Enter"); out.push(await alert(p).innerText());
  await p.route("**/api/collections/docs/*", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } }));
  await field.fill("apple.md");
  await noisy(async () => { await press(dialog(p), "Rename"); await alert(p).getByText("Could not rename: The disk is full.").waitFor(); });
  out.push(await field.inputValue()); await p.unrouteAll(); await press(dialog(p), "Rename"); await said(p, "Renamed to “apple.md”."); await row(p, "apple.md").waitFor();
  await more(p, "apple.md", "Re-index"); await said(p, "Re-indexing “apple.md”.");
  return same(out, [["Rename", "Re-index", "Add to another collection", "Remove from this collection"], "a", 0, "Give the document a name.", "apple.md"]);
});

await check("2.14 2.15 Add to another collection; Remove: to the Trash or only from this collection, each with Undo", async () => {
  const p = await open(shelf), out = [];
  await more(p, "apple.md", "Add to another collection"); await dialog(p).getByRole("combobox", { name: "Collection" }).click(); await p.getByRole("option", { name: "Other shelf" }).click(); await press(dialog(p), "Add");
  await said(p, "Added to “Other shelf”."); await row(p, "apple.md").locator("[data-meta]").filter({ hasText: "also in Other shelf" }).waitFor();
  await more(p, "apple.md", "Remove from this collection"); await said(p, "Removed “apple.md” from this collection"); await row(p, "apple.md").waitFor({ state: "detached" });
  await undo(p); await row(p, "apple.md").waitFor(); out.push((await row(p, "apple.md").locator("[data-meta]").innerText()).includes("also in Other shelf"));
  await more(p, "b.md", "Remove from this collection"); await said(p, "Moved “b.md” to the Trash"); await row(p, "b.md").waitFor({ state: "detached" });
  await undo(p); await row(p, "b.md").waitFor();
  await p.route("**/api/collections/*/documents/*", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } }));
  await noisy(async () => { await more(p, "b.md", "Remove from this collection"); await said(p, "Could not remove: The disk is full."); });
  return same(out, [true]);
});

await check("2.16 Remove all asks, says what goes and what stays; Cancel keeps; one Undo puts every one back", async () => {
  const p = await open(shelf), out = [], before = (await names(p)).sort(), ask = p.getByRole("alertdialog");
  await press(main(p), "Remove all"); await ask.waitFor();
  const shared = (await get(p, `collections/${shelf}/documents`)).items.filter((d) => d.collections.length > 1).length, only = before.length - shared;
  out.push(await ask.getByText(`Remove all ${before.length} documents from “Shelf”? ${only} documents only in this collection go to the Trash, where you can restore them. ${shared} documents also in another collection stay there. Nothing else changes.`).count() || await ask.innerText());
  await press(ask, "Cancel"); await ask.waitFor({ state: "hidden" }); out.push((await names(p)).length === before.length);
  await press(main(p), "Remove all"); await press(ask, `Remove ${before.length}`);
  await said(p, `Removed ${before.length} documents.`); await main(p).getByText("No documents yet.", { exact: false }).waitFor();
  await undo(p); out.push(await until(async () => (await names(p)).sort(), before));
  return same(out, [1, true, before]);
});

await check("2.4 S6-R7 2.3 settings: a name is asked for; a refusal keeps the dialog and the words; then Saved and the new name everywhere", async () => {
  const p = await open(shelf), out = [], name = () => dialog(p).getByLabel("Name");
  await press(main(p), "Collection settings"); out.push(await dialog(p).locator("label").allInnerTexts());
  await name().fill(""); await press(dialog(p), "Save"); out.push(await alert(p).innerText());
  await name().fill("Pond shelf"); await dialog(p).getByLabel("Description").fill("Words"); await dialog(p).getByLabel(/Tags/).fill("a, b, a");
  await p.route("**/api/collections/col-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "The disk is full." } }) : r.fallback()));
  await noisy(async () => { await press(dialog(p), "Save"); await alert(p).getByText("Could not save: The disk is full.").waitFor(); });
  out.push(await dialog(p).getByLabel("Description").inputValue());
  await p.unrouteAll(); await press(dialog(p), "Save"); await said(p, "Saved."); await dialog(p).waitFor({ state: "hidden" });
  out.push(await main(p).getByRole("heading", { level: 1 }).innerText(), (await p.getByRole("navigation", { name: "Breadcrumb" }).innerText()).replace(/\s+/g, " "), (await get(p, "collections/" + shelf)).tags);
  return same(out, [["Name", "Description", "Tags (separated by commas)"], "Give the collection a name.", "Words", "Pond shelf", "Knowledge / Collections / Pond shelf", ["a", "b"]]);
});

await check("2.5 Delete in the settings asks nothing: back to the list, Undo brings it back", async () => {
  const p = await open(shelf), out = [];
  await press(main(p), "Collection settings"); await press(dialog(p), "Delete");
  await said(p, "Deleted “Pond shelf”"); await main(p).getByRole("region", { name: "Collections" }).waitFor(); out.push(hash(p), await p.getByRole("alertdialog").count());
  await wait(500); out.push(await main(p).getByRole("link", { name: "Pond shelf", exact: true }).count(), await p.getByText("That collection no longer exists.").count());
  await undo(p); await main(p).getByRole("link", { name: "Pond shelf", exact: true }).waitFor();
  return same(out, ["#/collections", 0, 0, 0]);
});

await check("2.6 S6-R9 S6-R10 a missing collection goes to the list; another failure says so with Try again; so do the documents", async () => {
  const p = await signedIn("#/dashboard", undefined, APP), out = [];
  await noisy(async () => { await p.evaluate(() => { location.hash = "#/collections/col-000000000000/documents"; }); await said(p, "That collection no longer exists."); });
  await main(p).getByRole("region", { name: "Collections" }).waitFor(); out.push(hash(p));
  let fail = true;
  await p.route(`**/api/collections/${shelf}`, (r) => (fail ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
  await noisy(async () => { await p.evaluate((h) => { location.hash = h; }, `#/collections/${shelf}/documents`); await main(p).getByText("Could not load the collection.").waitFor(); });
  out.push(hash(p).includes(shelf)); fail = false; await press(main(p), "Try again"); await counts(p).waitFor();
  let broken = true;
  await p.route(`**/api/collections/${other}/documents`, (r) => (broken ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
  await noisy(async () => { await p.evaluate((h) => { location.hash = h; }, `#/collections/${other}/documents`); await main(p).getByText("Could not load the documents.").waitFor(); });
  broken = false; await press(main(p), "Try again"); await list(p).waitFor();
  return same(out, ["#/collections", true]);
});

await check("2.17 My prompts: no drop area, no settings; the card says how many and where the text goes; Turn off and Turn on", async () => {
  const p = await open("prompts"), out = [await drop(p).count(), await main(p).getByRole("button", { name: "Collection settings" }).count(), /^Library \+ Studio · \d+ prompts · /.test(await counts(p).innerText())];
  await strip(p).filter({ hasText: "prompts indexed." }).waitFor({ timeout: 15000 });
  out.push((await strip(p).innerText()).replace(/\n/g, " | ").replace(/^\d+/, "n"));
  await press(strip(p), "Turn off auto-indexing"); await strip(p).filter({ hasText: "Auto-indexing is off for your prompts" }).waitFor();
  out.push((await strip(p).innerText()).includes("The prompt text goes only to that model."));
  await press(strip(p), "Turn on auto-indexing"); await strip(p).filter({ hasText: "prompts indexed." }).waitFor({ timeout: 15000 });
  return same(out, [0, 0, true, "n prompts indexed. New and changed prompts are added automatically. The prompt text goes only to embeddinggemma:latest. | Turn off auto-indexing", true]);
});

await check("2.18 ⌘K offers Open Documents on a collection; the Documents key", async () => {
  const p = await open(shelf, undefined, "chat"), out = [];
  await p.keyboard.press("Meta+K"); await p.getByRole("option", { name: /^Open Documents/ }).click(); await drop(p).waitFor(); out.push(hash(p).endsWith("/documents"));
  await main(p).getByRole("link", { name: "Chat" }).click(); await main(p).getByText("Chat is not rebuilt yet.", { exact: false }).waitFor(); await p.keyboard.press("Meta+Alt+D"); await drop(p).waitFor(); out.push(hash(p).endsWith("/documents"));
  await p.evaluate(() => { location.hash = "#/dashboard"; }); await wait(300); await p.keyboard.press("Meta+K"); await p.getByRole("option").first().waitFor();
  out.push(await p.getByRole("option", { name: /^Open Documents/ }).count());
  return same(out, [true, true, 0]);
});

await check("day, night, 1180 x 560 and 400 wide: nothing runs off the side, the bar stays on top, dialogs fit; touch", async () => {
  const p0 = await open(shelf); await put(p0, shelf, "a-very-long-name-" + "lantern".repeat(12) + ".md", "# long " + Date.now());
  for (let i = 0; i < 8; i++) await put(p0, shelf, `more-${i}.md`, "# more " + i);
  const out = [];
  for (const [viewport, colorScheme, touch] of [[{ width: 1600, height: 900 }, "light"], [{ width: 1600, height: 900 }, "dark"], [{ width: 1180, height: 560 }, "light"], [{ width: 400, height: 800 }, "dark", true]]) {
    const p = await open(shelf, { viewport, colorScheme, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
    await list(p).waitFor();
    out.push(await p.evaluate(() => { const m = document.querySelector("main"); return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth; }));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/documents-${viewport.width}-${colorScheme}.png` });
    const top = () => main(p).locator("[data-top]").evaluate((e) => Math.round(e.getBoundingClientRect().top - e.closest("main").getBoundingClientRect().top));
    await main(p).evaluate((m) => m.scrollTo(0, 2000)); await wait(200); out.push(await top());
    await main(p).evaluate((m) => m.scrollTo(0, 0));
    const gear = main(p).getByRole("button", { name: "Collection settings" });
    await (touch ? gear.tap() : gear.click()); await dialog(p).waitFor(); await wait(400);
    out.push(await dialog(p).evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }));
  }
  return same(out, Array(4).fill([true, 0, true]).flat());
});
await ollama.off();
