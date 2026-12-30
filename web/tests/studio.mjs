// The Prompt Studio list. The numbers are the lines of the agreed list for stage 5 (S5-R1 to R3: its repairs). It has its own throwaway
// server (8394, the app on 5195), because it makes its own prompts and pictures through the API, and deletes some. Real build.
import { crc32, deflateSync } from "node:zlib";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8394);
await serveApp(8394, 5195, false);
const APP = "http://127.0.0.1:5195/", API = APP + "api/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- made-up pictures and prompts
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
/** A PNG of one colour, 640 x 360. */
function png(colour = [47, 102, 144]) {
  const head = Buffer.alloc(13), line = Buffer.concat([Buffer.from([0]), Buffer.from(Array(640).fill(colour).flat())]);
  head.writeUInt32BE(640); head.writeUInt32BE(360, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(Array(360).fill(line)))), chunk("IEND", Buffer.alloc(0))]);
}
const file = (name, buffer = png()) => ({ name, mimeType: "image/png", buffer });
const COLOURS = [[47, 102, 144], [31, 122, 77], [185, 62, 16], [36, 56, 64], [138, 90, 0], [191, 46, 33]];
const made = {};
{
  const p = await signedIn("", {}, APP), request = p.context().request;
  const post = async (path, data) => (await request.post(API + path, { data })).json();
  for (let i = 1; i <= 33; i++) await post("studio", { title: `Card ${String(i).padStart(2, "0")}`, text: `Made-up card number ${i}.\n\nKeep it short.`, tags: i % 2 ? ["garden"] : ["boats"] });
  const add = async (key, body, change) => { const d = await post("studio", body); made[key] = d.id; if (change) await request.patch(API + "studio/" + d.id, { data: change }); return d.id; };
  await add("markup", { title: "<b>Bold</b> is only text", text: "Show <b>this</b> as text for {{reader}} and {{place}}.", tags: ["a&b <b>", "writing", "code", "extra", "more"] }, { status: "final", target: "Claude", note: "Worked well for the boathouse.", link: { url: "https://example.com/pond", title: "Lantern notes" } });
  await add("purpose", { title: "A prompt with a purpose", text: "The long words of the prompt itself.", tags: ["writing"] }, { status: "refined", purpose: "Saves time on a weekly job." });
  await add("two", { title: "Two pictures", text: "Look at both.", tags: [] });
  await add("six", { title: "Pond colour namer", text: "Name the colours of {{subject}}.", tags: ["writing"] });
  for (const [key, n] of [["two", 2], ["six", 6]]) for (let i = 0; i < n; i++) await request.post(`${API}studio/${made[key]}/images?name=p${i}.png`, { data: png(COLOURS[i]), headers: { "Content-Type": "image/png" } });
  await p.context().close();
}
const TOTAL = 40;   // 3 of the test server, 33 cards and 4 special ones

