// The Lattice, stage 8 step 5b: kinds, colours, the picker and the local model (lines 5.14 to 5.22 of react-stage8-checklist.md, section C5b; L8-R22 to R28 are its repairs).
// Loaded by lattice.mjs after the entities (they have added the entity layer to the server), never run by itself. What the pages must show is counted HERE from the server's own answers
// (`kgraph/kinds`, `kgraph/colours`, `kgraph`, `kgraph/entities`, `kgraph/extract`). Kinds and colours are written to the real throwaway server and put back after each check; a kind that was added and
// deleted stays in the Deleted list (a delete is soft), so the LAST check presses Reset to defaults and takes them all away. The local model: faked answers (route()) for every sentence and state of the
// dialog and the run, plus one real end-to-end run on scripts/fake_openai.py (extract, extract-bad, extract-junk, extract-slow, Stop), started here and added as a connection.
import { spawn } from "node:child_process";
import { check, noisy } from "./setup.mjs";
import { darkFrom } from "../src/pages/lattice/colour-maths.ts";
import { PAIRS, EDITABLE } from "../src/pages/lattice/colours.ts";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const C = "[data-lattice-controls]", P = "[data-lattice-panel]", TOAST = "[data-slot=toast-popup]", KD = "[data-kinds-dialog]", CD = "[data-colours-dialog]";
const KEY = process.platform === "darwin" ? "Meta+Shift+S" : "Control+Shift+S";
const MAGENTA = "#ff00ff", CYAN = "#00ffff";
const rgb = (h) => h.replace("#", "").match(/../g).map((x) => parseInt(x, 16));
/** Each check collects (got, want, label) and says which ones differ: easier to read than two long arrays. */
const tally = () => { const bad = []; const t = (got, want, label) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ label, got, want }); }; t.done = () => (bad.length ? { bad } : true); return t; };

