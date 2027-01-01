// Notes & pictures of a Studio prompt. The numbers are the lines of the agreed list for stage 5 (S5-R5 to R7: its repairs). It has its own
// throwaway server (8397, the app on 5197), because it writes pictures. Real build. Each check makes its prompt. Fetch preview never
// reaches the server: its answer is faked here (the server side has scripts/check_linkpreview.py).
import { crc32, deflateSync } from "node:zlib";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8397);
await serveApp(8397, 5197, false);
const APP = "http://127.0.0.1:5197/", API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const saved = (p) => get(p, "studio/" + p.id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
/** A PNG of one colour, 640 x 360. */
function png(colour = [47, 102, 144]) {
  const head = Buffer.alloc(13); head.writeUInt32BE(640); head.writeUInt32BE(360, 4); head.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.concat([Buffer.from([0]), Buffer.from(Array(640).fill(colour).flat())]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(Array(360).fill(line)))), chunk("IEND", Buffer.alloc(0))]);
}
const COLOURS = [[196, 160, 112], [160, 196, 112], [112, 196, 144], [112, 176, 200], [128, 112, 200], [200, 112, 190]];
const file = (name, buffer = png()) => ({ name, mimeType: "image/png", buffer });

const main = (p) => p.locator("main"), text = (p) => p.locator('textarea[aria-label="Prompt text"]'), title = (p) => p.getByRole("textbox", { name: "Title" });
const button = (p, name) => main(p).getByRole("button", { name, exact: true }), opener = (p) => main(p).getByRole("button", { name: /^Notes & pictures/ });
const box = (p) => p.getByRole("dialog", { name: "Notes & pictures" }), note = (p) => box(p).getByRole("textbox", { name: "Note" });
const url = (p) => box(p).getByRole("textbox", { name: "Link", exact: true }), linkTitle = (p) => box(p).getByRole("textbox", { name: "Link title" });
const thumbs = (p) => box(p).getByRole("button", { name: /^Open picture/ }), count = (p) => box(p).getByText(/^Pictures · /).innerText();
const large = (p) => p.getByRole("dialog", { name: /^Picture \d/ }), question = (p) => p.getByRole("alertdialog");
const inBox = (p, name) => box(p).getByRole("button", { name, exact: true }), inLarge = (p, name) => large(p).getByRole("button", { name, exact: true });
const gone = (l) => l.waitFor({ state: "hidden" });
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const message = (p) => box(p).locator("[data-link-message]");
const shows = (p, n) => p.waitForFunction((n) => document.querySelectorAll("[data-strip] > button").length === n, n);
const writes = (p) => { const seen = []; p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/studio")) seen.push(r.method()); }); return seen; };
const choose = async (p, files) => { const [chooser] = await Promise.all([p.waitForEvent("filechooser"), inBox(p, "Add pictures…").click()]); await chooser.setFiles(files); };

const WORDS = "Name the colours of {{subject}}.";
/** Makes a prompt with that many pictures, changes it as asked, and opens it. `dialog`: with Notes & pictures open. */
async function open({ pictures = 0, change, options, dialog = true } = {}) {
  const p = await signedIn("#/dashboard", options, APP);
  p.id = (await send(p, "POST", "studio", { title: "Pond colour namer", text: WORDS, tags: ["writing"] })).id;
  for (let i = 0; i < pictures; i++) await p.context().request.post(`${API}studio/${p.id}/images?name=p${i}.png`, { data: png(COLOURS[i % 6]), headers: { "Content-Type": "image/png", ...ORIGIN } });
  if (change) await send(p, "PATCH", "studio/" + p.id, change);
  await p.evaluate((id) => { location.hash = "#/studio/" + id; }, p.id);
  await text(p).waitFor();
  if (dialog) { await opener(p).click(); await box(p).waitFor(); }
  return p;
}
/** A drop or a paste of one file, or of words, on an element. */
const give = (target, event, type, bytes = [...png()]) => target.evaluate((el, [event, type, bytes]) => {
  const d = new DataTransfer();
  if (type === "text") d.setData("text/plain", "words"); else d.items.add(new File([new Uint8Array(bytes)], type + ".png", { type: "image/png" }));
  const e = event === "paste" ? new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }) : new DragEvent(event, { dataTransfer: d, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e.defaultPrevented;
}, [event, type, bytes]);

await check("3.1 the button: beside Properties, the count, the dot for a note, ⌘⇧E from the text; only while editing", async () => {
  const p = await open({ dialog: false }), out = [await opener(p).innerText().then((t) => !t.includes("(")), await opener(p).locator("[data-dot]").count()];
  await text(p).click(); await p.keyboard.press("Meta+Shift+E"); await box(p).waitFor(); out.push(await note(p).evaluate((e) => e === document.activeElement));
  await note(p).fill("Worked."); await choose(p, [file("a.png")]); await shows(p, 1); await inBox(p, "Save").click(); await gone(box(p));
  await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Prompt text");
  out.push(await opener(p).innerText().then((t) => t.startsWith("Notes & pictures (1)")), await opener(p).locator("[data-dot]").count());
  await send(p, "PUT", `studio/${p.id}/text`, { text: "second words", message: "Second" }); await p.reload(); await text(p).waitFor();
  await main(p).locator("[data-versions]").click(); const revs = (await saved(p)).revisions;
  await p.getByRole("dialog", { name: "Versions" }).locator(`[data-version="${revs[1].hash}"] button`).first().click(); await main(p).locator("[data-old]").waitFor();
  out.push(await opener(p).count()); await p.keyboard.press("Meta+Shift+E"); await wait(300); out.push(await box(p).count());
  return same(out, [true, 0, true, true, 1, 0, 0]);
});
await check("3.2 the words of the dialog", async () => {
  const p = await open(); await wait(400); const out = [await note(p).getAttribute("placeholder"), await note(p).getAttribute("maxlength"), await count(p), await box(p).getByText("No pictures yet. You can also drop or paste them here.").count(),
    await url(p).getAttribute("placeholder"), await linkTitle(p).getAttribute("placeholder"), await box(p).getByText("Pictures are kept as soon as you add them. Save keeps the note and the link.").count(), await box(p).evaluate((e) => Math.round(e.getBoundingClientRect().width))];
  return same(out, ["Your own remark: what worked, what to change next time", "20000", "Pictures · 0 of 10", 1, "https://… a page this prompt came from or relates to", "Link title (optional)", 1, 720]);
});
await check("3.3 Add pictures: by their first bytes, 5 MB, ten; each refusal says why; kept at once with a small copy", async () => {
  const p = await open(), out = [];
  await choose(p, [file("words.png", Buffer.from("not a picture"))]); await toast(p, "Not added: words.png: only PNG, JPG and WebP pictures are accepted.");
  await choose(p, [file("big.png", Buffer.concat([png(), Buffer.alloc(5 * 1024 * 1024)]))]); await toast(p, "Not added: big.png: it is larger than 5 MB.");
  await choose(p, [{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") }]); await toast(p, "Those files are not pictures (PNG, JPG or WebP).");
  await choose(p, Array.from({ length: 11 }, (_, i) => file(`p${i}.png`, png(COLOURS[i % 6])))); await toast(p, "Not added: a prompt can have at most 10 pictures."); await shows(p, 10);
  const d = await saved(p), small = await p.context().request.get(`${API}studio/${p.id}/images/${d.meta.images[0].id}/thumb`);
  out.push(await count(p), await inBox(p, "Add pictures…").isDisabled(), d.meta.images.length, small.headers()["content-type"] !== "image/png");
  await inBox(p, "Cancel").click(); await gone(box(p)); out.push((await saved(p)).meta.images.length);
  return same(out, ["Pictures · 10 of 10", true, 10, true, 10]);
});
await check("3.4 one row: Cover on the cover, six in view, ‹ › past six", async () => {
  const two = await open({ pictures: 2 }), out = [await thumbs(two).count(), await box(two).locator("[data-cover]").count(), await inBox(two, "Later pictures").count()];
  const p = await open({ pictures: 8 }), strip = box(p).locator("[data-strip]"), at = () => strip.evaluate((e) => Math.round(e.scrollLeft));
  const inView = () => strip.evaluate((e) => { const r = e.getBoundingClientRect(); return [...e.children].filter((c) => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }).length; });
  out.push(await inView(), await inBox(p, "Earlier pictures").isDisabled(), await inBox(p, "Later pictures").isDisabled());
  await inBox(p, "Later pictures").click(); await inBox(p, "Later pictures").click(); await wait(800); out.push(await inBox(p, "Later pictures").isDisabled(), await inBox(p, "Earlier pictures").isDisabled(), await inView(), await at() > 0);
  return same(out, [2, 1, 0, 6, true, false, true, false, 6, true]);
});
await check("3.4 400 wide: the thumbnails keep a usable size and the row scrolls", async () => {
  const p = await open({ pictures: 8, options: { viewport: { width: 400, height: 850 } } });
  return same(await box(p).locator("[data-strip]").evaluate((e) => [e.firstElementChild.offsetWidth >= 80, e.scrollWidth > e.clientWidth, document.documentElement.scrollWidth <= 400]), [true, true, true]);
});
await check("3.5 large: the title, Previous, Next and ← → go round, Make cover, Close and Esc leave the dialog", async () => {
  const p = await open({ pictures: 3 }), out = [], name = () => large(p).getByRole("heading").innerText();
  await thumbs(p).nth(1).click(); await large(p).waitFor(); out.push(await name());
  await inLarge(p, "Next").click(); out.push(await name()); await p.keyboard.press("ArrowRight"); out.push(await name()); await p.keyboard.press("ArrowLeft"); await inLarge(p, "Previous").click(); out.push(await name());
  await p.keyboard.press("Meta+Enter"); await wait(200); out.push(await large(p).count());
  await inLarge(p, "Make cover").click(); await toast(p, "Cover changed."); out.push(await name(), await inLarge(p, "Make cover").isDisabled(), (await saved(p)).meta.cover !== "");
  await inLarge(p, "Close").click(); await gone(large(p)); out.push(await box(p).locator("button:has([data-cover])").getAttribute("title"));
  await thumbs(p).first().click(); await large(p).waitFor(); await p.keyboard.press("Escape"); await gone(large(p)); out.push(await box(p).count());
  return same(out, ["Picture 2 of 3 · p1.png", "Picture 3 of 3 · p2.png", "Picture 1 of 3 · cover · p0.png", "Picture 2 of 3 · p1.png", 1, "Picture 2 of 3 · cover · p1.png", true, true, "p1.png", 1]);
});
await check("3.6 Delete asks: Cancel keeps it; Delete takes it away; after the last one the large view closes", async () => {
  const p = await open({ pictures: 2 }), out = [];
  await thumbs(p).first().click(); await inLarge(p, "Delete").click(); await question(p).waitFor(); out.push(await question(p).getByText("Delete this picture from the prompt? This cannot be undone.").count());
  await question(p).getByRole("button", { name: "Cancel" }).click(); await gone(question(p)); out.push((await saved(p)).meta.images.length);
  await inLarge(p, "Delete").click(); await question(p).getByRole("button", { name: "Delete", exact: true }).click(); await gone(question(p)); await shows(p, 1); out.push(await large(p).getByRole("heading").innerText());
  await inLarge(p, "Delete").click(); await question(p).getByRole("button", { name: "Delete", exact: true }).click(); await gone(large(p)); out.push(await count(p), await box(p).count(), (await saved(p)).meta.images.length);
  return same(out, [1, 2, "Picture 1 of 1 · cover · p1.png", "Pictures · 0 of 10", 1, 0]);
});
await check("S5-R5 a failed Make cover or Delete says so, and the picture stays", () => noisy(async () => {
  const p = await open({ pictures: 2 }), out = [];
  await p.route("**/api/studio/ps-**", (r) => (["PATCH", "DELETE"].includes(r.request().method()) ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await thumbs(p).nth(1).click(); await inLarge(p, "Make cover").click(); await toast(p, "Could not change the cover."); out.push(await large(p).count());
  await inLarge(p, "Delete").click(); await question(p).getByRole("button", { name: "Delete", exact: true }).click(); await toast(p, "Could not delete this picture."); await gone(question(p));
  out.push(await large(p).count(), (await saved(p)).meta.images.length);
  return same(out, [1, 1, 2]);
}));
await check("3.7 the link: a wrong address says how to start it and is not saved; Open in a new tab without a referrer", async () => {
  const p = await open(), out = [], seen = writes(p);
  await url(p).fill("example.com/pond"); out.push(await message(p).innerText(), await box(p).getByRole("link", { name: "Open ↗" }).count());
  await inBox(p, "Save").click(); out.push(await box(p).getByRole("alert").innerText(), seen.length);
  await url(p).fill("https://example.com/pond"); const a = box(p).getByRole("link", { name: "Open ↗" });
  out.push(await message(p).innerText(), await a.getAttribute("href"), await a.getAttribute("target"), await a.getAttribute("rel"));
  await linkTitle(p).fill("  A page   about ponds "); await url(p).press("Enter"); await gone(box(p)); await toast(p, "Saved.");
  out.push((await saved(p)).meta.link, seen);
  return same(out, ["Start the address with http:// or https://", 0, "Start the link with http:// or https://", 0, "", "https://example.com/pond", "_blank", "noopener noreferrer", { url: "https://example.com/pond", title: "A page about ponds" }, ["PATCH"]]);
});
/** Fetch preview switched on for this page, and its answer faked. */
async function faked(p, answer) {
  const asked = [];
  await p.route("**/api/settings", async (r) => { const a = await (await r.fetch()).json(); a.sections.studio.link_previews = true; await r.fulfill({ json: a }); });
  await p.route("**/link/preview", async (r) => { asked.push(r.request().postDataJSON()); await answer(r); });
  return asked;
}
await check("3.8 Fetch preview: hidden when off; only when pressed; fills the title and adds the picture; a failure says so", () => noisy(async () => {
  const p = await open({ dialog: false }), out = [];
  await opener(p).click(); await box(p).waitFor(); await wait(400); out.push(await inBox(p, "Fetch preview").count()); await inBox(p, "Cancel").click(); await gone(box(p));
  let image;
  const asked = await faked(p, async (r) => {
    image = (await json(p.context().request.post(`${API}studio/${p.id}/images?name=example.com&source=preview`, { data: png(), headers: { "Content-Type": "image/png", ...ORIGIN } })));
    await wait(300);
    await r.fulfill({ json: { link: { url: "https://example.com/", title: "Example Domain" }, title_found: true, title_used: true, image, image_note: "" } });
  });
  await opener(p).click(); await inBox(p, "Fetch preview").waitFor(); out.push(await inBox(p, "Fetch preview").isDisabled());
  await url(p).fill("https://www.example.com/"); await wait(300); out.push(asked.length);
  await inBox(p, "Fetch preview").click(); await message(p).getByText("Asking example.com…").waitFor(); await message(p).getByText("Preview fetched: the page title was filled in and 1 picture was added.").waitFor();
  out.push(asked, await url(p).inputValue(), await linkTitle(p).inputValue(), await count(p));
  await thumbs(p).first().click(); out.push(await large(p).getByRole("heading").innerText()); await p.keyboard.press("Escape"); await gone(large(p));
  await p.unroute("**/link/preview"); await p.route("**/link/preview", (r) => r.fulfill({ status: 502, json: { detail: "the page did not answer" } }));
  await inBox(p, "Fetch preview").click(); await message(p).getByText("Could not fetch a preview: the page did not answer. Nothing was changed. You can still keep the link, or add your own picture.").waitFor();
  return same(out, [0, true, 0, [{ url: "https://www.example.com/", title: "" }], "https://example.com/", "Example Domain", "Pictures · 1 of 10", "Picture 1 of 1 · cover · from the link preview"]);
}));
await check("3.8 an answer after the dialog was closed reopens nothing and overwrites nothing", async () => {
  const p = await open({ dialog: false }), out = [];
  let free; const held = new Promise((r) => { free = r; });
  await faked(p, async (r) => { await held; await r.fulfill({ json: { link: { url: "https://example.com/late", title: "Late" }, title_found: true, title_used: true, image: null, image_note: "" } }); });
  await opener(p).click(); await inBox(p, "Fetch preview").waitFor(); await url(p).fill("https://example.com/late"); await inBox(p, "Fetch preview").click(); await inBox(p, "Cancel").click(); await gone(box(p));
  await opener(p).click(); await box(p).waitFor(); await url(p).fill("https://example.com/typed"); free(); await wait(600);
  out.push(await url(p).inputValue(), await linkTitle(p).inputValue(), await message(p).innerText());
  await inBox(p, "Cancel").click(); await gone(box(p)); await wait(300); out.push(await box(p).count());
  return same(out, ["https://example.com/typed", "", "", 0]);
});
await check("3.9 Save keeps the note and the link only: unsaved text, title, tags and status stay; ⌘↵ from the note", async () => {
  const p = await open({ change: { properties: [{ key: "purpose", value: "Colours." }] }, dialog: false }), out = [], seen = writes(p);
  await title(p).fill("Typed"); await text(p).fill("typed words"); await p.locator("input[data-tags]").fill("typed"); await p.getByRole("group", { name: "Status" }).getByRole("button", { name: "Final" }).click();
  await opener(p).click(); await note(p).fill("Name the season."); await url(p).fill("https://example.com/pond"); await note(p).focus(); await p.keyboard.press("Meta+Enter"); await gone(box(p)); await toast(p, "Saved.");
  const d = await saved(p);
  out.push(d.meta.note, d.meta.link.url, d.title, d.text, d.meta.tags, d.meta.status, seen.slice(), await title(p).inputValue(), await text(p).inputValue(), await p.locator("input[data-tags]").inputValue());
  out.push(await main(p).getByRole("button", { name: /^Properties \(1\)/ }).count());   // the note is a property too, but not counted in Properties
  await opener(p).click(); await note(p).fill(""); await inBox(p, "Save").click(); await gone(box(p)); out.push((await saved(p)).meta.properties);
  return same(out, ["Name the season.", "https://example.com/pond", "Pond colour namer", WORDS, ["writing"], "draft", ["PATCH"], "Typed", "typed words", "typed", 1, [{ key: "purpose", value: "Colours." }]]);
});
await check("3.10 Cancel and Esc drop a typed note and link without asking", async () => {
  const p = await open(), out = [], seen = writes(p);
  for (const leave of [() => inBox(p, "Cancel").click(), () => p.keyboard.press("Escape")]) {
    await note(p).fill("gone"); await url(p).fill("https://example.com/gone"); await leave(); await gone(box(p)); out.push(await question(p).count());
    await opener(p).click(); await box(p).waitFor(); out.push(await note(p).inputValue(), await url(p).inputValue());
  }
  return same([out, seen.length], [[0, "", "", 0, "", ""], 0]);
});
await check("S5-R6 a failed Save keeps the dialog, the reason and what was typed; Save works again", () => noisy(async () => {
  const p = await open(), out = [];
  await p.route("**/api/studio/ps-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "disk full" } }) : r.fallback()));
  await note(p).fill("Kept."); await url(p).fill("https://example.com/kept"); await inBox(p, "Save").click();
  await box(p).getByText("Could not save (disk full). Press Save to try again.").waitFor(); out.push(await note(p).inputValue(), await url(p).inputValue(), (await saved(p)).meta.note);
  await p.unroute("**/api/studio/ps-*"); await inBox(p, "Save").click(); await gone(box(p)); const d = await saved(p); out.push(d.meta.note, d.meta.link.url);
  return same(out, ["Kept.", "https://example.com/kept", "", "Kept.", "https://example.com/kept"]);
}));
await check("S5-R7 3.3 a picture dropped anywhere in the dialog, or pasted, is added; pasted text is left alone; nothing under the large view", async () => {
  const p = await open(), out = [];
  out.push(await give(note(p), "drop", "onnote")); await shows(p, 1);
  out.push(await give(box(p).getByRole("heading"), "drop", "ontitle")); await shows(p, 2);
  out.push(await give(note(p), "paste", "pasted")); await shows(p, 3);
  out.push(await give(note(p), "paste", "text"), await give(note(p), "drop", "text"));
  await thumbs(p).first().click(); await large(p).waitFor(); await give(large(p), "paste", "under"); await give(large(p), "drop", "under"); await wait(500); out.push((await saved(p)).meta.images.map((i) => i.name));
  await p.keyboard.press("Escape"); await gone(large(p)); await give(note(p), "paste", "after"); await shows(p, 4);
  await inBox(p, "Cancel").click(); await gone(box(p)); await give(text(p), "paste", "closed"); await wait(400); out.push((await saved(p)).meta.images.length);
  return same(out, [true, true, true, false, false, ["onnote.png", "ontitle.png", "pasted.png"], 4]);
});
await check("3.11 the export carries the note under the text after ---, not in the header, and no picture or link", async () => {
  const p = await open({ pictures: 1, dialog: false });
  await p.evaluate(() => { window.saved = ""; window.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (b) => { window.saved += b; }, close: async () => {} }) }); });
  await opener(p).click(); await note(p).fill("In the file."); await url(p).fill("https://example.com/not-in-file"); await inBox(p, "Save").click(); await gone(box(p));
  await button(p, "More actions").click(); await p.getByRole("menuitem", { name: "Markdown (.md)" }).click(); await wait(200);
  const out = await p.evaluate(() => window.saved);
  return same([out.includes("\n---\n\nIn the file.\n"), out.includes("note:"), /example\.com|images|p0\.png/.test(out)], [true, false, false]);
});
await check("3.12 ⌘K Notes & pictures opens the dialog on a prompt, also over an older version; elsewhere it opens the list", async () => {
  const p = await open({ dialog: false }), out = [], run = async (words) => { await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill(words); await p.keyboard.press("Enter"); };
  await run("notes pictures"); await box(p).waitFor(); await p.keyboard.press("Escape"); await gone(box(p));
  await send(p, "PUT", `studio/${p.id}/text`, { text: "second words", message: "Second" }); await p.reload(); await text(p).waitFor();
  await main(p).locator("[data-versions]").click(); const revs = (await saved(p)).revisions;
  await p.getByRole("dialog", { name: "Versions" }).locator(`[data-version="${revs[1].hash}"] button`).first().click(); await main(p).locator("[data-old]").waitFor();
  await run("notes pictures"); await box(p).waitFor(); await p.keyboard.press("Escape"); await gone(box(p));
  await run("edit prompt properties"); await p.getByRole("dialog", { name: "Properties" }).waitFor(); await p.keyboard.press("Escape"); await gone(p.getByRole("dialog", { name: "Properties" }));
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await run("notes pictures"); await p.waitForFunction(() => location.hash === "#/studio"); out.push(await box(p).count());
  return same(out, [0]);
});
await check("3.13 the list shows the new cover, the count and the link after Back", async () => {
  const p = await signedIn("#/studio", {}, APP), out = [];
  p.id = (await send(p, "POST", "studio", { title: "Back to the list", text: WORDS })).id;
  await p.reload(); await p.getByRole("link", { name: "Back to the list" }).click(); await text(p).waitFor();
  await opener(p).click(); await choose(p, [file("a.png"), file("b.png", png(COLOURS[1]))]); await shows(p, 2); await url(p).fill("https://example.com/list"); await inBox(p, "Save").click(); await gone(box(p));
  await button(p, "Back").click(); const card = p.locator("li", { hasText: "Back to the list" }); await card.locator("[data-count-pictures]").waitFor();
  out.push(await card.locator("[data-count-pictures]").innerText(), await card.getByRole("link", { name: "example.com ↗" }).count());
  return same(out, ["2", 1]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: the dialog and the large view fit, the buttons on screen, nothing under 12px`, async () => {
  const p = await open({ pictures: 8, change: { properties: [{ key: "note", value: "a line\n".repeat(30) }], link: { url: "https://example.com/", title: "Example" } }, options: { viewport: { width, height }, colorScheme } });
  const fits = (l, names) => l.evaluate((e, names) => { const r = e.getBoundingClientRect(), shown = [...e.querySelectorAll("button")].filter((b) => names.includes(b.textContent.replace(/[⌘↵]/g, "").trim()));
    return [r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, shown.length === names.length && shown.every((b) => { const s = b.getBoundingClientRect(); return s.bottom <= innerHeight && s.right <= innerWidth && s.top >= 0; }),
      [...e.querySelectorAll("*")].filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12).length]; }, names);
  await wait(400);
  const out = [await fits(box(p), ["Cancel", "Save"])];
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notes-${width}-${colorScheme}.png` });
  await thumbs(p).first().click(); await large(p).waitFor(); await large(p).locator("img").evaluate((i) => i.decode()); await wait(400);
  out.push(await fits(large(p), ["Previous", "Next", "Make cover", "Delete", "Close"]));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/large-${width}-${colorScheme}.png` });
  return same(out, [[true, true, 0], [true, true, 0]]);
});
await check("3.2 3.5 3.9 touch: the button, a picture, Close and Save answer to a tap", async () => {
  const p = await open({ pictures: 2, dialog: false, options: { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } } });
  await opener(p).tap(); await thumbs(p).nth(1).tap(); await inLarge(p, "Make cover").tap(); await toast(p, "Cover changed."); await inLarge(p, "Close").tap(); await gone(large(p));
  await note(p).fill("tapped"); await inBox(p, "Save").tap(); await gone(box(p));
  return same((await saved(p)).meta.note, "tapped");
});