const open = async (query = "", options = {}, view) => {
  const p = await signedIn("", options, APP);
  if (view) await p.evaluate((v) => localStorage.setItem("flowlystack-studio-view", v), view);
  await p.evaluate((q) => { location.hash = "#/studio" + q; }, query);
  await p.getByRole("heading", { level: 1, name: "Prompt Studio" }).waitFor();
  await list(p).locator("li").first().or(p.locator("main").getByText(/^No Studio prompts|^Nothing matches|could not be loaded/)).first().waitFor();
  return p;
};
const get = async (p, path) => (await p.context().request.get(API + path)).json(), send = async (p, method, path, data) => (await p.context().request.fetch(API + path, { method, data })).status();
const list = (p) => p.locator("[aria-label='Studio prompts'] > ul"), cards = (p) => list(p).locator(":scope > li"), names = (p) => list(p).locator("[data-name]").allInnerTexts();
const card = (p, title) => cards(p).filter({ has: p.getByRole("link", { name: title, exact: true }) });
const filters = (p) => p.getByRole("region", { name: "Filters" }), counts = (p, text) => filters(p).getByRole("status").filter({ hasText: new RegExp(`^${text}$`) }).waitFor();
const field = (p) => p.getByRole("searchbox", { name: "Search Studio prompts" });
const hash = (p) => decodeURIComponent(new URL(p.url()).hash).replaceAll("+", " "), until = (p, want) => p.waitForFunction((w) => decodeURIComponent(location.hash).replaceAll("+", " ") === w, want);
const view = (p, name) => p.getByRole("group", { name: "View" }).getByRole("button", { name });
const starred = (p) => filters(p).getByRole("button", { name: "Starred" });
const sort = (p, name) => p.getByRole("group", { name: "Sort by" }).getByRole("button", { name: new RegExp("^" + name) });
const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
const says = async (p, text) => { await toast(p).getByText(text, { exact: true }).waitFor(); return toast(p).getAttribute("data-type"); };
const dialog = (p) => p.getByRole("alertdialog"), bin = (row) => row.getByRole("button", { name: "Move to trash" });
const trash = async (p, row) => { await bin(row).click(); await dialog(p).getByRole("button", { name: "Move to trash" }).click(); await dialog(p).waitFor({ state: "hidden" }); };
const lit = async (p) => list(p).locator(":scope > [data-row=lit] [data-name]").allInnerTexts();
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.getAttribute("aria-label") ?? e.textContent; });
const main = (p) => p.locator("main"), scrolled = (p) => main(p).evaluate((e) => Math.round(e.scrollTop));
const end = (p) => p.locator("[data-end]"), toEnd = async (p) => { await main(p).evaluate((e) => e.scrollTo({ top: e.scrollHeight })); };
const all = async (p) => { for (let i = 0; i < 12 && !(await end(p).filter({ hasText: "That's all" }).count()); i++) { await toEnd(p); await wait(250); } };
const quick = (p) => p.getByRole("region", { name: "Quick add" }), words = (p) => quick(p).getByRole("textbox", { name: "Write a prompt" }), saveQuick = (p) => quick(p).getByRole("button", { name: /^Save/ });
const choose = async (p, files) => { const [chooser] = await Promise.all([p.waitForEvent("filechooser"), quick(p).getByRole("button", { name: "Add pictures" }).click()]); await chooser.setFiles(files); };
const waiting = (p) => quick(p).getByRole("list", { name: "Pictures to add" }).locator("li");

/** A prompt page, or the new one, is on screen. */
const opening = (p) => p.locator('textarea[aria-label="Prompt text"]').waitFor();