export async function coloursChecks({ APP, server, open, ready, real, text, G, view, screen }) {
  const API = APP + "api/", ORIGIN = { Origin: APP.slice(0, -1) };
  const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
  const get = (p, path) => json(p.context().request.get(API + path));
  const send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
  const page = async (options = {}, scheme, hash = "#/lattice") => { const p = await open(hash, options); if (scheme) await p.emulateMedia({ colorScheme: scheme }); await ready(p); await p.locator(C).waitFor(); await p.locator("[data-entities]").waitFor(); return p; };
  const layer = (p) => get(p, "kgraph/entities");
  const toastText = (p) => p.locator(TOAST).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const dlg = (p, s) => p.locator(s);
  const chip = (p, root, name) => p.locator(root).getByRole("button", { name, exact: true });
  const asKinds = async (p) => (await get(p, "kgraph/kinds"));
  const kind = (K, label) => K.kinds.find((k) => k.label === label && !k.deleted);
  const hexOf = (p) => p.locator("[data-picker-hex]").inputValue();
  /** Opens the dialog of one of the two buttons by the mouse. */
  const openDialog = async (p, which) => { await p.locator(`[data-edit=${which}]`).click(); await p.locator(which === "kinds" ? KD : CD).waitFor(); await wait(300); return p; };
  /** The pixel of a drawn node (the canvas has no DOM). `dy`: below the centre, to stay off a triangle's apex. */
  const pixel = async (p, id, dy = 0) => { const at = await screen(p, id); return p.evaluate(({ at, dy }) => { const c = document.querySelector("canvas"), r = c.getBoundingClientRect(), d = devicePixelRatio, one = document.createElement("canvas"); one.width = one.height = 1;
    const x = one.getContext("2d", { willReadFrequently: true }); x.drawImage(c, Math.round((at.x - r.x) * d), Math.round((at.y - r.y + dy) * d), 1, 1, 0, 0, 1, 1); const v = x.getImageData(0, 0, 1, 1).data; return [v[0], v[1], v[2]]; }, { at, dy }); };
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 4);
  const fill = (p, sel) => p.locator(sel).first().evaluate((e) => { const s = e.querySelector("polygon,circle,rect,path") || e; return getComputedStyle(s).fill; });
  const cssRgb = (h) => `rgb(${rgb(h).join(", ")})`;
  const kindsStart = await (async () => { const p = await open("#/lattice"); const k = await get(p, "kgraph/kinds"); await p.context().close(); return k; })();

  // ---------------------------------------------------------------- 5.14 Edit kinds
  await check("5.14 the kinds dialog: the title, 'N of 30 kinds', a row for every active kind (names and hints as the server has them), a lock for Other and a delete button for the rest, the Deleted list with its sentence, Reset to defaults", async () => {
    const p = await page(), K = await asKinds(p), act = K.kinds.filter((k) => !k.deleted), gone = K.kinds.filter((k) => k.deleted), t = tally();
    await openDialog(p, "kinds");
    t(await text(p, `${KD} [data-slot=dialog-title]`), "Entity kinds", "title");
    t((await text(p, `${KD} [data-slot=dialog-description]`)).endsWith(`${act.length} of ${K.limits.total} kinds.`), true, "count sentence");
    t(await p.locator(`${KD} [data-kind-row] [data-field=label]`).evaluateAll((l) => l.map((x) => x.value)), act.map((k) => k.label), "names");
    t(await p.locator(`${KD} [data-kind-row] [data-field=hint]`).evaluateAll((l) => l.map((x) => x.value)), act.map((k) => k.hint), "hints");
    t(await p.locator(`${KD} [data-del]`).count(), act.length - 1, "delete buttons");
    t(await p.locator(`${KD} [role=img][aria-label^=Kept]`).count(), 1, "lock");
    t(await p.locator(`${KD} [data-kind-row=other] [data-del]`).count(), 0, "Other has no delete");
    t(await p.locator(`${KD} [data-deleted] li`).allInnerTexts().then((l) => l.map((x) => x.trim())), gone.map((k) => k.label), "deleted list");
    t((await text(p, KD)).includes("Entities of a deleted kind show as Other until it is restored. Nothing is lost."), true, "deleted sentence");
    t([await p.locator(`${KD} [data-reset]`).innerText(), await p.locator(`${KD} [data-done]`).innerText()], ["Reset to defaults", "Done"], "buttons");
    return t.done();
  });

  await check("5.14 rename and hint are saved at once (the server has it, the Entity kinds list in the card follows) and Enter saves without closing; an empty name and a name another kind has are toasts and the field goes back to the saved name", () => noisy(async () => {
    const p = await page(), K0 = await asKinds(p), con = kind(K0, "Concept"), t = tally();
    await openDialog(p, "kinds");
    const name = p.locator(`${KD} [data-kind-row=${con.slug}] [data-field=label]`), hint = p.locator(`${KD} [data-kind-row=${con.slug}] [data-field=hint]`);
    await name.fill("Idea"); await name.press("Enter"); await wait(700);
    t(kind(await asKinds(p), "Idea")?.slug, con.slug, "renamed on the server"); t(await p.locator(KD).count(), 1, "dialog still open");
    t(await text(p, `${C} [data-entity-kinds] label:has([data-kind=${con.slug}])`), "Idea 2", "the card follows");
    await hint.fill("an idea in a few words"); await hint.press("Enter"); await wait(600);
    t((await asKinds(p)).kinds.find((k) => k.slug === con.slug).hint, "an idea in a few words", "hint saved");
    await name.fill(""); await name.press("Enter"); await wait(700);
    t([await toastText(p), await name.inputValue()], ["A kind needs a name.", "Idea"], "empty name");
    await name.fill("person"); await name.press("Enter"); await wait(700);
    t([await toastText(p), await name.inputValue()], ['"person" is already used by another kind.', "Idea"], "duplicate name");
    await name.fill(con.label); await name.press("Enter"); await wait(600); await hint.fill(con.hint); await hint.press("Enter"); await wait(600);
    const back = kind(await asKinds(p), "Concept"); t([back?.slug, back?.hint], [con.slug, con.hint], "put back");
    return t.done();
  }));

  await check("5.14 add a kind: its dark colour follows the light one until it is touched, Enter adds it, a delete says 'Restore it from the Deleted list' and has no Undo, Restore brings it back, and 30 kinds disables Add and says so", async () => {
    const p = await page(), t = tally();
    await openDialog(p, "kinds");
    const nl = chip(p, KD, "Light mode colour of the new kind"), nd = chip(p, KD, "Dark mode colour of the new kind");
    const setHex = async (c, hex) => { await c.click(); await p.locator("[data-picker-hex]").fill(hex); await p.locator("[data-picker-hex]").press("Enter"); await p.locator("[data-picker]").waitFor({ state: "hidden" }); };
    await setHex(nl, "#aa3300"); t(await nd.getAttribute("data-value"), darkFrom("#aa3300"), "dark follows light");
    await setHex(nd, "#00aa33"); await setHex(nl, "#112233"); t([await nd.getAttribute("data-value"), await nl.getAttribute("data-value")], ["#00aa33", "#112233"], "a touched dark stays");
    await p.locator("#kind-new-name").fill("Gizmo"); await p.locator("[aria-label='Hint for the new kind']").fill("a small thing");
    await p.locator("#kind-new-name").press("Enter"); await wait(800);
    const g = kind(await asKinds(p), "Gizmo");
    t([g?.light, g?.dark, g?.hint], ["#112233", "#00aa33", "a small thing"], "added with its colours");
    t([await p.locator(`${KD} [data-kind-row=${g.slug}]`).count(), await p.locator("#kind-new-name").inputValue()], [1, ""], "row appears, fields empty");
    await p.locator(`${KD} [data-del=${g.slug}]`).click(); await wait(700);
    t([await toastText(p), await p.locator(`${TOAST} button`).count()], ["Deleted “Gizmo”. Its entities show as Other. Restore it from the Deleted list.", 0], "delete toast has no Undo (L8-R25)");
    t(await p.locator(`${KD} [data-deleted]`).innerText().then((x) => x.includes("Gizmo")), true, "in the Deleted list");
    await p.locator(`${KD} [data-restore=${g.slug}]`).click(); await wait(700);
    t([await p.locator(`${KD} [data-kind-row=${g.slug}]`).count(), !!kind(await asKinds(p), "Gizmo")], [1, true], "restored");
    const have = (await asKinds(p)).kinds.filter((k) => !k.deleted).length, made = [];
    for (let i = have; i < 30; i++) made.push((await send(p, "POST", "kgraph/kinds", { label: "Filler " + i, hint: "", light: "#336699", dark: "#99ccff" })).kind.slug);
    await p.reload(); await ready(p); await p.locator(C).waitFor(); await openDialog(p, "kinds");
    t([await p.locator(`${KD} [data-add]`).isDisabled(), await p.locator("#kind-new-name").isDisabled(), await text(p, `${KD} [data-limit]`), (await text(p, `${KD} [data-slot=dialog-description]`)).endsWith("30 of 30 kinds.")],
      [true, true, "That is the limit of 30 kinds. Delete one to add another.", true], "the limit");
    for (const s of made) await send(p, "DELETE", "kgraph/kinds/" + s);
    await send(p, "DELETE", "kgraph/kinds/" + g.slug);
    return t.done();
  });

  // ---------------------------------------------------------------- 5.15 the picker
  await check("5.15 5.21 the picker: opens at its chip with the square focused; arrow keys move on the square and the bar; the board and the card follow live while nothing is saved; Esc closes only the picker and saves; the focus is back on the chip (L8-R28); no change, no request; Enter in the hex field, a swatch and a click outside save", async () => {
    const p = await page(), K = await asKinds(p), con = kind(K, "Concept"), L = await layer(p), koi = L.entities.find((e) => e.name === "Koi"), t = tally();
    await openDialog(p, "kinds");
    const c = chip(p, KD, "Light mode colour of Concept"), saved = async () => (await asKinds(p)).kinds.find((k) => k.slug === con.slug).light;
    await c.click(); await p.locator("[data-picker]").waitFor(); await wait(200);
    t([await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), await hexOf(p)], ["Saturation and brightness (arrow keys)", con.light.toLowerCase()], "the square has the focus");
    const h0 = await hexOf(p); await p.keyboard.press("ArrowLeft"); const h1 = await hexOf(p); await p.keyboard.press("Shift+ArrowDown"); const h2 = await hexOf(p);
    t([h1 !== h0, h2 !== h1], [true, true], "arrows move on the square");
    await p.keyboard.press("Tab"); t(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Hue (arrow keys)", "Tab goes to the bar");
    const h3 = await hexOf(p); await p.keyboard.press("ArrowRight"); t(await hexOf(p) !== h3, true, "arrow on the bar");
    await p.locator("[data-picker-hex]").fill("#336699"); await wait(300);
    t(await p.locator(`${C} label:has([data-kind=${con.slug}]) svg polygon`).evaluate((e) => getComputedStyle(e).fill), cssRgb("#336699"), "the card follows live");
    t(await saved(), con.light, "not saved while open");
    t(near(await pixel(p, koi.id, 2), rgb("#336699")), true, "the board follows live");
    await p.keyboard.press("Escape"); await wait(700);
    t([await p.locator("[data-picker]").count(), await p.locator(KD).count(), await saved(), await p.evaluate(() => document.activeElement?.getAttribute("aria-label"))], [0, 1, "#336699", "Light mode colour of Concept"], "Esc closes only the picker, saves, focus back on the chip");
    const writes = []; p.on("request", (r) => { if (r.method() === "PATCH") writes.push(r.url()); });
    await c.click(); await p.locator("[data-picker]").waitFor(); await p.keyboard.press("Escape"); await wait(500); t(writes.length, 0, "closed with no change: nothing is asked");
    await c.click(); await p.locator("[data-picker-hex]").fill("#445566"); await p.locator("[data-picker-hex]").press("Enter"); await wait(700);
    t([await p.locator("[data-picker]").count(), await saved(), writes.length], [0, "#445566", 1], "Enter in the hex field saves and closes");
    await c.click(); const sw = await p.locator("[data-swatch]").first().getAttribute("data-swatch"); await p.locator("[data-swatch]").first().click(); await p.locator(`${KD} [data-slot=dialog-title]`).click(); await wait(700);
    t(await saved(), sw.toLowerCase(), "a swatch, then a click outside, saves");
    await send(p, "PATCH", "kgraph/kinds/" + con.slug, { light: con.light });
    return t.done();
  });

  // ---------------------------------------------------------------- 5.16 Edit colours
  await check("5.16 the colours dialog: a row for every item type (its count from the server) and every collection, Default disabled while nothing is changed; the first change to a row stores BOTH modes; a collection follows the Collections type until it has its own colour; Follow type and Default put it back", async () => {
    const p = await page(), s = (await real(p)).snapshot, cols = s.nodes.filter((n) => n.t === "collection"), t = tally();
    await openDialog(p, "colours");
    const WORD = { prompt: "Library prompt", studio: "Studio prompt", document: "Document", collection: "Collection", tag: "Tag", project: "Project", reference: "Reference", linkshell: "Linkshell project" };
    t(await text(p, `${CD} [data-slot=dialog-title]`), "Node colours", "title");
    t([await p.locator(`${CD} [data-colour-row^=type]`).count(), await p.locator(`${CD} [data-colour-row^=collection]`).count()], [8, cols.length], "rows");
    t(await p.locator(`${CD} [data-colour-row^=type]`).evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim().replace(/ Default$/, ""))), EDITABLE.map((k) => `${WORD[k]}s ${s.counts[k] || 0}`), "names and counts");
    t(await p.locator(`${CD} [data-default]:not([disabled])`).count(), 0, "Default is disabled");
    const row = "[data-colour-row='type:prompt']";
    await p.locator(`${CD} ${row} [data-chip=light]`).click(); await p.locator("[data-picker-hex]").fill(MAGENTA); await p.locator("[data-picker-hex]").press("Enter"); await wait(800);
    t([(await get(p, "kgraph/colours")).types.prompt, await p.locator(`${CD} ${row} [data-default]`).isDisabled()], [{ light: MAGENTA, dark: PAIRS.prompt[1].toLowerCase() }, false], "the first change stores both modes");
    const colRow = `[data-colour-row='collection:${cols[0].id}']`;
    t(await p.locator(`${CD} ${colRow} [data-chip=light]`).getAttribute("data-value"), PAIRS.collection[0], "a collection shows the Collections type's colour");
    await p.locator(`${CD} [data-colour-row='type:collection'] [data-chip=light]`).click(); await p.locator("[data-picker-hex]").fill("#123456"); await p.locator("[data-picker-hex]").press("Enter"); await wait(800);
    t([await p.locator(`${CD} ${colRow} [data-chip=light]`).getAttribute("data-value"), Object.keys((await get(p, "kgraph/colours")).collections)], ["#123456", []], "it follows the type, with no colour of its own");
    await p.locator(`${CD} ${colRow} [data-chip=dark]`).click(); await p.locator("[data-picker-hex]").fill("#abcdef"); await p.locator("[data-picker-hex]").press("Enter"); await wait(800);
    t([(await get(p, "kgraph/colours")).collections[cols[0].id], await p.locator(`${CD} ${colRow} [data-default]`).innerText(), await p.locator(`${CD} ${colRow} [data-default]`).isDisabled()], [{ light: "#123456", dark: "#abcdef" }, "Follow type", false], "its own colour stores both modes");
    await p.locator(`${CD} ${colRow} [data-default]`).click(); await wait(700);
    t(Object.keys((await get(p, "kgraph/colours")).collections), [], "Follow type clears it");
    await p.locator(`${CD} ${row} [data-default]`).click(); await wait(700);
    t((await get(p, "kgraph/colours")).types.prompt ?? null, null, "Default clears the type");
    await send(p, "POST", "kgraph/colours/reset");
    return t.done();
  });

  await check("5.16 L8-R22 'Hard to see in light mode / dark mode' is measured against Theme 02's card in both modes; Reset all asks first, Cancel keeps everything, Reset puts every colour back", async () => {
    const p = await page(), t = tally(); await openDialog(p, "colours");
    const row = "[data-colour-row='type:tag']", note = `${CD} ${row} [data-faint]`, setHex = async (mode, hex) => { await p.locator(`${CD} ${row} [data-chip=${mode}]`).click(); await p.locator("[data-picker-hex]").fill(hex); await p.locator("[data-picker-hex]").press("Enter"); await wait(700); };
    await setHex("light", "#f4f4f4"); t(await text(p, note), "Hard to see in light mode", "light colour on a white card");
    await setHex("dark", "#2a2e30"); t(await text(p, note), "Hard to see in light and dark mode", "and a dark one on the dark card");
    await setHex("light", "#007E9C"); t(await text(p, note), "Hard to see in dark mode", "only the dark one");
    await setHex("dark", "#6288D0"); t(await p.locator(note).count(), 0, "no note");
    await p.locator(`${CD} [data-reset]`).click(); const q = p.getByRole("alertdialog"); await q.waitFor();
    t((await q.innerText()).replace(/\s+/g, " "), "Reset all node colours? Every item type and every collection goes back to its built-in colour. Entity kinds are not touched. Cancel Reset", "the question");
    await q.getByRole("button", { name: "Cancel" }).click(); await wait(400); t(Object.keys((await get(p, "kgraph/colours")).types), ["tag"], "Cancel keeps it");
    await p.locator(`${CD} [data-reset]`).click(); await p.getByRole("alertdialog").getByRole("button", { name: "Reset", exact: true }).click(); await wait(800);
    t([await get(p, "kgraph/colours"), await p.locator(`${CD} [data-default]:not([disabled])`).count()], [{ types: {}, collections: {} }, 0], "Reset");
    return t.done();
  });

  // ---------------------------------------------------------------- 5.17 where the colours apply
  await check("5.17 a colour of the user's reaches the canvas, the legend, the dots in the controls, the search hits, the panel, the Find window and the five pictures of the Layout picker; a collection's own colour, else the Collections type's; day and night each their own", async () => {
    const p0 = await page(), t = tally(), s = (await real(p0)).snapshot, prompts = s.nodes.filter((n) => n.t === "prompt"), cols = s.nodes.filter((n) => n.t === "collection");
    await send(p0, "PATCH", "kgraph/colours/types/prompt", { light: MAGENTA, dark: CYAN });
    await send(p0, "PATCH", "kgraph/colours/types/collection", { light: "#00ff00", dark: "#ffff00" });
    await send(p0, "PATCH", "kgraph/colours/collections/" + cols[1].id, { light: "#0000ff", dark: "#ff8800" });
    try { for (const scheme of ["light", "dark"]) {
      const p = await page({}, scheme), want = scheme === "light" ? [MAGENTA, "#00ff00", "#0000ff"] : [CYAN, "#ffff00", "#ff8800"], at = `(${scheme})`;
      await p.waitForFunction((x) => document.documentElement.classList.contains("dark") === (x === "dark"), scheme); await wait(500);
      t(await fill(p, "[data-legend] span:has-text('Library prompt')"), cssRgb(want[0]), "legend " + at);
      t(await fill(p, `${C} label:has([data-type=prompt]) svg[width="14"]`), cssRgb(want[0]), "Show dot " + at);
      t(await p.locator(`${C} [data-collections] label svg[width="14"]`).evaluateAll((l) => l.map((e) => getComputedStyle(e.querySelector("rect")).fill)), [cssRgb(want[1]), cssRgb(want[2]), cssRgb(want[1])], "collection dots: own, else the type's " + at);
      let hit = false; for (const n of prompts.slice(0, 40)) { if (await screen(p, n.id) && await G(p, "(g, id) => !!g.nodeAt(id)", n.id) && near(await pixel(p, n.id), rgb(want[0]))) { hit = true; break; } }
      t(hit, true, "canvas " + at);
      await p.locator("[data-search-box] input").fill(prompts[0].n.slice(0, 12)); await wait(300);
      t(await p.locator("[data-search-box] [role=option] svg circle").first().evaluate((e) => getComputedStyle(e).fill), cssRgb(want[0]), "search hit " + at);
      await p.locator("[data-search-box] input").fill(""); await G(p, "(g, id) => g.select(id)", prompts[0].id); await wait(500);
      t(await fill(p, `${P} [data-sub]`), cssRgb(want[0]), "panel " + at);
      await p.keyboard.press(KEY); const d = p.getByRole("dialog", { name: "Find an item in Lattice" }); await d.waitFor(); await d.getByRole("combobox").fill(prompts[0].n.slice(0, 12)); await wait(300);
      t(await d.getByRole("option").first().locator("svg circle").evaluate((e) => getComputedStyle(e).fill), cssRgb(want[0]), "Find window " + at);
      await p.keyboard.press("Escape"); await wait(300);
      await p.locator("[data-layout-button]").click(); await p.locator("[data-layout-dialog]").waitFor(); await wait(300);
      t(await p.locator("[data-thumb]").evaluateAll((l, w) => l.map((e) => [...e.querySelectorAll("circle")].some((c) => getComputedStyle(c).fill === w)), cssRgb(want[0])), Array(5).fill(true), "the five pictures " + at);
    } } finally { await send(p0, "POST", "kgraph/colours/reset"); }
    return t.done();
  });

  // ---------------------------------------------------------------- 5.18 to 5.20 Build with a local model (faked answers)
  const PROVS = { providers: [
    { id: "ollama", label: "Ollama", kind: "local", reachable: true, models: ["qwen2.5:7b-instruct", "llama3"] },
    { id: "conn-1", label: "Remote box", kind: "remote", reachable: true, models: ["big-model"] },
    { id: "down", label: "Sleeping", kind: "local", reachable: false, models: [] },
    { id: "empty", label: "No chat", kind: "local", reachable: true, models: [] }], default: { provider: "ollama", model: "llama3" } };
  const PV = { items: 12, chars: 3456, clipped: 2, cut_at: 1500, model: "llama3", host: "127.0.0.1:11434", local: true, skipped_covered: 4, capped: 7 };
  const buildBtn = (p) => p.locator(`${C} [data-build]`), sendLine = (p) => text(p, "[data-send]");
  const BUILD = "[role=dialog]:has([data-send])";

  await check("5.18 5.20 the dialog says what goes before it goes: the scope, the skip box, Ollama first, its default model, and the exact sentence (items, characters, cut, model, host, this computer); the preview is asked once, 200 ms after the last change, and NOTHING else is asked before Start", async () => {
    const p = await page(), t = tally(), asked = [], previews = [];
    await p.route(/\/api\/assistant\/providers$/, (r) => r.fulfill({ json: PROVS }));
    await p.route(/\/api\/kgraph\/extract\/preview$/, (r) => { previews.push(r.request().postDataJSON()); r.fulfill({ json: PV }); });
    p.on("request", (r) => { const u = r.url().split("/api/")[1] || ""; if (r.method() !== "GET" || /extract|providers/.test(u)) asked.push(r.method() + " " + u); });
    t(await buildBtn(p).innerText(), "Build with a local model", "the button");
    t((await text(p, `${C} [data-local]`)).includes("Reads your items with a model you pick, only when you press Start, and adds entities with a quote each. Smaller models give noisier entities; the quote check keeps them sourced, not necessarily right."), true, "the note");
    t(asked.filter((a) => /extract\/(preview|start)|providers/.test(a)), [], "nothing asked on open");
    await buildBtn(p).click(); const d = p.locator(BUILD); await d.waitFor(); await wait(600);
    t(asked.filter((a) => /providers/.test(a)), ["GET assistant/providers"], "only the runtimes are asked to open it");
    t(previews.length, 1, "one preview"); t(previews[0], { scope: { kind: "uncovered" }, provider: "ollama", model: "llama3" }, "Ollama first, its default model, items no run has read");
    t(await sendLine(p), "Will send 12 items, about 3,456 characters in all (2 longer than 1,500 characters will be cut), to llama3 at 127.0.0.1:11434 (this computer). 4 already read are skipped. 7 more match; a run reads at most 500.", "the sentence");
    t((await d.innerText()).replace(/\s+/g, " ").includes("FlowlyStack sends the text of the items below to the model you pick, only when you press Start. Nothing is sent before that. Each item goes on its own, between dashed lines, with a fixed instruction; the item's text is treated as data."), true, "the explanation, word for word");
    t(await d.locator("[data-skip]").count(), 0, "no skip box for 'items no run has read'");
    // scope, skip, runtime and model: each change asks once, 200 ms after the last
    previews.length = 0;
    await d.locator("[data-scope]").click(); await p.getByRole("option", { name: "All Library prompts" }).click(); await d.locator("[data-skip]").waitFor();
    await d.locator("[data-skip]").click(); await wait(700);
    t(previews.length, 1, "two quick changes, one preview"); t(previews[0].scope, { kind: "source", source: "library", skip_covered: false }, "skip box unticked");
    await d.locator("[data-prov]").click(); await p.getByRole("option").first().waitFor();
    t(await p.getByRole("option").allInnerTexts().then((l) => l.map((x) => x.trim())), ["Ollama", "Remote box (remote)", "Sleeping (not reachable)", "No chat (no chat models)"], "runtimes listed, unreachable ones too");
    t(await p.getByRole("option", { name: "Sleeping (not reachable)" }).getAttribute("aria-disabled"), "true", "an unreachable runtime is disabled");
    await p.getByRole("option", { name: "Remote box (remote)" }).click(); await wait(700);
    t(previews.at(-1).provider + "/" + previews.at(-1).model, "conn-1/big-model", "its own model");
    await d.locator("[data-scope]").click(); await p.getByRole("option", { name: /^Collection: / }).first().click(); await wait(500);
    t(previews.at(-1).scope.kind, "collection", "a collection");
    t(asked.filter((a) => /extract\/start/.test(a)), [], "nothing started");
    return t.done();
  });

  await check("5.18 the other sentences: a remote machine, one item, 'Nothing to read with this choice (N were already read).'; Start is refused with 'Wait for the numbers above, or fix the choice.' and 'There is nothing to read with this choice.'; a refusal of the server (409) is a toast and nothing more", () => noisy(async () => {
    const p = await page(), t = tally(); let pv = { ...PV, items: 1, clipped: 0, skipped_covered: 0, capped: 0, local: false, host: "10.0.0.5:11434" }, hold = 0, starts = [];
    await p.route(/\/api\/assistant\/providers$/, (r) => r.fulfill({ json: PROVS }));
    await p.route(/\/api\/kgraph\/extract\/preview$/, async (r) => { if (hold) await wait(hold); r.fulfill({ json: pv }); });
    await p.route(/\/api\/kgraph\/extract\/start$/, (r) => { starts.push(r.request().postDataJSON()); r.fulfill({ status: 409, json: { detail: "What would be sent has changed since you looked. Look at the new numbers and press Start again." } }); });
    await buildBtn(p).click(); const d = p.locator(BUILD); await d.waitFor(); await wait(600);
    t(await sendLine(p), "Will send 1 item, about 3,456 characters in all, to llama3 at 10.0.0.5:11434 (a remote machine).", "one item, remote");
    pv = { ...PV, items: 0, chars: 0, skipped_covered: 9, capped: 0 };
    await d.locator("[data-model]").click(); await p.getByRole("option", { name: "qwen2.5:7b-instruct" }).click(); await wait(600);
    t(await sendLine(p), "Nothing to read with this choice (9 were already read).", "nothing to read");
    await d.getByRole("button", { name: "Start" }).click(); await wait(300);
    t((await d.locator("[role=alert]").innerText()).trim(), "There is nothing to read with this choice.", "refused: nothing to read");
    pv = { ...PV, skipped_covered: 0, capped: 0, clipped: 0 }; hold = 1500;
    await d.locator("[data-model]").click(); await p.getByRole("option", { name: "llama3" }).click(); await wait(400);
    t(await sendLine(p), "Counting…", "counting");
    await d.getByRole("button", { name: "Start" }).click(); await wait(200);
    t((await d.locator("[role=alert]").innerText()).trim(), "Wait for the numbers above, or fix the choice.", "refused: wait for the numbers"); hold = 0;
    await wait(1800); await d.getByRole("button", { name: "Start" }).click(); await wait(700);
    t(starts.map((s) => s.expect), [{ items: 12, chars: 3456 }], "Start carries the numbers the user saw");
    t([await toastText(p), await p.locator(BUILD).count()], ["What would be sent has changed since you looked. Look at the new numbers and press Start again.", 0], "a 409 is a toast and the dialog closes");
    return t.done();
  }));

  await check("5.20 no runtime says so; 'Looking for models…' while the runtimes are asked; a failed look is a toast", () => noisy(async () => {
    const p = await page(), t = tally(); let hold = 1200, fail = false;
    await p.route(/\/api\/assistant\/providers$/, async (r) => { await wait(hold); fail ? r.fulfill({ status: 502, json: { detail: "no route to the runtimes" } }) : r.fulfill({ json: { providers: [{ id: "ollama", label: "Ollama", kind: "local", reachable: false, models: [] }], default: {} } }); });
    await buildBtn(p).click(); await wait(300);
    t([await buildBtn(p).innerText(), await buildBtn(p).getAttribute("aria-disabled")], ["Looking for models…", "true"], "while asking");
    await p.locator(BUILD).waitFor();
    t(await sendLine(p), "No runtime with a chat model is reachable. Start Ollama (or add a connection in Settings), then open this again.", "no runtime");
    t(await p.locator(BUILD).getByRole("button", { name: "Start" }).count(), 1, "Start is there but will refuse");
    await p.keyboard.press("Escape"); await wait(500);
    fail = true; hold = 0; await buildBtn(p).click(); await wait(900);
    t([await toastText(p), await p.locator(BUILD).count(), await buildBtn(p).innerText()], ["Could not look for models: no route to the runtimes", 0, "Build with a local model"], "a failed look");
    return t.done();
  }));

  // ---------------------------------------------------------------- 5.19 the run box (faked answers)
  await check("5.19 L8-R27 the run box: 'Reading N of M with <model>', the item, the sums, Stop ('Stopping…'); the entity layer is read again as the numbers change; the polling stops when the run ends; the end is announced ONCE, in its own region, and a refresh of the picture does not overwrite it; the last result stays ten minutes", async () => {
    const p = await page(), t = tally(), now = () => Date.now() / 1000;
    let st = { state: "running", total: 10, done: 3, current: "Mix a pond colour, part 8.", model: "llama3", created: 2, edges: 3, refused: 1, unreadable: 0, failed: 0, error: "", batch: "gb-x", finished: 0 }, polls = 0, layers = 0, stops = 0;
    await p.route(/\/api\/kgraph\/extract$/, (r) => { polls++; r.fulfill({ json: st }); });
    await p.route(/\/api\/kgraph\/extract\/stop$/, (r) => { stops++; st = { ...st, state: "stopping" }; r.fulfill({ json: st }); });
    p.on("request", (r) => { if (/\/api\/kgraph\/entities$/.test(r.url())) layers++; });
    await p.reload(); await ready(p); await p.locator(C).waitFor(); await p.locator("[data-run-box]").waitFor(); const first = layers;
    t(await p.locator("[data-run-box]").innerText().then((x) => x.replace(/\s+/g, " ").trim()), "Reading 3 of 10 with llama3 Mix a pond colour, part 8. 2 new entities, 3 links, 1 rejected (quote not found). Stop", "while it runs");
    t(await buildBtn(p).isDisabled(), true, "the button waits");
    await wait(3200); t(polls >= 3 && polls <= 6, true, "asked about every 1.2 s: " + polls);
    st = { ...st, done: 5, created: 3 }; await wait(1700); t(layers > first, true, "the entity layer is read again as the numbers change");
    await p.locator("[data-stop]").click(); await wait(400);
    t([stops, await p.locator("[data-run-box] b").innerText(), await p.locator("[data-stop]").isDisabled()], [1, "Stopping… Reading 5 of 10 with llama3", true], "Stop");
    st = { ...st, state: "done", done: 10, created: 4, edges: 6, finished: now() }; await wait(1700);
    t(await p.locator("[data-run-box]").innerText().then((x) => x.replace(/\s+/g, " ").trim()), "Done: read 10 of 10 4 new entities, 6 links, 1 rejected (quote not found). It is one run in Entity runs, above: Hide, Undo or Delete it as a whole.", "done");
    t(await text(p, "[data-run-live]"), "Local model run finished: 4 new entities, 6 links.", "announced");
    const after = polls; await wait(3000); t(polls, after, "no asking once it has ended");
    await p.locator(`${C} button:has-text('Refresh')`).click(); await wait(1500);
    t(await text(p, "[data-run-live]"), "Local model run finished: 4 new entities, 6 links.", "the announcement survives a refresh of the picture");
    st = { ...st, state: "stopped", done: 4, batch: "", created: 0, edges: 0, refused: 0, finished: now() - 700 }; await p.reload(); await ready(p); await p.locator(C).waitFor(); await wait(800);
    t(await p.locator("[data-run-box]").count(), 0, "older than ten minutes: gone");
    st = { ...st, finished: now() - 60 }; await p.reload(); await ready(p); await p.locator("[data-run-box]").waitFor();
    t(await p.locator("[data-run-box]").innerText().then((x) => x.replace(/\s+/g, " ").trim()), "Stopped after 4 of 10 0 new entities, 0 links. Nothing was added.", "stopped, nothing added");
    st = { ...st, state: "error", error: "The model said no", created: 1, edges: 0, unreadable: 2, failed: 1, finished: now() - 5 }; await p.reload(); await ready(p); await p.locator("[data-run-box]").waitFor();
    t(await p.locator("[data-run-box]").innerText().then((x) => x.replace(/\s+/g, " ").trim()), "The run stopped: The model said no 1 new entity, 0 links, 2 answers not usable, 1 failed. Nothing was added.", "an error");
    t(await text(p, "[data-run-live]"), "The local model run stopped with an error.", "announced");
    return t.done();
  });

  // ---------------------------------------------------------------- 5.18 to 5.19 one real run on scripts/fake_openai.py (Q7)
  await check("5.18 5.19 a real run end to end on scripts/fake_openai.py (never a real model): the dialog's numbers equal the server's preview, extract-bad is rejected and counted, extract-junk is 'not usable', extract-slow is stopped by Stop, extract adds entities and one run in Entity runs; the data is put back after", async () => {
    const fake = spawn("../.venv/bin/python", ["-u", "-c", "import sys, time; sys.path.insert(0, '../scripts'); from fake_openai import FakeOpenAI; print(FakeOpenAI(extra_models=['extract', 'extract-bad', 'extract-junk', 'extract-slow']).url, flush=True); time.sleep(3600)"], { stdio: ["ignore", "pipe", "inherit"] });
    const url = await new Promise((done) => fake.stdout.once("data", (d) => done(String(d).trim())));
    const p = await page(), t = tally(), L0 = await layer(p), had = new Set(L0.batches.map((b) => b.id));
    let conn;
    try {
      conn = await send(p, "POST", "settings/runtimes", { kind: "custom", name: "Fake", url });
      const body = (model) => ({ scope: { kind: "source", source: "library", skip_covered: false }, provider: conn.id, model });
      let before = 0;
      const run = async (model) => {
        before = (await get(p, "kgraph/extract")).started || 0;
        await p.reload(); await ready(p); await p.locator(C).waitFor();
        await buildBtn(p).click(); const d = p.locator(BUILD); await d.waitFor(); await wait(400);
        await d.locator("[data-scope]").click(); await p.getByRole("option", { name: "All Library prompts" }).click();
        await d.locator("[data-skip]").click();
        await d.locator("[data-prov]").click(); await p.getByRole("option", { name: /^Fake/ }).click();
        await d.locator("[data-model]").click(); await p.getByRole("option", { name: model, exact: true }).click(); await wait(800);
        const pv = await send(p, "POST", "kgraph/extract/preview", body(model));
        t((await sendLine(p)).startsWith(`Will send ${pv.items.toLocaleString("en-US")} item${pv.items === 1 ? "" : "s"}, about ${pv.chars.toLocaleString("en-US")} characters in all`), true, `${model}: the dialog says what the server's preview says`);
        t(/ \(this computer\)\./.test(await sendLine(p)), true, `${model}: this computer`);
        await d.getByRole("button", { name: "Start" }).click(); await p.locator("[data-run-box]").waitFor();
        return pv;
      };
      const finish = async () => { for (let i = 0; i < 120; i++) { const s = await get(p, "kgraph/extract"); if (s.started > before && !["running", "stopping"].includes(s.state)) { await wait(1800); return s; } await wait(500); } throw new Error("the run did not end"); };
      await run("extract-bad"); let s = await finish();
      t([s.state, s.created, s.refused > 0], ["done", 0, true], "extract-bad: nothing added, rejected counted");
      t(/rejected \(quote not found\)/.test(await text(p, "[data-run-box]")), true, "extract-bad: the box says so");
      await run("extract-junk"); s = await finish();
      t([s.state, s.created, s.unreadable > 0], ["done", 0, true], "extract-junk: answers not usable");
      t(/answers not usable/.test(await text(p, "[data-run-box]")), true, "extract-junk: the box says so");
      await run("extract-slow"); await p.locator("[data-stop]").click(); s = await finish();
      t(s.state, "stopped", "extract-slow: Stop");
      t((await text(p, "[data-run-box] b")).startsWith("Stopped after "), true, "the box says Stopped");
      await run("extract"); s = await finish();
      t([s.state, s.created > 0, s.edges > 0], ["done", true, true], "extract: done, entities and links added");
      const L1 = await layer(p), fresh = L1.batches.filter((b) => !had.has(b.id));
      t(fresh.length >= 1 && fresh.every((b) => b.via === "local" && /extract/.test(b.by)), true, "one run (or more) of the local model in Entity runs");
      t(await p.locator(`${C} [data-run-row]`).count(), L1.batches.length, "the card lists every run");
      t(L1.entities.length - L0.entities.length >= s.created - 0 && L1.entities.length > L0.entities.length, true, "the layer grew");
      for (const b of fresh) await send(p, "DELETE", "kgraph/batches/" + b.id);
      const L2 = await layer(p); t([L2.entities.length, L2.edges.length, L2.batches.length], [L0.entities.length, L0.edges.length, L0.batches.length], "the data is put back");
    } finally {
      if (conn) await send(p, "DELETE", "settings/runtimes/" + conn.id).catch(() => {});
      fake.kill();
    }
    return t.done();
  });

  // ---------------------------------------------------------------- 5.21 keyboard and focus
  await check("5.21 L8-R23 the dialogs take the focus in; chips are buttons named with their mode and the thing; Esc closes the picker first and then the dialog; after a MOUSE close the Edit button has no ring, after the KEYBOARD the ring and the focus are back on it", async () => {
    const p = await page(), t = tally();
    await p.locator("[data-edit=kinds]").click(); await p.locator(KD).waitFor(); await wait(300);
    t(await p.evaluate((s) => document.querySelector(s).contains(document.activeElement), KD), true, "the focus is in the kinds dialog");
    t(await chip(p, KD, "Dark mode colour of Person").count(), 1, "chip names");
    await chip(p, KD, "Dark mode colour of Person").click(); await p.locator("[data-picker]").waitFor();
    await p.keyboard.press("Escape"); await wait(500); t([await p.locator("[data-picker]").count(), await p.locator(KD).count()], [0, 1], "Esc closes the picker first");
    await p.keyboard.press("Escape"); await wait(600); t(await p.locator(KD).count(), 0, "then the dialog");
    t(await p.evaluate(() => { const b = document.querySelector("[data-edit=kinds]"); return [document.activeElement === b, b.matches(":focus-visible")]; }), [false, false], "mouse: no ring");
    await p.locator("[data-edit=kinds]").focus(); await p.keyboard.press("Enter"); await p.locator(KD).waitFor(); await p.keyboard.press("Escape"); await wait(600);
    t(await p.evaluate(() => { const b = document.querySelector("[data-edit=kinds]"); return [document.activeElement === b, b.matches(":focus-visible")]; }), [true, true], "keyboard: the ring and the focus are back");
    await p.locator("[data-edit=colours]").click(); await p.locator(CD).waitFor(); await p.locator(`${CD} [data-done]`).click(); await wait(600);
    t(await p.evaluate(() => { const b = document.querySelector("[data-edit=colours]"); return [document.activeElement === b, b.matches(":focus-visible")]; }), [false, false], "Edit colours, mouse: no ring");
    await p.locator("[data-edit=colours]").focus(); await p.keyboard.press("Space"); await p.locator(CD).waitFor(); await p.keyboard.press("Escape"); await wait(600);
    t(await p.evaluate(() => document.activeElement === document.querySelector("[data-edit=colours]")), true, "Edit colours, keyboard: focus back");
    return t.done();
  });

  // ---------------------------------------------------------------- 5.22 the card and the layout
  await check("5.22 the card: Filters, Layout, Search, Show with Edit colours, Collections, Connections with Entities, Similar lines, Hide items, Entity kinds with Edit kinds, Entity runs, the explanation, Build with an agent, Local model, the three buttons; no 'not rebuilt yet' line", async () => {
    const p = await page(), t = tally();
    const order = await p.evaluate((c) => [...document.querySelector(c).querySelectorAll("h2, h3, [data-select-all], [data-edit], [data-build], [data-entities-what]")].map((e) => (e.dataset.edit ? "btn:" + e.dataset.edit : e.dataset.build !== undefined ? "btn:build" : e.hasAttribute("data-select-all") ? "btn:all" : e.hasAttribute("data-entities-what") ? "what" : e.textContent.trim())), C);
    t(order.filter((x) => !/^(Show|Collections|Connections|Similar lines)$/.test(x) || true), ["Filters", "btn:all", "Layout", "Show", "btn:colours", "Collections", "Connections", "Similar lines", "Entity kinds", "btn:kinds", "Entity runs", "what", "Build with an agent (MCP)", "Local model", "btn:build"], "order");
    t(await p.locator("[data-later]").count(), 0, "no 'not rebuilt yet' line");
    return t.done();
  });

  await check("5.14 5.16 5.18 Q10 the dialogs fit at 1180 x 560 and 400 wide (only the middle scrolls, nothing runs past the edge), the kinds rows stack below 640px (hint under the name), by day and night", async () => {
    const t = tally();
    for (const [w, h, scheme] of [[1180, 560, "light"], [400, 800, "dark"]]) {
      const p = await page({ viewport: { width: w, height: h } }, scheme);
      for (const [which, root] of [["kinds", KD], ["colours", CD]]) {
        await p.locator(`[data-edit=${which}]`).click(); await p.locator(root).waitFor(); await wait(400);
        t(await p.evaluate((s) => { const d = document.querySelector(s), r = d.getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight + 1, r.left >= 0, r.right <= innerWidth + 1, d.scrollWidth <= d.clientWidth + 1]; }, root), [true, true, true, true, true], `${which} dialog fits ${w}x${h}`);
        if (which === "kinds" && w === 400) t(await p.evaluate(() => { const row = document.querySelector("[data-kind-row=person]"), n = row.querySelector("[data-field=label]").getBoundingClientRect(), hn = row.querySelector("[data-field=hint]").getBoundingClientRect(); return [hn.top > n.bottom - 1, hn.left < n.left + 40]; }), [true, true], "the hint is under the name below 640px");
        await p.keyboard.press("Escape"); await wait(500);
      }
      await p.locator(C).evaluate((e) => e.scrollTo(0, e.scrollHeight)); await buildBtn(p).scrollIntoViewIfNeeded();
      t(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `no sideways scroll ${w}x${h}`);
      await p.route(/\/api\/assistant\/providers$/, (r) => r.fulfill({ json: PROVS })); await p.route(/\/api\/kgraph\/extract\/preview$/, (r) => r.fulfill({ json: PV }));
      await buildBtn(p).click(); await p.locator(BUILD).waitFor(); await wait(500);
      t(await p.evaluate((s) => { const d = document.querySelector(s).closest("[role=dialog]") ?? document.querySelector(s), r = d.getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight + 1, r.right <= innerWidth + 1]; }, BUILD), [true, true, true], `the local model dialog fits ${w}x${h}`);
    }
    return t.done();
  });

  await check("5.15 5.16 the pairs of the table equal the computed variables in both modes (Q3), and a theme change redraws the dots and the board without a reload", async () => {
    const t = tally();
    for (const scheme of ["light", "dark"]) {
      const p = await page({}, scheme); await p.waitForFunction((x) => document.documentElement.classList.contains("dark") === (x === "dark"), scheme);
      const got = await p.evaluate((vars) => Object.fromEntries(Object.entries(vars).map(([t, v]) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return [t, c]; })), Object.fromEntries(EDITABLE.map((k) => [k, { prompt: "--chart-1", studio: "--chart-5", document: "--chart-3", collection: "--chart-4", tag: "--chart-6", project: "--chart-2", reference: "--placeholder", linkshell: "--ink" }[k]])));
      t(got, Object.fromEntries(EDITABLE.map((k) => [k, cssRgb(PAIRS[k][scheme === "dark" ? 1 : 0])])), `variables = pairs (${scheme})`);
    }
    const p = await page({}, "light"), s = (await real(p)).snapshot, prompts = s.nodes.filter((n) => n.t === "prompt");
    let seen = null; for (const n of prompts.slice(0, 40)) { if (await screen(p, n.id) && await G(p, "(g, id) => !!g.nodeAt(id)", n.id) && near(await pixel(p, n.id), rgb(PAIRS.prompt[0]))) { seen = n.id; break; } }
    t(!!seen, true, "a prompt is drawn in the day colour");
    await p.emulateMedia({ colorScheme: "dark" }); await p.waitForFunction(() => document.documentElement.classList.contains("dark")); await wait(700);
    t(near(await pixel(p, seen), rgb(PAIRS.prompt[1])), true, "and in the night colour after the change");
    return t.done();
  });

  // ---------------------------------------------------------------- last: Reset to defaults
  await check("5.14 Reset to defaults asks first (custom kinds go for good), Cancel keeps everything, Reset brings the ten built-in kinds back with their own names and colours and removes the kinds that were added or deleted (this is the last check: it clears the Deleted list)", async () => {
    const p = await page(), t = tally(), K0 = await asKinds(p), custom = K0.kinds.filter((k) => !k.builtin);
    await openDialog(p, "kinds");
    const con = kind(K0, "Concept"); await send(p, "PATCH", "kgraph/kinds/" + con.slug, { label: "Idea", light: "#336699" }); await p.reload(); await ready(p); await p.locator(C).waitFor(); await openDialog(p, "kinds");
    await p.locator(`${KD} [data-reset]`).click(); const q = p.getByRole("alertdialog"); await q.waitFor();
    t((await q.innerText()).replace(/\s+/g, " "), "Reset kinds to the defaults? The ten built-in kinds come back with their own names and colours. Kinds you added are removed for good: their entities show as Other. This cannot be undone. Cancel Reset", "the question");
    await q.getByRole("button", { name: "Cancel" }).click(); await wait(400); t(!!kind(await asKinds(p), "Idea"), true, "Cancel keeps it");
    await p.locator(`${KD} [data-reset]`).click(); await p.getByRole("alertdialog").getByRole("button", { name: "Reset", exact: true }).click(); await wait(900);
    const K1 = await asKinds(p);
    t([K1.kinds.length, K1.kinds.filter((k) => k.deleted).length, K1.kinds.filter((k) => !k.builtin).length], [10, 0, 0], "ten kinds, none deleted, none custom");
    t(K1.kinds.map((k) => [k.slug, k.label, k.light, k.dark]), kindsStart.kinds.filter((k) => k.builtin).map((k) => [k.slug, k.label, k.light, k.dark]), "the built-in names and colours");
    t(await p.locator(`${KD} [data-kind-row]`).count(), 10, "the dialog shows ten");
    void custom;
    return t.done();
  });
}
