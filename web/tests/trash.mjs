// The Trash page and its count in the sidebar. The numbers are the lines of the agreed list for stage 1. It has its own throwaway server (8383,
// the app on 5185), because it restores and deletes things. On the real build: nothing here needs a test part.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8383);
await serveApp(8383, 5185, false);
const APP = "http://127.0.0.1:5185/", API = APP + "api/";
const add = () => promisify(execFile)("../.venv/bin/python", ["../scripts/test_server.py", "add-trash", "--port", "8383"]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = (p) => p.locator("main li"), names = (p) => p.locator("[data-name]").allInnerTexts();
const row = (p, kind) => rows(p).filter({ has: p.locator("[data-slot=badge]").first().getByText(kind, { exact: true }) });
const restore = (r) => r.getByRole("button", { name: "Restore", exact: true }), purge = (r) => r.getByRole("button", { name: "Delete forever", exact: true });
const dialog = (p) => p.getByRole("alertdialog"), sure = (p) => dialog(p).locator("[data-slot=dialog-footer] button").last(), gone = (p) => dialog(p).waitFor({ state: "hidden" });
const says = async (p, text) => { await p.locator("[data-slot=toast-popup]").getByText(text, { exact: true }).last().waitFor(); return p.locator("[data-slot=toast-popup]:not([data-ending-style])").last().getAttribute("data-type"); };
const toasts = (p) => p.locator("[data-slot=toast-popup]").count();
const link = (p) => p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Trash", exact: true }), badge = (p) => p.locator("[data-count]");
const counted = (p, n) => p.waitForFunction((want) => (document.querySelector("[data-count]")?.textContent ?? "") === want, n);
const focused = (p) => p.evaluate(() => document.activeElement.getAttribute("data-name") ? "name: " + document.activeElement.textContent : document.activeElement.tagName === "H1" ? "title" : document.activeElement === document.body ? "nothing" : document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent);
const focusIs = (p, want) => p.waitForFunction((w) => { const a = document.activeElement; return w === "title" ? a.tagName === "H1" : a.getAttribute("data-name") && a.textContent === w; }, want, { timeout: 3000 }).then(() => true, async () => ({ wanted: want, got: await focused(p) }));
const lit = (p) => p.locator("[data-row=lit] [data-name]").allInnerTexts(), litIs = (p, want) => p.waitForFunction((w) => [...document.querySelectorAll("[data-row=lit] [data-name]")].map((e) => e.textContent).join() === w, want);
const text = (r) => r.locator("[data-text]");
const status = async (r) => { const a = await r; return a.ok() ? a.json() : a.status(); };
const get = (p, path) => status(p.context().request.get(API + path)), send = (p, method, path, data) => status(p.context().request.fetch(API + path, { method, data }));
const now = () => Date.now() / 1000;
const item = (i, more = {}) => ({ id: `ps-${i}`, title: `Item ${i}`, preview: "Some text", project: "", tags: [], edited: false, store: "studio", deleted_at: now() - 60 * i - 90, purge_at: now() + 5 * 86400, ...more });
/** The page with made-up answers, for what can't be made on a server. */
const faked = (p, items, days = 30) => Promise.all([p.route("**/api/trash", (r) => r.fulfill({ json: { count: items.length, days, items } })), p.route("**/api/trash/count", (r) => r.fulfill({ json: { count: items.length } }))]);
const PAGE = { waitUntil: "load" };
/** The page with one item of each of the five kinds: Collection, Document, Linkshell project, Studio, Library from top to bottom. */
const five = async (options) => { const p = await signedIn("", options, APP); await send(p, "DELETE", "trash"); await add(); await open(p); return p; };
const open = async (p) => { await p.goto(APP + "#/trash", PAGE); await rows(p).first().waitFor(); };
const bare = async (options) => signedIn("", options, APP);
const KINDS = ["Collection", "Document", "Linkshell project", "Studio", "Library"];
const NAMES = ["Old pond notes", "lilies.md", "Boat house plan", "Packing list for a paper boat", "Name five <b>quiet</b> colours for a koi pond."];

// ---- the page
await check("1.1 the sentence: 30 days; with 0 days they stay until removed", async () => {
  const p = await five(), out = [await p.locator("main p").first().innerText()];
  await faked(p, [item(1, { purge_at: null })], 0); await p.reload(); await rows(p).first().waitFor(); out.push(await p.locator("main p").first().innerText(), await rows(p).locator("p").first().innerText());
  return same(out, ["Deleted prompts, projects, collections and documents stay here for 30 days, then are removed for good. Restore one to bring it back to where it came from.", "Deleted prompts, projects, collections and documents stay here until you remove them. Restore one to bring it back to where it came from.", "deleted 2 minutes ago"]);
});
await check("1.2 1.3 the number and Empty trash: 5, 1 and 0 items", async () => {
  const p = await five(), out = [], look = async () => out.push([await p.getByText(/^\d+ in trash$/).filter({ visible: true }).allInnerTexts(), await p.getByRole("button", { name: "Empty trash" }).count(), await p.getByText("The trash is empty.").count()]);
  await look();
  for (const o of (await get(p, "trash")).items.slice(1)) await send(p, "DELETE", "trash/" + o.id);
  await p.reload(); await rows(p).first().waitFor(); await look();
  await send(p, "DELETE", "trash"); await p.reload(); await p.getByText("The trash is empty.").waitFor(); await look();
  return same(out, [[["5 in trash"], 1, 0], [["1 in trash"], 1, 0], [[], 0, 1]]);
});
await check("1.4 1.6 1.7 five kinds, the last deleted first; their previews; <b> is shown as text", async () => {
  const p = await five(), kinds = await rows(p).evaluateAll((l) => l.map((e) => e.querySelector("[data-slot=badge]").textContent)), previews = await rows(p).evaluateAll((l) => l.map((e) => e.querySelector(".line-clamp-2").textContent));
  const { items } = await get(p, "trash");
  return same([kinds, await names(p), previews.slice(0, 3).map((x) => x.replace(/\d+ bytes/, "n bytes")), previews[4], items.map((o) => o.title), await p.locator("main b").count()], [KINDS, NAMES, ["0 documents", "n bytes", "1 block"], "Name five <b>quiet</b> colours for a koi pond. One line each, with a reason.", NAMES, 0]);
});
await check("1.5 1.7 what a row says: project, unknown, edited, the last day, the age, tags; all as text", async () => {
  const p = await bare(), t = now();
  await faked(p, [
    item(1, { deleted_at: t - 5 }), item(2, { store: "library", project: "orchard <b>x</b>", edited: true, deleted_at: t - 3 * 86400 - 60, purge_at: t + 26.5 * 86400, tags: ["a <b>tag</b>", "water"], title: "<b>Bold</b>" }),
    item(3, { store: "library", deleted_at: t - 3700, purge_at: t + 3600 }), item(4, { store: "collections", kind: "collection", deleted_at: t - 40 * 86400, purge_at: t - 60 }), item(5, { store: "collections", kind: "document", deleted_at: t - 7300 }),
  ]);
  await open(p);
  const said = await rows(p).evaluateAll((l) => l.map((e) => [e.querySelector("p").textContent, ...[...e.querySelectorAll("[data-slot=badge]")].map((b) => b.textContent)]));
  return same([said, await names(p), await p.locator("main b").count()], [[
    ["deleted just now · deleted for good in 5 days", "Studio"], ["orchard <b>x</b> · deleted 3 days ago · edited · deleted for good in 27 days", "Library", "a <b>tag</b>", "water"],
    ["unknown · deleted 1 hour ago · deleted for good within a day", "Library"], ["deleted 1 month ago · deleted for good within a day", "Collection"], ["deleted 2 hours ago · deleted for good in 5 days", "Document"],
  ], ["Item 1", "<b>Bold</b>", "Item 3", "Item 4", "Item 5"], 0]);
});

// ---- what you can do
await check("1.8 a click anywhere on the text opens the whole text, at most 360px high; several at once; selecting in it keeps it open; another click closes it", async () => {
  const p = await five(), studio = row(p, "Studio"), out = [];
  await studio.locator("p").first().click({ position: { x: 5, y: 5 }, force: true }); await text(studio).waitFor();
  await row(p, "Collection").locator("[data-name]").click(); await text(row(p, "Collection")).waitFor();
  out.push(await text(p).count(), await text(studio).evaluate((e) => [e.getBoundingClientRect().height, e.scrollHeight > e.clientHeight, e.textContent.split("\n").length]), await text(row(p, "Collection")).innerText(), await studio.locator("[data-name]").getAttribute("aria-expanded"), await studio.locator(".line-clamp-2").count());
  const b = await text(studio).boundingBox(); await p.mouse.move(b.x + 14, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 160, b.y + 20, { steps: 5 }); await p.mouse.up();
  out.push(await p.evaluate(() => getSelection().toString().length > 5), await text(studio).count());
  await studio.locator("[data-name]").click(); out.push(await text(studio).count(), await studio.locator("[data-name]").getAttribute("aria-expanded"), await text(p).count());
  return same(out, [2, [360, true, 32], "Collection “Old pond notes”, 0 document(s). Restore it to use it again.", "true", 0, true, 1, 0, "false", 1]);
});
await check("1.9 Restore puts each kind back at once and says where, with a tick", async () => {
  const p = await five(), ids = Object.fromEntries((await get(p, "trash")).items.map((o, i) => [KINDS[i], o.id])), out = [];
  const home = { Studio: "Prompt Studio", Library: "the Prompt Library", "Linkshell project": "Linkshell", Document: "Collections", Collection: "Collections" };
  for (const [kind, where] of Object.entries(home)) { await restore(row(p, kind)).click(); await row(p, kind).waitFor({ state: "detached" }); out.push(await says(p, `Restored to ${where}.`), await dialog(p).count()); await wait(250); }
  await p.getByText("The trash is empty.").waitFor();
  const back = [await get(p, "studio/" + ids.Studio), await get(p, "prompts/" + ids.Library), (await get(p, "linkshell/" + ids["Linkshell project"])).project, await get(p, "collections/" + ids.Collection), await get(p, `collections/docs/${ids.Document}/text`)];
  return same([out, back.map((x) => typeof x)], [Array(5).fill(["success", 0]).flat(), Array(5).fill("object")]);
});
await check("1.10 Restore that is not possible: the words for each kind, a warning sign, the item stays and the button has the focus again", () => noisy(async () => {
  const p = await five(), out = [], words = { Studio: "a prompt with this id already exists", Library: "a prompt with this id already exists", "Linkshell project": "a project with this id already exists", Collection: "a collection with this id already exists" };
  await p.route("**/api/trash/*/restore", (r) => r.fulfill({ status: 409, json: { detail: "a collection with this id already exists" } }));
  for (const [kind, why] of Object.entries(words)) { await restore(row(p, kind)).click(); out.push(await says(p, `Can't restore: ${why}.`)); await wait(250); }
  await p.unroute("**/api/trash/*/restore");
  for (const c of (await get(p, "collections")).items) if (!c.builtin) await send(p, "DELETE", "collections/" + c.id);   // the document's own collection too
  await restore(row(p, "Document")).click(); out.push(await says(p, "Can't restore: none of its collections exists any more; restore a collection first."));
  await p.waitForFunction(() => document.activeElement.textContent === "Restore");
  return same([out, await row(p, "Document").count(), await row(p, "Document").evaluate((e) => e.contains(document.activeElement))], [Array(5).fill("error"), 1, true]);
}));
await check("1.11 Restore of something restored in another tab: says so, and the list and the count are loaded again", () => noisy(async () => {
  const p = await five(); await counted(p, "5"); await send(p, "POST", `trash/${(await get(p, "trash")).items[1].id}/restore`);
  await restore(row(p, "Document")).click(); const kind = await says(p, "Could not restore this document."); await row(p, "Document").waitFor({ state: "detached" }); await counted(p, "4");
  return same([kind, await focusIs(p, NAMES[2])], ["error", true]);
}));
await check("1.12 Delete forever asks first, in the words of each kind, and deletes only that item", async () => {
  const p = await five(), out = [];
  const files = "Its files and all its saved versions are removed and can't be restored.";
  const want = { Library: `Delete this prompt for good? ${files}`, Studio: `Delete this prompt for good? ${files}`, "Linkshell project": `Delete this project for good? ${files}`, Collection: "Delete this collection for good? Its documents and saved conversations are removed too and can't be restored.", Document: "Delete this document for good? Its file and passages are removed and can't be restored." };
  for (const [kind, words] of Object.entries(want)) {
    const before = (await get(p, "trash")).count; await purge(row(p, kind)).click(); await dialog(p).waitFor();
    if (await dialog(p).locator("p").innerText() !== words || await dialog(p).getByRole("heading").innerText() !== "Delete forever" || (await get(p, "trash")).count !== before) out.push(kind);
    await sure(p).click(); await gone(p); await row(p, kind).waitFor({ state: "detached" }); if ((await get(p, "trash")).count !== before - 1) out.push(kind + " count");
  }
  return same([out, await toasts(p)], [[], 0]);
});
await check("1.13 Empty trash asks with the number, 5 and 1; afterwards the list is empty, no message, and the title has the focus", async () => {
  const p = await five(), out = [], ask = async () => { await p.getByRole("button", { name: "Empty trash" }).click(); await dialog(p).waitFor(); out.push(await dialog(p).locator("p").innerText()); };
  await ask(); await p.keyboard.press("Escape"); await gone(p);
  for (const o of (await get(p, "trash")).items.slice(1)) await send(p, "DELETE", "trash/" + o.id);
  await p.reload(); await rows(p).first().waitFor(); await ask(); await sure(p).click(); await gone(p); await p.getByText("The trash is empty.").waitFor(); await counted(p, "");
  const tail = "for good? This can't be undone, and their saved versions, documents and conversations are removed too.";
  return same([out, await focusIs(p, "title"), (await get(p, "trash")).count, await toasts(p)], [[`Delete 5 items ${tail}`, `Delete 1 item ${tail}`], true, 0, 0]);
});
await check("1.14 the red button has the focus, so Enter deletes; Esc, Cancel and a click outside keep everything and give the focus back", async () => {
  const p = await five(), r = row(p, "Studio"), out = [], ask = async () => { await purge(r).focus(); await p.keyboard.press("Enter"); await p.waitForFunction(() => document.activeElement.closest("[role=alertdialog]") && document.activeElement.textContent === "Delete forever"); };
  const back = async () => { await gone(p); await p.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Delete forever"); out.push(await r.evaluate((e) => e.contains(document.activeElement)), await rows(p).count()); };
  await ask(); out.push(await sure(p).evaluate((e) => getComputedStyle(e).backgroundColor)); await p.keyboard.press("Escape"); await back();
  await ask(); await dialog(p).getByRole("button", { name: "Cancel" }).click(); await back();
  await ask(); await p.mouse.click(30, 700); await back();
  await ask(); await p.keyboard.press("Enter"); await gone(p); await r.waitFor({ state: "detached" });
  return same([out, (await get(p, "trash")).count], [["rgb(191, 46, 33)", true, 5, true, 5, true, 5], 4]);
});
await check("1.15 pressing twice asks the server once; the button shows that it is working, and Esc is too late then", async () => {
  const p = await five(), asked = []; await p.route(/\/api\/trash(\/[^/]+(\/restore)?)?$/, async (r) => { if (r.request().method() !== "GET") { asked.push(r.request().method()); await wait(600); } await r.continue(); });
  const b = restore(row(p, "Studio")); await b.dblclick(); const out = [await row(p, "Studio").locator("[data-loading]").count()]; await row(p, "Studio").waitFor({ state: "detached" });
  await purge(row(p, "Library")).click(); await dialog(p).waitFor(); await sure(p).dblclick(); out.push(await dialog(p).locator("[data-loading]").count()); await p.keyboard.press("Escape"); await wait(100); out.push(await dialog(p).count()); await gone(p); await row(p, "Library").waitFor({ state: "detached" });
  await p.getByRole("button", { name: "Empty trash" }).click(); await dialog(p).waitFor(); await sure(p).dblclick(); out.push(await dialog(p).locator("[data-loading]").count()); await p.getByText("The trash is empty.").waitFor();
  return same([out, asked], [[1, 1, 1, 1], ["POST", "DELETE", "DELETE"]]);
});

// ---- the repairs
await check("W2 a failed delete of each kind says so with the right word; the item stays; the same for Empty trash", () => noisy(async () => {
  const p = await five(), out = [], words = { Library: "prompt", Studio: "prompt", "Linkshell project": "project", Collection: "collection", Document: "document" };
  await p.route("**/api/trash/*", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "" }) : r.continue()));
  for (const [kind, word] of Object.entries(words)) { await purge(row(p, kind)).click(); await sure(p).click(); out.push(await says(p, `Couldn't delete this ${word}. Check that FlowlyStack is running.`)); await gone(p); await wait(250); }
  await p.route("**/api/trash", (r) => (r.request().method() === "DELETE" ? r.abort() : r.continue()));
  await p.getByRole("button", { name: "Empty trash" }).click(); await sure(p).click(); out.push(await says(p, "Couldn't empty the trash. Check that FlowlyStack is running.")); await gone(p);
  return same([out, await rows(p).count()], [Array(6).fill("error"), 5]);
}));
await check("W2 deleting an item that is already gone: no message; the list and the count are loaded again, the focus goes on", () => noisy(async () => {
  const p = await five(); await counted(p, "5"); const [, doc, project] = (await get(p, "trash")).items; await send(p, "DELETE", "trash/" + doc.id); await send(p, "DELETE", "trash/" + project.id);
  await purge(row(p, "Document")).click(); await sure(p).click(); await gone(p); await row(p, "Document").waitFor({ state: "detached" }); await counted(p, "3");
  return same([await toasts(p), await names(p), await focusIs(p, NAMES[3])], [0, [NAMES[0], NAMES[3], NAMES[4]], true]);   // the next one had gone too
}));
for (const way of ["Restore", "Delete forever"]) await check(`W3 after ${way}: other previews stay open; the focus goes to the next name, without one to the previous, in the end to the title`, async () => {
  const p = await five(), out = [], act = async (kind) => { const b = (way === "Restore" ? restore : purge)(row(p, kind)); await b.focus(); await p.keyboard.press("Enter"); if (way !== "Restore") { await p.waitForFunction(() => document.activeElement.closest("[role=alertdialog]")); await p.keyboard.press("Enter"); await gone(p); } await row(p, kind).waitFor({ state: "detached" }); };
  for (const kind of ["Studio", "Collection", "Document"]) { await row(p, kind).locator("[data-name]").click(); await text(row(p, kind)).waitFor(); }
  await act("Document"); out.push(await focusIs(p, NAMES[2]), await text(p).count());
  await act("Library"); out.push(await focusIs(p, NAMES[3]), await text(p).count());
  await act("Linkshell project"); out.push(await focusIs(p, NAMES[3])); await act("Studio"); out.push(await focusIs(p, NAMES[0]), await text(p).count());
  await act("Collection"); await p.getByText("The trash is empty.").waitFor(); out.push(await focusIs(p, "title"));
  return same(out, [true, 2, true, 2, true, true, 1, true]);
});
await check("W3 Enter twice on Restore restores one item, not the next one too", async () => {
  const p = await five(); await restore(row(p, "Document")).focus(); await p.keyboard.press("Enter"); await focusIs(p, NAMES[2]); await p.keyboard.press("Enter"); await text(row(p, "Linkshell project")).waitFor();
  return same((await get(p, "trash")).count, 4);
});
await check("W3 the focus is not taken away when the user has gone on to something else meanwhile", async () => {
  const p = await five(); await p.route("**/restore", async (r) => { await wait(700); await r.continue(); });
  await restore(row(p, "Document")).click(); await p.locator("header").getByRole("button", { name: "Sign out" }).focus(); await row(p, "Document").waitFor({ state: "detached" }); await wait(200);
  return same(await focused(p), "Sign out");
});
await check("W4 the list can't be loaded: the sentence and Try again, which keeps the focus while it does not help, then shows the list", () => noisy(async () => {
  const p = await bare(); await send(p, "DELETE", "trash"); await add(); await p.route("**/api/trash", (r) => r.fulfill({ status: 500, body: "" })); await p.goto(APP + "#/trash");
  const again = p.getByRole("button", { name: "Try again" }); await p.getByText("Could not load the trash.", { exact: true }).waitFor(); await again.focus(); await p.keyboard.press("Enter"); await wait(400);
  const out = [await focused(p), await p.getByText("Could not load the trash.").count()]; await p.unroute("**/api/trash"); await p.keyboard.press("Enter"); await rows(p).first().waitFor();
  return same([out, await again.count(), await focusIs(p, "title")], [["Try again", 1], 0, true]);
}));
await check("W4 a preview that failed says so and is asked for again when it is opened again", () => noisy(async () => {
  const p = await five(), r = row(p, "Document"), name = r.locator("[data-name]"); await p.route("**/api/trash/kd-*", (x) => x.abort()); await name.click(); await text(r).waitFor(); const out = [await text(r).innerText()];
  await p.unroute("**/api/trash/kd-*"); await name.click(); await name.click(); await text(r).getByText("Document “lilies.md”. Restore it to use it again.").waitFor();
  return same(out, ["Could not load this document."]);
}));
await check("the page's own file can't be loaded: it says so, and the other pages go on working", () => noisy(async () => {   // noisy() also takes React's report of the missing file off the list
  const p = await bare(); await p.route("**/assets/trash-*.js", (r) => r.abort()); const before = await p.evaluate(() => performance.getEntriesByType("resource").filter((r) => /assets\/trash-/.test(r.name)).length);
  await p.goto(APP + "#/trash"); await p.getByText("Couldn't open this page. Check that FlowlyStack is running, then try again.").waitFor(); const out = [before, await p.getByRole("heading", { level: 1 }).innerText()];
  await p.goto(APP + "#/gallery"); await p.getByRole("heading", { level: 1, name: "Gallery" }).waitFor(); await p.goto(APP + "#/trash"); await p.getByRole("button", { name: "Try again" }).waitFor();
  await p.unroute("**/assets/trash-*.js"); await p.getByRole("button", { name: "Try again" }).click(); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await rows(p).or(p.getByText("The trash is empty.")).first().waitFor();
  return same(out, [0, "Trash"]);
}));