// ---- the page, the address, the view
await check("1.1 1.3 the heading; cards at first; List is remembered after a reload", async () => {
  const p = await open(), out = [await p.locator("main p").first().innerText(), await p.getByText("// workspace").count(), await view(p, "Cards").getAttribute("aria-pressed"), await quick(p).count()];
  await view(p, "List").click(); await cards(p).nth(29).waitFor(); await p.reload(); await cards(p).first().waitFor();
  out.push(await view(p, "List").getAttribute("aria-pressed"), await quick(p).count(), await p.evaluate(() => localStorage.getItem("flowlystack-studio-view")));
  return same(out, ["The prompts you write on purpose and rely on. Keep every version and mark each one Draft, Refined or Final.", 0, "true", 1, "true", 0, "list"]);
});
await check("1.4 search as you type: marks in title, preview and tags; a match in the note or link title shows that line; text stays text", async () => {
  const p = await open(), out = [];
  await field(p).pressSequentially("bold", { delay: 40 }); await counts(p, `1 of ${TOTAL}`);
  out.push(await names(p), await main(p).locator("b").count(), await list(p).locator("mark").first().innerText(), hash(p));
  await field(p).fill("boathouse"); await list(p).locator("[data-note] mark").waitFor(); out.push(await list(p).locator("[data-note] mark").innerText());
  await field(p).fill("lantern"); await list(p).locator("[data-link] mark").waitFor(); out.push(await list(p).locator("[data-link] mark").innerText());
  await field(p).fill("zzzz"); await p.getByText("Nothing matches these filters.").waitFor(); await counts(p, `0 of ${TOTAL}`);
  return same(out, [["<b>Bold</b> is only text"], 0, "Bold", "#/studio?q=bold", "boathouse", "Lantern"]);
});
await check("1.2 1.5 1.6 1.8 status with its counts and Starred: each in the address, with no new step back; a reload keeps them", async () => {
  const p = await open(), out = [], d = await get(p, "studio"), steps = await p.evaluate(() => history.length);
  await filters(p).getByRole("combobox", { name: "Status" }).click(); await p.getByRole("option").nth(3).waitFor(); out.push(await p.getByRole("option").allInnerTexts());
  await p.getByRole("option", { name: /^Refined/ }).click(); await counts(p, `1 of ${TOTAL}`); out.push(hash(p));
  await starred(p).click(); await counts(p, `0 of ${TOTAL}`); out.push(await starred(p).getAttribute("aria-pressed"), hash(p), await p.evaluate(() => history.length) - steps);
  await p.reload(); await counts(p, `0 of ${TOTAL}`); out.push(await filters(p).getByRole("combobox", { name: "Status" }).innerText().then((t) => t.startsWith("Refined")), await starred(p).getAttribute("aria-pressed"));
  await starred(p).click(); await counts(p, `1 of ${TOTAL}`);
  const n = Object.fromEntries(d.statuses.map((s) => [s.name, s.n]));
  return same(out, [["All statuses", `Draft (${n.draft})`, `Refined (${n.refined})`, `Final (${n.final})`], "#/studio?status=refined", "true", "#/studio?status=refined&show=starred", 0, true, "true"]);
});
await check("1.7 Tags: find, pick several (all must match), counts, chips with ×, Clear from two; any character", async () => {
  const p = await open(), out = [], button = p.locator("[data-tags-menu]"), panel = p.locator("[data-slot=popover-popup]"), tag = (name) => panel.getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) });
  await button.click(); await panel.waitFor(); await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Find a tag").catch(() => {});   // the focus comes a moment after the panel
  out.push(await active(p));
  await tag("writing").click(); const one = (await get(p, "studio?tag=writing")).matched; await counts(p, `${one} of ${TOTAL}`); out.push(await panel.count(), await button.innerText().then((t) => t.startsWith("Tags · 1")));
  await tag("a&b <b>").click(); await counts(p, `1 of ${TOTAL}`); out.push(hash(p), await filters(p).getByRole("button", { name: "Clear" }).count(), await main(p).locator("b").count());
  await p.keyboard.press("Escape"); await panel.waitFor({ state: "hidden" });
  await filters(p).getByRole("button", { name: "Clear" }).click(); await counts(p, `${TOTAL} of ${TOTAL}`); out.push(hash(p));
  return same(out, ["Find a tag", 1, true, "#/studio?tag=writing&tag=a&b <b>", 1, 0, "#/studio"]);
});
await check("1.9 sorting: Title from A, a second press turns it; Relevance while searching", async () => {
  const p = await open(), out = [], first = async (q) => (await get(p, "studio?" + q)).items[0].title, shows = async (q) => list(p).locator("[data-name]").first().filter({ hasText: await first(q) }).waitFor();
  await sort(p, "Title").click(); await until(p, "#/studio?sort=title&dir=asc"); await shows("sort=title&desc=false");
  await sort(p, "Title").click(); await until(p, "#/studio?sort=title&dir=desc"); await shows("sort=title&desc=true");
  await sort(p, "Updated at").click(); await until(p, "#/studio"); out.push(await sort(p, "Relevance").count());
  await p.reload(); await cards(p).first().waitFor(); await field(p).fill("card"); await sort(p, "Relevance").waitFor(); out.push(await sort(p, "Relevance").getAttribute("aria-pressed"), hash(p));
  return same(out, [0, "true", "#/studio?q=card"]);
});

