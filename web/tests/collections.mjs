// The Collections list and its setup card. The numbers are the lines of the agreed list for stage 6, step 1 (S6-R1 to R5: its repairs). It
// has its own throwaway server (8399, the app on 5199), because it makes and deletes collections and chooses a model. The model server is a
// fake Ollama started here: nothing leaves the computer. Real build.
import { fakeOllama } from "./fake-models.mjs";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8399, true);   // the Ollama address is a setting here, not locked
await serveApp(8399, 5199, false);
const APP = "http://127.0.0.1:5199/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const ollama = await fakeOllama({ models: ["gemma3:1b"] });

const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const main = (p) => p.locator("main"), rows = (p) => main(p).getByRole("region", { name: "Collections" }).getByRole("listitem"), names = (p) => rows(p).locator("a[data-name]").allInnerTexts();
const card = (p) => main(p).getByRole("region", { name: "Set up" }), dialog = (p) => p.getByRole("dialog"), alert = (p) => dialog(p).getByRole("alert");
const search = (p) => main(p).getByRole("searchbox", { name: "Search collections" }), hash = (p) => new URL(p.url()).hash;
const column = (p, label) => main(p).getByRole("group", { name: "Sort by" }).getByRole("button", { name: new RegExp("^" + label) });
const marked = (p) => main(p).getByRole("group", { name: "Sort by" }).locator("button[aria-pressed=true]").allInnerTexts().then((l) => l.map((t) => t.split("\n")[0]));
const count = (p) => main(p).getByRole("status").filter({ hasText: /collection/ }).innerText();
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const press = (l, name) => l.getByRole("button", { name, exact: true }).click();
const row = (p, name) => rows(p).filter({ has: p.locator("a[data-name]", { hasText: new RegExp("^" + name + "$") }) });
const more = async (p, name, item) => { await row(p, name).getByRole("button", { name: "More" }).click(); await p.getByRole("menuitem", { name: item }).click(); };
/** Waits until the names are these. */
async function until(p, want) { for (let i = 0; i < 60 && JSON.stringify(await names(p)) !== JSON.stringify(want); i++) await wait(50); return names(p); }

async function open(query = "", options) {
  const p = await signedIn("#/dashboard", options, APP);
  await p.evaluate((h) => { location.hash = h; }, "#/collections" + query);
  await rows(p).first().waitFor();
  return p;
}
const MINE = "My prompts";