// ---- keyboard
await check("1.16 1.17 the arrows mark a row as soon as the page is open and stop at the end; ↑ on the first removes the mark; Enter shows and hides; Esc removes the mark, not the preview", async () => {
  const p = await five(), out = [], key = async (k) => { await p.keyboard.press(k); await wait(60); out.push((await lit(p)).join()); };
  await key("Enter"); await key("ArrowUp"); await key("ArrowDown"); await key("ArrowUp"); for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowDown"); await wait(60); out.push((await lit(p)).join());
  await key("ArrowUp"); await p.keyboard.press("Enter"); await text(row(p, "Studio")).waitFor(); await key("Escape"); out.push(await text(p).count());
  await key("Enter"); out.push(await text(p).count());
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await text(p).waitFor({ state: "detached" });
  return same(out, ["", "", NAMES[0], "", NAMES[4], NAMES[3], "", 1, "", 1]);
});
await check("1.16 in a short window the marked row is scrolled into view; from a button or a name the arrows go on from that row", async () => {
  const p = await five({ viewport: { width: 1180, height: 400 } }), out = []; for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowDown");
  await litIs(p, NAMES[4]); const b = await rows(p).last().boundingBox(); out.push(b.y >= 52 && b.y + b.height <= 401);
  await p.keyboard.press("Escape"); await row(p, "Document").locator("[data-name]").focus(); await p.keyboard.press("ArrowDown"); await litIs(p, NAMES[2]); out.push(await focused(p));
  await p.keyboard.press("Escape"); await restore(row(p, "Document")).focus(); await p.keyboard.press("ArrowUp"); await litIs(p, NAMES[0]);
  return same(out, [true, "nothing"]);
});
await check("1.18 a resting mouse lights no second row while the keys are used; a real move removes the mark", async () => {
  const p = await five(), r = row(p, "Studio"), b = await r.boundingBox(), colour = (x) => x.evaluate((e) => getComputedStyle(e).backgroundColor), still = () => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await p.mouse.move(b.x + 500, b.y + 20); await still(); const out = [await colour(r)];
  await p.keyboard.press("ArrowDown"); await wait(50); await still(); out.push(await colour(r), await colour(rows(p).first()), (await lit(p)).length);
  await p.mouse.move(b.x + 505, b.y + 22); await wait(50); await still(); out.push(await colour(r), (await lit(p)).length);
  return same(out, ["rgb(238, 241, 241)", "rgba(0, 0, 0, 0)", "rgb(228, 233, 234)", 1, "rgb(238, 241, 241)", 0]);
});
await check("1.19 the arrows do nothing here while a question, a menu or ⌘K is open", async () => {
  const p = await five(), out = [], press = async () => { for (const k of ["ArrowDown", "ArrowDown"]) await p.keyboard.press(k); await wait(80); out.push((await lit(p)).length); };
  await purge(rows(p).first()).click(); await dialog(p).waitFor(); await press(); await p.keyboard.press("Escape"); await gone(p);
  await p.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button").click(); await p.getByRole("menu").waitFor(); await press(); await p.keyboard.press("Escape"); await p.getByRole("menu").waitFor({ state: "hidden" });
  await p.keyboard.press("Meta+k"); await p.getByRole("dialog", { name: "Command palette" }).waitFor(); await press(); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "hidden" });
  await p.keyboard.press("Escape"); await p.keyboard.press("ArrowDown"); await wait(80); out.push((await lit(p)).length);
  return same(out, [0, 0, 0, 1]);
});
await check("1.20 Tab goes name, Restore, Delete forever; each has a ring; Enter and Space open; the buttons say which item they mean; none lies in another", async () => {
  const p = await five(), out = []; await p.getByRole("button", { name: "Empty trash" }).focus();
  for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); out.push(await focused(p), await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle === "solid" && s.outlineWidth === "2px"; })); }
  await p.keyboard.press("Enter"); await text(row(p, "Document")).waitFor(); await p.keyboard.press("Space"); await text(p).waitFor({ state: "detached" });
  const meant = await rows(p).evaluateAll((l) => l.every((e) => [...e.querySelectorAll("[aria-describedby]")].length === 2 && [...e.querySelectorAll("[aria-describedby]")].every((b) => document.getElementById(b.getAttribute("aria-describedby")) === e.querySelector("[data-name]"))));
  return same([out, meant, await p.locator("main button button").count()], [["name: " + NAMES[0], true, "Restore", true, "Delete forever", true, "name: " + NAMES[1], true], true, 0]);
});