// ---- cards
await check("1.10 1.11 1.14 1.15 1.16 a card: cover or tint, picture count, title, three tags and +N, the purpose else the words, status, link, Trash", async () => {
  const p = await open(), out = [], m = card(p, "<b>Bold</b> is only text"), u = card(p, "A prompt with a purpose"), six = card(p, "Pond colour namer");
  out.push(await m.locator("img").count(), await m.locator("[data-count-pictures]").count(), await six.locator("[data-count-pictures]").innerText(), (await six.locator("img").first().getAttribute("src")).endsWith("/thumb"));
  out.push(await m.locator("[data-slot=badge]").allInnerTexts(), await u.locator("[data-preview]").innerText(), await m.locator("[data-prompt] .small").innerText(), await main(p).locator("b").count());
  const link = m.getByRole("link", { name: "example.com ↗" });
  out.push(await link.getAttribute("target"), await link.getAttribute("rel"), await bin(m).count(), await u.locator("a").count());
  return same(out, [0, 0, "6", true, ["a&b <b>", "writing", "code", "+2", "Final"], "Saves time on a weekly job.", "Prompt", 0, "_blank", "noopener noreferrer", 1, 1]);
});
await check("1.12 up to four thumbnails and +2; a press shows that picture, nothing is saved and the prompt does not open", async () => {
  const p = await open(), out = [], six = card(p, "Pond colour namer"), two = card(p, "Two pictures"), cover = () => six.locator("img").first().getAttribute("src");
  const sent = []; p.on("request", (r) => { if (r.method() !== "GET") sent.push(r.method()); });
  out.push(await six.getByRole("button", { name: /^Show picture/ }).count(), await six.getByText("+2", { exact: true }).count(), await two.getByRole("button", { name: /^Show picture/ }).count());
  const before = await cover(); await six.getByRole("button", { name: "Show picture 3 of 6" }).click(); out.push(await cover() !== before, await six.getByRole("button", { name: "Show picture 3 of 6" }).getAttribute("aria-pressed"), hash(p), sent.length);
  return same(out, [4, 1, 2, true, "true", "#/studio", 0]);
});
await check("1.13 the star is saved at once; a failure puts it back and says so; in Starred the card then leaves", () => noisy(async () => {
  const p = await open(), out = [], u = card(p, "A prompt with a purpose"), saved = async () => (await get(p, "studio/" + made.purpose)).meta.starred;
  await u.getByRole("button", { name: "Star this prompt" }).click(); await u.getByRole("button", { name: "Remove the star" }).waitFor(); await wait(300); out.push(await saved(), hash(p));
  await p.route("**/api/studio/ps-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "disk full" } }) : r.continue()));
  await u.getByRole("button", { name: "Remove the star" }).click(); out.push(await says(p, "Could not change the star: disk full"), await u.getByRole("button", { name: "Remove the star" }).count()); await p.unroute("**/api/studio/ps-*");
  await starred(p).click(); await counts(p, `1 of ${TOTAL}`); await u.getByRole("button", { name: "Remove the star" }).click(); await counts(p, `0 of ${TOTAL}`); out.push(await saved());
  return same(out, [true, "#/studio", "error", 1, false]);
}));
await check("1.15 1.19 Copy takes the whole text, on a card and in a row; a failed copy says so; neither opens the prompt", async () => {
  const p = await open(), out = []; await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await card(p, "A prompt with a purpose").getByRole("button", { name: "Copy" }).click(); await wait(100); out.push(await p.evaluate(() => navigator.clipboard.readText()), hash(p));
  await view(p, "List").click(); await cards(p).nth(29).waitFor(); await card(p, "<b>Bold</b> is only text").getByRole("button", { name: "Copy prompt" }).click(); await wait(100); out.push(await p.evaluate(() => navigator.clipboard.readText()));
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no")); document.execCommand = () => false; }); await cards(p).first().getByRole("button", { name: "Copy prompt" }).click(); await says(p, "Could not copy. Select the text and copy it by hand.");
  return same(out, ["The long words of the prompt itself.", "#/studio", "Show <b>this</b> as text for {{reader}} and {{place}}."]);
});
await check("1.17 12 at first, 12 more near the end, then that is all; Back to top after a long scroll; no card twice", async () => {
  const p = await open(), out = [await cards(p).count()];
  await toEnd(p); await cards(p).nth(23).waitFor(); await all(p);
  const n = await names(p); out.push(n.length, new Set(n).size, await end(p).innerText());
  const top = p.getByRole("button", { name: "Back to top" }); await top.click(); await top.waitFor({ state: "detached" }); out.push(true);
  return same(out, [12, TOTAL, TOTAL, `That's all ${TOTAL} prompts.`, true]);
});
await check("1.17 a window tall enough needs no scrolling to fill itself; 12 prompts say nothing at the end", async () => {
  const p = await open("", { viewport: { width: 1600, height: 6000 } }), out = [];
  await end(p).filter({ hasText: "That's all" }).waitFor(); out.push(await cards(p).count());
  await p.goto(APP + "#/studio?tag=a%26b+%3Cb%3E"); await counts(p, `1 of ${TOTAL}`); out.push(await end(p).innerText());
  return same(out, [TOTAL, ""]);
});
await check("1.17 a slow batch that arrives after a new search is dropped", async () => {
  const p = await open();
  await p.route("**/api/studio?*page=2*", async (r) => { const a = await r.fetch(); await wait(1500); await r.fulfill({ response: a }).catch(() => {}); });
  await toEnd(p); await end(p).filter({ hasText: "Loading more…" }).waitFor(); await field(p).fill("colour namer"); await counts(p, `1 of ${TOTAL}`); await wait(2000);
  return same(await cards(p).count(), 1);
});
await check("S5-R3 the next batch fails: it says so, and Try again loads it", () => noisy(async () => {
  const p = await open(), out = [];
  await p.route("**/api/studio?*page=2*", (r) => r.fulfill({ status: 500, body: "" })); await toEnd(p);
  const alert = p.getByRole("alert").filter({ hasText: "Couldn't load more" }); await alert.waitFor(); out.push(await cards(p).count());
  await wait(500); await p.unroute("**/api/studio?*page=2*"); await alert.getByRole("button", { name: "Try again" }).click(); await cards(p).nth(23).waitFor(); out.push(await alert.count());
  return same(out, [12, 0]);
}));
await check("1.18 Back from a prompt: the same cards and the same place, also after a reload there; another way in starts afresh; an old place is not used", async () => {
  const p = await open(), out = [];
  await toEnd(p); await cards(p).nth(23).waitFor(); await toEnd(p); await cards(p).nth(35).waitFor(); await wait(300);
  const n = await cards(p).count(), link = cards(p).nth(30).locator("[data-name]"); await link.scrollIntoViewIfNeeded(); const top = await scrolled(p);
  const away = async () => { await link.click(); await opening(p); };
  const same_ = async () => { await cards(p).nth(n - 1).waitFor(); await p.waitForFunction((t) => Math.abs(document.querySelector("main").scrollTop - t) < 40, top); return true; };
  await away(); await p.goBack(); out.push(await same_());
  await away(); await p.reload(); await opening(p); await p.goBack(); out.push(await same_());
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.evaluate(() => { location.hash = "#/studio"; }); await cards(p).first().waitFor(); await wait(300); out.push(await scrolled(p), await cards(p).count() < n);
  await cards(p).nth(2).locator("[data-name]").click(); await opening(p);
  await p.evaluate(() => { const k = "flowlystack-studio-restore", v = JSON.parse(sessionStorage.getItem(k)); sessionStorage.setItem(k, JSON.stringify({ ...v, batches: 3, at: Date.now() - 31 * 60 * 1000 })); });
  await p.goBack(); await cards(p).first().waitFor(); await wait(400); out.push(await cards(p).count());
  return same(out, [true, true, 0, true, 12]);
});

// ---- the list view
await check("1.19 1.20 a row says what the server says; 30 on a page and the pager; the star is a button", async () => {
  const p = await open("", {}, "list"), out = [], m = card(p, "<b>Bold</b> is only text");
  out.push(await cards(p).count(), await m.locator("[data-slot=badge]").allInnerTexts(), (await m.locator(".num").innerText()).endsWith("2 variables · Claude"), await card(p, "A prompt with a purpose").locator("[data-preview]").innerText());
  await p.getByRole("navigation", { name: "Pagination" }).getByRole("button", { name: "Next page" }).click(); await until(p, "#/studio?page=2"); await p.waitForFunction(() => document.querySelectorAll("[aria-label='Studio prompts'] > ul > li").length === 10);
  await p.goto(APP + "#/studio?page=99"); await until(p, "#/studio?page=2");
  const first = cards(p).first(), title = await first.locator("[data-name]").innerText(); await first.getByRole("button", { name: "Star this prompt" }).click(); await first.getByRole("button", { name: "Remove the star" }).waitFor(); await wait(300);
  out.push((await get(p, "studio?starred=true")).items.map((o) => o.title).includes(title)); await first.getByRole("button", { name: "Remove the star" }).click(); await first.getByRole("button", { name: "Star this prompt" }).waitFor();
  return same(out, [30, ["Final", "a&b <b>", "writing", "code", "extra", "more"], true, "Saves time on a weekly job.", true]);
});

// ---- quick add
await check("1.21 quick add: no text is refused; Save and ⌘↵; the first line is the title; it comes first; a failed save keeps the text", () => noisy(async () => {
  const p = await open(), out = [], status = () => quick(p).getByRole("status").innerText();
  await saveQuick(p).click(); out.push(await status());
  await words(p).fill("A quick line about lilies\n\nAnd more."); await words(p).press("Meta+Enter"); await says(p, "Prompt created."); await counts(p, `${TOTAL + 1} of ${TOTAL + 1}`);
  out.push(await status(), (await names(p))[0], await words(p).inputValue());
  await p.route("**/api/studio", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500, json: { detail: "disk full" } }) : r.continue()));
  await words(p).fill("Kept words"); await saveQuick(p).click(); await quick(p).getByText("Could not save: disk full").waitFor(); out.push(await words(p).inputValue()); await p.unroute("**/api/studio");
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await p.evaluate(() => { location.hash = "#/studio"; }); await words(p).waitFor(); out.push(await words(p).inputValue()); await words(p).fill("");
  const newest = (await get(p, "studio?page_size=1")).items[0].id; await send(p, "DELETE", "studio/" + newest);
  return same(out, ["Write some text first.", "Prompt created. It is at the top of the list.", "A quick line about lilies", "", "Kept words", "Kept words"]);
}));
await check("1.22 pictures: by their first bytes, 5 MB, ten; named with × until Save; not saved without text; added with thumbnails", async () => {
  const p = await open(), out = [];
  await choose(p, [file("words.png", Buffer.from("not a picture"))]); await says(p, "Not added: words.png: only PNG, JPG and WebP pictures are accepted.");
  await choose(p, [file("big.png", Buffer.concat([png(), Buffer.alloc(5 * 1024 * 1024)]))]); await says(p, "Not added: big.png: it is larger than 5 MB.");
  await choose(p, [{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") }]); await says(p, "Those files are not pictures (PNG, JPG or WebP).");
  await choose(p, Array.from({ length: 11 }, (_, i) => file(`p${i}.png`, png(COLOURS[i % 6])))); await says(p, "A prompt can have at most 10 pictures."); out.push(await waiting(p).count());
  for (let i = 9; i >= 2; i--) await quick(p).getByRole("button", { name: `Remove p${i}.png` }).click();
  await saveQuick(p).click(); await quick(p).getByText("A prompt always has text: write it first, and the pictures will be added to it.").waitFor(); out.push(await waiting(p).count());
  await words(p).fill("Two new pictures"); await saveQuick(p).click(); await quick(p).getByText("Prompt created. It is at the top of the list. 2 pictures added.").waitFor(); await card(p, "Two new pictures").locator("img").first().waitFor();
  const o = (await get(p, "studio?page_size=1")).items[0], thumb = await p.context().request.get(`${API}studio/${o.id}/images/${o.images[0]}/thumb`);
  out.push(o.images.length, thumb.headers()["content-type"], await waiting(p).count()); await send(p, "DELETE", "studio/" + o.id);
  return same(out, [10, 2, 2, "image/webp", 0]);
});
await check("1.22 drop and paste add pictures; pasted text is left alone, and nothing while a question is open", async () => {
  const p = await open(), out = [];
  const give = (type) => p.evaluate(([type, bytes]) => {
    const d = new DataTransfer();
    if (type === "text") d.setData("text/plain", "words"); else d.items.add(new File([new Uint8Array(bytes)], type + ".png", { type: "image/png" }));
    const target = document.querySelector("[aria-label='Quick add']");
    if (type === "drop") { target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: d })); target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: d })); return true; }
    const e = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: d }); document.body.dispatchEvent(e); return e.defaultPrevented;
  }, [type, [...png()]]);
  await give("drop"); await waiting(p).nth(0).waitFor(); out.push(await give("paste")); await waiting(p).nth(1).waitFor(); out.push(await give("text"));
  await bin(cards(p).first()).click(); await dialog(p).waitFor(); out.push(await give("late")); await p.keyboard.press("Escape"); await dialog(p).waitFor({ state: "hidden" }); out.push(await waiting(p).count());
  for (const name of ["drop", "paste"]) await quick(p).getByRole("button", { name: `Remove ${name}.png` }).click();
  return same(out, [true, false, false, 2]);
});