// ---- the setup card, first: nothing is chosen yet
await check("1.16 S6-R4 a failed setup check says so, with Try again; the list works on", async () => {
  const p = await signedIn("#/dashboard", undefined, APP);
  let fail = true;
  await p.route("**/api/collections/setup*", (r) => (fail ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
  return noisy(async () => {
    await p.evaluate(() => { location.hash = "#/collections"; });
    await main(p).getByText("Couldn't check the setup.", { exact: true }).waitFor(); await rows(p).first().waitFor();
    fail = false; await press(main(p), "Try again"); await card(p).waitFor();
  });
});
await check("1.16 Ollama not reachable: said, with the way to Connections", async () => {
  const p = await open(); await card(p).waitFor();
  const out = [await card(p).getByRole("heading").innerText(), await card(p).getByText("Ollama is not reachable at 127.0.0.1:1").count(), await card(p).getByRole("link", { name: "Connections" }).getAttribute("href")];
  return same(out, ["Get ready to search your documents", 1, "#/settings/connections"]);
});
await check("1.16 no embedding model: the command with Copy, Show all models, Check again; then choose one and the card goes", async () => {
  const p = await open();
  await send(p, "PUT", "settings/connections", { ollama: { url: ollama.url } });
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await card(p).waitFor(); await press(card(p), "Check again");
  await card(p).getByText(`Ollama is running at ${new URL(ollama.url).host}`).waitFor();
  const out = [await card(p).locator("code").innerText()], pick = card(p).getByRole("combobox", { name: "Embedding model" });
  await press(card(p), "Copy"); out.push(await p.evaluate(() => navigator.clipboard.readText()), await pick.isDisabled());
  await press(card(p), "Show all models"); await pick.click(); await p.getByRole("option").first().waitFor(); out.push((await p.getByRole("option").allInnerTexts()).join()); await p.keyboard.press("Escape");
  await press(card(p), "Embedding models only");
  ollama.models = ["gemma3:1b", "embeddinggemma:latest"];
  await press(card(p), "Check again"); await card(p).getByText("An embedding model is installed").waitFor();
  await pick.click(); await p.getByRole("option", { name: "embeddinggemma:latest" }).click();
  await toast(p, "Using embeddinggemma:latest. Indexing starts now."); await card(p).waitFor({ state: "detached" });
  out.push((await get(p, "settings")).sections.knowledge.embedding_model);
  return same(out, ["ollama pull embeddinggemma", "ollama pull embeddinggemma", true, "Choose a model…,gemma3:1b", "embeddinggemma:latest"]);
});
await check("1.16 a chosen model that is no longer installed brings the card back and says which", async () => {
  ollama.models = ["gemma3:1b"];
  const p = await open(); await card(p).waitFor();
  const out = await card(p).getByText("embeddinggemma:latest is chosen but not installed.").count();
  ollama.models = ["gemma3:1b", "embeddinggemma:latest"];
  return same(out, 1);
});

// ---- the list
await check("1.1 1.5 1.8 1.14 1.18 the words, My prompts first and not counted, the breadcrumb, nothing matching", async () => {
  const p = await open(), out = [await main(p).getByRole("heading", { level: 1 }).innerText(), await main(p).getByText("Import documents and chat with them, together with your prompts.").count(),
    await count(p), await names(p), await row(p, MINE).getByText("built in").count(), (await row(p, MINE).locator("[data-meta]").innerText()).replace(/\d+ prompts/, "n prompts"),
    (await p.getByRole("navigation", { name: "Breadcrumb" }).innerText()).replace(/\s+/g, " ")];
  await row(p, MINE).getByRole("button", { name: "More" }).click(); await p.getByRole("menuitem").first().waitFor(); out.push(await p.getByRole("menuitem").allInnerTexts()); await p.keyboard.press("Escape");
  await search(p).fill("zzz"); await main(p).getByText("Nothing matches these filters.").waitFor(); out.push(await count(p));
  return same(out, ["Collections", 1, "0 collections", [MINE], 1, "Library + Studio · n prompts · always in sync", "Knowledge / Collections", ["Rename"], "0 collections"]);
});
await check("1.13 S6-R1 New collection: a name is asked for; a refusal keeps the dialog and the words; then the collection's page", async () => {
  const p = await open(), out = [];
  await p.keyboard.press("Meta+Alt+N"); await dialog(p).waitFor();
  out.push(await dialog(p).locator("label").allInnerTexts(), await dialog(p).locator("input").evaluateAll((l) => l.map((i) => i.placeholder)));
  await press(dialog(p), "Create"); out.push(await alert(p).innerText());
  await dialog(p).getByLabel("Name").fill("Zebra notes"); await dialog(p).getByLabel("What is in it (optional)").fill("About the pond");
  await dialog(p).getByLabel(/Tags/).fill("pond, work, pond,");
  await p.route("**/api/collections", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500, json: { detail: "The disk is full." } }) : r.fallback()));
  await noisy(async () => { await press(dialog(p), "Create"); await alert(p).getByText("Could not create the collection: The disk is full.").waitFor(); });
  out.push(await dialog(p).getByLabel("Name").inputValue(), await dialog(p).getByLabel(/Tags/).inputValue());
  await p.unrouteAll(); await press(dialog(p), "Create"); await main(p).getByText("This page is not rebuilt yet.", { exact: false }).waitFor();
  const made = (await get(p, "collections")).items.find((c) => c.name === "Zebra notes");
  out.push(hash(p) === `#/collections/${made.id}/documents`, made.tags, made.description);
  return same(out, [["Name", "What is in it (optional)", "Tags (optional, separated by commas)"], ["Product docs", "Manuals and release notes for the app", "work, reference"], "Give the collection a name.", "Zebra notes", "pond, work, pond,", true, ["pond", "work"], "About the pond"]);
});
await check("1.7 a row: name, counts, description, tags, the state; the whole row opens it", async () => {
  const p = await open(), r = row(p, "Zebra notes");
  const out = [await r.locator("[data-meta]").innerText(), await r.locator("[data-description]").innerText(), await r.locator("[data-tags] > *").allInnerTexts(), await r.locator("[data-state]").innerText()];
  await r.click({ position: { x: 300, y: 8 } }); await main(p).getByText("This page is not rebuilt yet.", { exact: false }).waitFor(); out.push(/^#\/collections\/col-/.test(hash(p)));
  return same(out, ["0 documents · 0 passages · edited just now", "About the pond", ["pond", "work"], "Add documents", true]);
});
await check("1.2 1.3 1.4 1.6 S6-R5 search, Show and sorting, all in the address, without new Back steps; searching: newest first, nothing marked", async () => {
  const p = await open();
  for (const [name, description] of [["Alpha pond", ""], ["Pond", "shelf"]]) { await wait(20); await send(p, "POST", "collections", { name, description }); }
  await p.reload(); await rows(p).first().waitFor();
  const out = [await until(p, [MINE, "Pond", "Alpha pond", "Zebra notes"]), await marked(p), await count(p)], steps = await p.evaluate(() => history.length);
  await column(p, "Name").click(); out.push(await until(p, [MINE, "Alpha pond", "Pond", "Zebra notes"]), hash(p));
  await column(p, "Name").click(); out.push(await until(p, [MINE, "Zebra notes", "Pond", "Alpha pond"]), hash(p));
  await column(p, "Documents").click(); out.push(hash(p)); await column(p, "Edited").click(); out.push(hash(p));
  await p.goto(APP + "#/collections"); await p.reload(); await rows(p).first().waitFor();
  await search(p).fill("pond"); await until(p, ["Pond", "Alpha pond", "Zebra notes"]); out.push(await names(p), await marked(p), hash(p));
  await column(p, "Edited").click(); out.push(await marked(p).then((l) => l.length), hash(p));
  await column(p, "Edited").click(); out.push(await until(p, ["Zebra notes", "Alpha pond", "Pond"]));
  await p.reload(); await rows(p).first().waitFor(); out.push(await search(p).inputValue(), await names(p));
  await search(p).fill(""); await main(p).getByRole("combobox", { name: "Show" }).click(); await p.getByRole("option").first().waitFor(); out.push(await p.getByRole("option").allInnerTexts()); await p.getByRole("option", { name: "Starred" }).click();
  await main(p).getByText("Nothing matches these filters.").waitFor(); out.push(hash(p).includes("show=starred"), (await p.evaluate(() => history.length)) - steps <= 1);
  return same(out, [[MINE, "Pond", "Alpha pond", "Zebra notes"], ["Edited"], "3 collections", [MINE, "Alpha pond", "Pond", "Zebra notes"], "#/collections?sort=name&dir=asc",
    [MINE, "Zebra notes", "Pond", "Alpha pond"], "#/collections?sort=name&dir=desc", "#/collections?sort=documents&dir=desc", "#/collections?sort=edited&dir=desc",
    ["Pond", "Alpha pond", "Zebra notes"], [], "#/collections?q=pond", 1, "#/collections?q=pond&sort=edited&dir=desc", ["Zebra notes", "Alpha pond", "Pond"], "pond", ["Zebra notes", "Alpha pond", "Pond"], ["All", "Ready", "Preparing", "Starred"], true, true]);
});
await check("1.3 a slow, older answer does not replace a newer one", async () => {
  const p = await open();
  await p.route(/collections\?q=zeb&/, async (r) => { await wait(900); await r.continue(); });
  await search(p).fill("zeb"); await wait(300); await search(p).fill("alpha"); await wait(1400);
  return same(await names(p), ["Alpha pond"]);
});
await check("1.7 1.9 each state has its word and a dot; while one is being prepared the list asks again every 2 s, then stops", async () => {
  const p = await signedIn("#/dashboard", undefined, APP), states = ["ready", "preparing", "waiting_model", "keyword", "empty", "failed"];
  let preparing = true; const asked = [];
  const made = () => states.map((status, i) => ({ id: "col-" + i, name: "C" + i, description: "", tags: [], star: false, documents: 2, passages: 1, failed: status === "failed" ? 1 : 0, status: status === "preparing" && !preparing ? "ready" : status, progress: 0.63, updated_at: Date.now() / 1000 }));
  await p.route("**/api/collections?*", (r) => { asked.push(Date.now()); r.fulfill({ json: { items: made(), total: 6 } }); });
  await p.evaluate(() => { location.hash = "#/collections"; }); await rows(p).first().waitFor();
  const out = [await rows(p).locator("[data-state]").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim())), await rows(p).locator("[data-state] [aria-hidden=true].rounded-full").count(),
    await rows(p).nth(1).locator("[data-state] span[style]").evaluate((e) => e.style.width), (await rows(p).nth(5).locator("[data-meta]").innerText()).includes("1 failed")];
  await wait(4600); out.push(asked.length >= 3);
  preparing = false; await wait(2400); const at = asked.length; await wait(2600); out.push(asked.length - at);
  preparing = true; await p.reload(); await rows(p).first().waitFor(); await p.evaluate(() => { location.hash = "#/trash"; }); await wait(300); const gone = asked.length; await wait(2600); out.push(asked.length - gone);
  return same(out, [["Ready", "Preparing 63%", "Waiting for a model", "Keyword search", "Add documents", "Failed"], 6, "63%", true, true, 0, 0]);
});
await check("1.10 the star is saved at once, also for My prompts; a failure says so and takes it back", async () => {
  const p = await open(), out = [], star = (n) => row(p, n).locator("[data-star]");
  await star("Pond").click(); await wait(400); await star(MINE).click(); await wait(400); await p.reload(); await rows(p).first().waitFor();
  out.push(await star("Pond").getAttribute("aria-pressed"), await star(MINE).getAttribute("aria-pressed"));
  await p.route("**/api/collections/col-*", (r) => r.fulfill({ status: 500, json: { detail: "no" } }));
  await noisy(async () => { await star("Pond").click(); await toast(p, "Could not save the star."); await wait(300); });
  out.push(await star("Pond").getAttribute("aria-pressed"));
  await p.unrouteAll(); await star("Pond").click(); await star(MINE).click(); await wait(400);
  return same(out, ["true", "true", "true"]);
});
await check("1.11 S6-R2 Rename: a name is asked for; a refusal keeps the dialog; the same name asks nothing", async () => {
  const p = await open(), out = [], sent = []; p.on("request", (r) => { if (r.method() === "PATCH") sent.push(r.url()); });
  await more(p, "Pond", "Rename"); const field = dialog(p).getByLabel("Name"); out.push(await field.inputValue());
  await field.fill("  "); await field.press("Enter"); out.push(await alert(p).innerText());
  await field.fill("Pond"); await field.press("Enter"); await dialog(p).waitFor({ state: "hidden" }); out.push(sent.length);
  await more(p, "Pond", "Rename"); await field.fill("Koi <b>pond</b>");
  await p.route("**/api/collections/col-*", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } }));
  await noisy(async () => { await press(dialog(p), "Rename"); await alert(p).getByText("Could not rename: The disk is full.").waitFor(); });
  out.push(await field.inputValue());
  await p.unrouteAll(); await press(dialog(p), "Rename"); await dialog(p).waitFor({ state: "hidden" }); await row(p, "Koi <b>pond</b>").waitFor();
  await more(p, "Koi <b>pond</b>", "Rename"); out.push(await field.inputValue()); await field.fill("Pond"); await field.press("Enter"); await row(p, "Pond").waitFor();
  return same(out, ["Pond", "Give the collection a name.", 0, "Koi <b>pond</b>", "Koi <b>pond</b>"]);
});
await check("1.12 Delete asks nothing, has Undo, and the Trash count follows; failures say so", async () => {
  const p = await open(), out = [], trash = () => p.locator('aside a[href="#/trash"]').innerText().then((t) => t.replace(/\D/g, ""));
  const before = await names(p);
  await more(p, "Alpha pond", "Delete"); await toast(p, "Deleted “Alpha pond”"); await row(p, "Alpha pond").waitFor({ state: "detached" });
  await wait(300); out.push(await p.getByRole("alertdialog").count(), await trash());
  await p.locator("[data-slot=toast-action]").click(); await row(p, "Alpha pond").waitFor(); await wait(300); out.push(await trash(), JSON.stringify(await names(p)) === JSON.stringify(before));
  await p.route("**/api/collections/col-*", (r) => r.fulfill({ status: 500, json: { detail: "The disk is full." } }));
  await noisy(async () => { await more(p, "Alpha pond", "Delete"); await toast(p, "Could not delete: The disk is full."); });
  await p.unrouteAll(); await more(p, "Alpha pond", "Delete"); await toast(p, "Deleted “Alpha pond”");
  await p.route("**/api/trash/*/restore", (r) => r.fulfill({ status: 500, json: { detail: "no" } }));
  await noisy(async () => { await p.locator("[data-slot=toast-action]").click(); await toast(p, "Could not undo. Restore it from Trash."); });
  return same(out, [0, "1", "", true]);
});
await check("1.4 1.5 1.14 each Show choice asks the server for it, at most 200; Starred lists the starred one; My prompts is not counted", async () => {
  const p = await signedIn("#/dashboard", undefined, APP), asked = [], out = [];
  p.on("request", (r) => { const u = new URL(r.url()); if (u.pathname === "/api/collections") asked.push(u.searchParams.get("show") + " " + u.searchParams.get("page_size")); });
  const id = (await get(p, "collections")).items.find((c) => c.name === "Pond").id;
  await send(p, "PATCH", "collections/" + id, { star: true }); await send(p, "PATCH", "collections/prompts", { star: false });
  await p.evaluate(() => { location.hash = "#/collections"; }); await rows(p).first().waitFor();
  for (const choice of ["Ready", "Preparing", "Starred", "All"]) {
    await main(p).getByRole("combobox", { name: "Show" }).click(); await p.getByRole("option", { name: choice }).click(); await p.getByRole("listbox").waitFor({ state: "hidden" }); await wait(400);
    if (choice === "Starred") out.push(await names(p), await count(p));
  }
  await send(p, "PATCH", "collections/" + id, { star: false });
  return same([out, ["all 200", "ready 200", "preparing 200", "starred 200"].filter((a) => !asked.includes(a))], [[["Pond"], "1 collection"], []]);
});
await check("S6-R3 the list can't be loaded: said, with Try again", async () => {
  const p = await signedIn("#/dashboard", undefined, APP); let fail = true;
  await p.route("**/api/collections?*", (r) => (fail ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
  return noisy(async () => {
    await p.evaluate(() => { location.hash = "#/collections"; }); await main(p).getByText("Could not load the collections.", { exact: true }).waitFor();
    fail = false; await press(main(p), "Try again"); await rows(p).first().waitFor();
  });
});
await check("1.15 the arrows from the search field, Enter opens, Esc lets go; the Search key", async () => {
  const p = await open(), out = [], lit = () => rows(p).evaluateAll((l) => l.findIndex((e) => e.dataset.row === "lit"));
  await p.keyboard.press("Meta+Shift+S"); out.push(await search(p).evaluate((e) => e === document.activeElement));
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); out.push(await lit());
  await p.keyboard.press("Escape"); out.push(await lit()); await search(p).focus(); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
  await main(p).getByText("This page is not rebuilt yet.", { exact: false }).waitFor(); out.push(hash(p));
  return same(out, [true, 1, -1, "#/collections/prompts"]);
});
await check("1.17 ⌘K: New collection from anywhere, the setup entry, and each collection by name once the list has been loaded", async () => {
  const p = await signedIn("#/dashboard", undefined, APP), out = [];
  const all = async () => { await p.keyboard.press("Meta+K"); await p.getByRole("option").first().waitFor(); return p.getByRole("option").allInnerTexts().then((l) => l.map((t) => t.split("\n")[0])); };
  const ours = (l) => l.slice(l.indexOf("New collection"), l.indexOf("Pin sidebar open"));
  out.push(ours(await all())); await p.keyboard.press("Escape"); await wait(300);
  await p.evaluate(() => { location.hash = "#/collections"; }); await rows(p).first().waitFor(); await p.evaluate(() => { location.hash = "#/dashboard"; }); await wait(300);
  out.push(ours(await all()).sort()); await p.getByRole("option", { name: /^New collection/ }).click(); await dialog(p).getByLabel("Name").waitFor(); out.push(hash(p));
  return same(out, [["New collection", "Set up the embedding model"], ["My prompts", "New collection", "Pond", "Set up the embedding model", "Zebra notes"], "#/collections"]);
});
await check("day, night, 1180 x 560 and 400 wide: nothing runs off the side; a long name is cut; touch", async () => {
  const p0 = await open(); await send(p0, "POST", "collections", { name: "A very long name " + "lantern".repeat(8), description: "word ".repeat(60), tags: ["a".repeat(30)] });
  const out = [];
  for (const [viewport, colorScheme, touch] of [[{ width: 1600, height: 900 }, "light"], [{ width: 1600, height: 900 }, "dark"], [{ width: 1180, height: 560 }, "light"], [{ width: 400, height: 800 }, "dark", true]]) {
    const p = await open("", { viewport, colorScheme, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
    out.push(await p.evaluate(() => { const m = document.querySelector("main"); return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth; }));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/collections-${viewport.width}-${colorScheme}.png` });
    await (touch ? p.getByRole("button", { name: /^New collection/ }).tap() : p.getByRole("button", { name: /^New collection/ }).click()); await dialog(p).waitFor();
    await wait(400); out.push(await dialog(p).evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 || [r.left, r.right, r.bottom, innerWidth, innerHeight]; }));
  }
  return same(out, Array(8).fill(true));
});
await ollama.off();