// ---- the count in the sidebar
for (const colorScheme of ["light", "dark"]) await check(`1.21 the count, ${colorScheme}: 0, 1, 99 and 100; a circle on the icon in the strip, at the end of the row when open; the link is still called Trash`, async () => {
  const p = await bare({ colorScheme }), out = [];
  for (const n of [0, 1, 99, 100]) {
    await p.route("**/api/trash/count", (r) => r.fulfill({ json: { count: n } })); await p.reload(); await link(p).waitFor(); await wait(200);
    const look = async () => { if (!await badge(p).count()) return null; const b = await badge(p).boundingBox(), a = await link(p).boundingBox(), i = await link(p).locator("svg").boundingBox(); return [await badge(p).innerText(), await badge(p).evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), b.x >= a.x && b.x + b.width <= a.x + a.width + 6 && b.y >= a.y - 5 && b.y + b.height <= a.y + a.height, b.x < i.x + i.width]; };
    out.push(await look()); await p.locator("[data-pin]").click(); await wait(350); out.push(await look());
    if (n) out.push(await link(p).evaluate((e) => document.getElementById(e.getAttribute("aria-describedby")).textContent));
  }
  return same(out, [null, null, ["1", 12, true, true], ["1", 12, true, false], "1 in trash", ["99", 12, true, true], ["99", 12, true, false], "99 in trash", ["99+", 12, true, true], ["99+", 12, true, false], "100 in trash"]);
});
await check("1.22 W1 the count follows every restore and delete here, and what another tab or an agent did at the next change of page", async () => {
  const p = await five(); await counted(p, "5"); await restore(row(p, "Studio")).click(); await counted(p, "4"); await purge(row(p, "Library")).click(); await sure(p).click(); await counted(p, "3");
  const project = await send(p, "POST", "linkshell", { name: "Made elsewhere" }); await send(p, "DELETE", "linkshell/" + project.project.id); await wait(300); const before = await badge(p).innerText();
  await p.goto(APP + "#/gallery"); await counted(p, "4");
  return same(before, "3");
});
await check("1.23 no message when the count can't be loaded", () => noisy(async () => {
  const p = await bare(); await p.route("**/api/trash/count", (r) => r.abort()); await p.reload(); await link(p).waitFor(); await wait(400);
  return same([await badge(p).count(), await toasts(p), await p.getByRole("alert").count()], [0, 0, 0]);
}));