// ---- new, Trash, keys
await check("1.23 New prompt and ⌘⌥N go to #/studio/new; so does ⌘K New prompt", async () => {
  const p = await open(), out = [];
  await p.getByRole("button", { name: /^New prompt/ }).or(p.getByRole("link", { name: /^New prompt/ })).first().click(); await opening(p); out.push(hash(p));
  await p.goBack(); await cards(p).first().waitFor(); await p.keyboard.press("Meta+Alt+n"); await until(p, "#/studio/new"); out.push(true);
  await p.goBack(); await cards(p).first().waitFor(); await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("new prompt"); await p.keyboard.press("Enter"); await until(p, "#/studio/new");
  return same(out, ["#/studio/new", true]);
});
await check("1.24 Move to Trash asks; Cancel keeps; Undo brings it back; the Trash count follows; a failed Undo says where it is", () => noisy(async () => {
  const p = await open(), out = [], total = (await get(p, "studio")).total, badge = () => p.locator("[data-count]"), name = (await names(p))[0], had = await badge().count() ? +(await badge().innerText()) : 0;
  await bin(cards(p).first()).click(); await dialog(p).waitFor(); out.push(await dialog(p).locator("p").innerText()); await p.keyboard.press("Escape"); await dialog(p).waitFor({ state: "hidden" }); await counts(p, `${total} of ${total}`);
  await trash(p, cards(p).first()); await counts(p, `${total - 1} of ${total - 1}`); await badge().filter({ hasText: String(had + 1) }).waitFor(); out.push(await says(p, "Moved to trash."), (await names(p))[0] !== name, await active(p) !== "nothing");
  await toast(p).getByRole("button", { name: "Undo" }).click(); await counts(p, `${total} of ${total}`); out.push((await names(p))[0] === name);
  await trash(p, cards(p).first()); await p.route("**/restore", (r) => r.fulfill({ status: 500, body: "" })); await toast(p).getByRole("button", { name: "Undo" }).click(); out.push(await says(p, "Could not undo. Restore it from Trash."));
  return same(out, ["Move this prompt to the trash? You can restore it from Trash.", "success", true, true, true, "error"]);
}));
await check("S5-R2 a failed Move to Trash says so and the card stays", () => noisy(async () => {
  const p = await open(), name = (await names(p))[0];
  await p.route("**/api/studio/ps-*", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "" }) : r.continue()));
  await trash(p, cards(p).first());
  return same([await says(p, "Couldn't move to Trash"), (await names(p))[0] === name], ["error", true]);
}));
await check("1.25 the arrows move through the cards in four directions, also from the search field; more cards keep the mark; Enter opens; Esc clears", async () => {
  const p = await open(), out = [], n = await names(p), key = async (k) => { await p.keyboard.press(k); await wait(80); const l = await lit(p); out.push(l.length ? n.indexOf(l[0]) : -1); };
  await key("ArrowUp"); await key("ArrowRight"); await key("ArrowRight"); await key("ArrowDown"); await key("ArrowLeft"); await key("ArrowUp"); await key("ArrowUp"); await key("Escape");
  await field(p).focus(); await key("ArrowDown"); await key("ArrowRight"); await key("ArrowDown"); await key("Escape");
  await field(p).focus(); for (let i = 0; i < 4; i++) { await p.keyboard.press("ArrowDown"); await wait(80); }   // the last row of the first 12: 12 more are asked for
  await cards(p).nth(12).waitFor(); await wait(200); out.push(n.indexOf((await lit(p))[0]));
  await p.keyboard.press("Enter"); await opening(p); out.push(hash(p).startsWith("#/studio/ps-"));
  return same(out, [-1, 0, 1, 4, 3, 0, -1, -1, 0, 0, 3, -1, 9, true]);
});
await check("1.25 rows: ↑ ↓ and Enter; a question keeps its own keys", async () => {
  const p = await open("", {}, "list"), out = [], n = await names(p);
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await wait(80); out.push(n.indexOf((await lit(p))[0])); await p.keyboard.press("ArrowRight"); await wait(80); out.push(n.indexOf((await lit(p))[0]));
  await bin(cards(p).first()).click(); await dialog(p).waitFor(); await p.keyboard.press("ArrowDown"); await wait(80); out.push(n.indexOf((await lit(p))[0])); await p.keyboard.press("Escape");
  return same(out, [1, 1, 1]);
});
await check("1.26 the Search key, the Tags key, ⌘K Tags and Find a Studio prompt, from here and from another page", async () => {
  const p = await open(), out = [], panel = p.locator("[data-slot=popover-popup]"), k = async (words) => { await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill(words); };
  await p.keyboard.press("Meta+Shift+s"); out.push(await active(p));
  await p.keyboard.press("Meta+Alt+t"); await panel.waitFor(); await p.keyboard.press("Meta+Alt+t"); await panel.waitFor({ state: "hidden" }); out.push(true);
  await p.goto(APP + "#/prompts"); await p.getByRole("heading", { level: 1, name: "Prompt Library" }).waitFor(); await k("tags studio"); await p.keyboard.press("Enter"); await panel.waitFor(); out.push(hash(p), await p.locator("[data-tags-menu=studio]").getAttribute("data-popup-open")); await p.keyboard.press("Escape"); await panel.waitFor({ state: "hidden" });
  await p.goto(APP + "#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await k("find a studio"); await p.keyboard.press("Enter"); await p.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Search Studio prompts"); out.push(hash(p));
  return same(out, ["Search Studio prompts", true, "#/studio", "", "#/studio"]);
});
await check("1.27 nothing written yet: the words", async () => {
  const p = await signedIn("", {}, APP);
  await p.route("**/api/studio?*", (r) => r.fulfill({ json: { total: 0, matched: 0, page: 1, pages: 1, statuses: [], tags: [], items: [] } }));
  await p.evaluate(() => { location.hash = "#/studio"; });
  await p.getByText("No Studio prompts yet. Press New prompt to write your first one.").waitFor();
});
await check("1.28 the open list does not load again by itself", async () => {
  const p = await open(), before = (await get(p, "studio")).total;
  await send(p, "POST", "studio", { text: "Added by someone else" }); await wait(7000);
  const out = [await filters(p).getByRole("status").innerText()];
  await send(p, "DELETE", "studio/" + (await get(p, "studio?page_size=1")).items[0].id);
  return same(out, [`${before} of ${before}`]);
});
await check("S5-R1 the list can't be loaded: it says so, with Try again", () => noisy(async () => {
  const p = await signedIn("", {}, APP), out = [];
  await p.route("**/api/studio?*", (r) => r.fulfill({ status: 500, body: "" })); await p.evaluate(() => { location.hash = "#/studio"; });
  const alert = p.getByRole("alert").filter({ hasText: "The prompts could not be loaded." }); await alert.waitFor();
  await alert.getByRole("button", { name: "Try again" }).click(); await wait(400); out.push(await alert.count()); await p.unroute("**/api/studio?*"); await alert.getByRole("button", { name: "Try again" }).click(); await cards(p).first().waitFor();
  return same(out, [1]);
}));