// ---- the look
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: sizes, nothing under 12px, no sideways scroll, long words`, async () => {
  const p = await bare({ viewport: { width, height }, colorScheme }), long = "Averylongwordwithoutanyspaceinit".repeat(8); await faked(p, [item(1), item(2, { title: long, preview: long, tags: [long, "water"], store: "library", project: long })]); await p.route("**/api/trash/ps-2", (r) => r.fulfill({ json: { text: long } }));
  await open(p); await rows(p).last().locator("[data-name]").click({ position: { x: 5, y: 5 } }); await text(p).waitFor();
  const r = await p.evaluate(() => { const h = (e) => Math.round(e.getBoundingClientRect().height * 10) / 10, q = (s) => document.querySelector("main " + s), small = [...document.querySelectorAll("main *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    return [h(q("li")) >= 68, h(q("li [data-slot=button]")), h(q("li [aria-label='Delete forever']")), h(q("[data-slot=badge]")), getComputedStyle(q("[data-text]")).fontSize, getComputedStyle(q("[data-name]")).fontSize, small, [document.documentElement, q("").closest ? document.querySelector("main") : null].every((e) => e.scrollWidth <= e.clientWidth), [...document.querySelectorAll("main li *")].every((e) => e.getBoundingClientRect().right <= document.querySelector("main ul").getBoundingClientRect().right)]; }).catch((e) => String(e));
  const a = await rows(p).first().locator("[data-name]").boundingBox(), b = await restore(rows(p).first()).boundingBox();
  return same([r, b.y > a.y + a.height && b.x < 120], [[true, 26, 26, 22, "16px", "16px", 0, true, true], width === 400]);
});
await check("touch: Restore and Delete forever answer to 44px and do not overlap", async () => {
  const p = await five({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  const areas = await rows(p).first().locator("[data-slot=button]").evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e, "::after"), w = parseFloat(s.width), h = parseFloat(s.height), x = b.left + b.width / 2; return { w, h, left: x - w / 2, right: x + w / 2 }; }));
  return same([areas.every((a) => a.w >= 44 && a.h >= 44), areas[0].right <= areas[1].left + 0.5], [true, true]) === true || areas;
});
await check("a slow answer says Loading, a quick one does not", async () => {
  const p = await bare(); await p.route("**/api/trash", async (r) => { await wait(1200); await r.continue(); }); await p.evaluate(() => { const t = {}; window.__seen = t; new MutationObserver(() => { const text = document.querySelector("main").innerText; if (/^Trash/.test(text)) t.page ??= performance.now(); if (/Loading/.test(text)) t.loading ??= performance.now(); }).observe(document.body, { childList: true, subtree: true }); });
  await p.goto(APP + "#/trash"); await p.getByText("Loading", { exact: true }).waitFor(); const ms = await p.evaluate(() => window.__seen.loading - window.__seen.page); await rows(p).or(p.getByText("The trash is empty.")).first().waitFor();
  return same([ms > 350 || ms, await p.getByText("Loading", { exact: true }).count()], [true, 0]);
});