// ---- the look
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: columns, 16:9 covers, sizes, nothing under 12px, no sideways scroll`, async () => {
  const p = await open("", { viewport: { width, height }, colorScheme }), out = [];
  const read = () => p.evaluate(() => { const main = document.querySelector("main"), items = [...main.querySelectorAll("[aria-label='Studio prompts'] > ul > li")];
    const small = [...main.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    const covers = items.map((li) => li.querySelector(".aspect-video")?.getBoundingClientRect()).filter(Boolean);
    return { columns: new Set(items.map((li) => Math.round(li.getBoundingClientRect().left))).size, narrowest: Math.min(...items.map((li) => li.getBoundingClientRect().width)), shape: covers.every((r) => Math.abs(r.width / r.height - 16 / 9) < 0.05), small, fits: main.scrollWidth <= main.clientWidth }; });
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/studio-${width}-${colorScheme}-cards.png` });
  const c = await read(); out.push(c.columns, c.narrowest >= Math.min(270, width - 100), c.shape, c.small, c.fits);
  await view(p, "List").click(); await cards(p).nth(29).waitFor();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/studio-${width}-${colorScheme}-list.png` });
  const r = await read(); out.push(r.small, r.fits, await cards(p).first().evaluate((e) => e.getBoundingClientRect().height >= 68));
  return same(out, [width === 1600 ? 3 : width === 1180 ? 3 : 1, true, true, 0, true, 0, true, true]);
});
await check("touch: the star, the trash button and Copy answer to 44px", async () => {
  const p = await open("", { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } });
  const size = (l) => l.evaluate((e) => { const s = getComputedStyle(e, "::after"); return parseFloat(s.width) >= 44 && parseFloat(s.height) >= 44; });
  const one = cards(p).first();
  return same([await size(one.getByRole("button", { name: /star/i })), await size(bin(one)), await size(one.getByRole("button", { name: "Copy" }))], [true, true, true]);
});
