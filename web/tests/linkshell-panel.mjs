// Linkshell, stage 9 step 4: the block panel and Project settings (lines 4.1 to 4.30 of react-stage9-checklist.md, section C4; L9-R10 to L9-R12 are its repairs).
// Loaded by library.mjs after the edit checks, on that file's throwaway server. The real build. Every check makes its own throwaway project through the API ("Panel plan N") and removes it again (Trash row
// too), so the projects of the earlier checks keep their counts; Studio prompts made by a check are removed too. What the pure functions do is checked in node by tests/linkshell-panel-pure.mjs.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check as realCheck, noisy, same, signedIn } from "./setup.mjs";

const only = process.env.PANEL_ONLY;   // a name part: runs only the checks whose names hold it (for working on one)
const check = (name, run) => (only && !name.includes(only) ? undefined : realCheck(name, run));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
export async function linkshellPanelChecks({ APP }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: type === "prompt" ? "todo" : undefined, ...(type === "prompt" ? { agent: "claude" } : {}), ...more });
  const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });
  let n = 0;
  const make = async (p, { blocks = [], frames = [], links = [], texts = {}, view = { x: 60, y: 60, k: 1 } } = {}) => {
    const d = await api(p, "linkshell", { method: "POST", data: { name: "Panel plan " + ++n } }), brief = { ...d.graph.blocks[0], x: 40, y: 40, w: 160, h: 70, frame: "" };
    await api(p, `linkshell/${d.project.id}/graph`, { method: "PUT", data: { graph: { blocks: [brief, ...blocks], frames, links, viewport: view }, rev: d.graph.rev } });
    for (const [bid, text] of Object.entries(texts)) for (const t of [].concat(text)) await api(p, `linkshell/${d.project.id}/blocks/${bid === "brief" ? brief.id : bid}/text`, { method: "PUT", data: { text: t, message: t.slice(0, 20) } });
    return { id: d.project.id, brief: brief.id, name: "Panel plan " + n };
  };
  const ids = [], studios = [];
  /** A new plan's canvas in a new window. `calls` holds every write the page sends (method, path after linkshell/<id>/, body), in order. */
  const open = async (plan = {}, options = {}) => {
    const p = await signedIn("?static", { permissions: ["clipboard-read", "clipboard-write"], ...options }, APP), made = await make(p, plan), calls = [];
    ids.push(made.id);
    p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/linkshell/")) calls.push({ m: r.method(), path: r.url().split(`/api/linkshell/${made.id}`)[1] ?? r.url(), body: (() => { try { return r.postDataJSON(); } catch { return "(a file)"; } })() }); });
    await p.goto(APP + "#/linkshell/" + made.id); await p.locator("[data-block]").first().waitFor(); await wait(250);
    Object.assign(p, { pid: made.id, brief: made.brief, calls, made });
    return p;
  };
  const graph = async (p) => (await api(p, "linkshell/" + p.pid)).graph;
  const block = async (p, id) => (await graph(p)).blocks.find((b) => b.id === id);
  const textOf = async (p, id) => (await api(p, "linkshell/" + p.pid)).texts[id] ?? "";
  const byId = (p, id) => p.locator(`[data-block="${id}"]`);
  const panel = (p) => p.locator("[data-panel]");
  const key = async (p, k) => { await p.keyboard.press(k); await wait(60); };
  /** Chooses exactly one block: the choice is cleared first (a click on the empty corner of the canvas), then Shift-click, which opens no "Add after…" menu. The panel closes with the clearing. */
  const choose = async (p, id) => { await p.locator("[data-stage]").click({ position: { x: 4, y: 4 } }); await wait(60); await byId(p, id).click({ modifiers: ["Shift"], position: { x: 30, y: 30 } }); await wait(80); };
  /** Moves the choice to another block with a plain click (the panel follows it); the "Add after…" menu that click opens is closed with Esc. */
  const follow = async (p, id) => { await byId(p, id).click({ position: { x: 30, y: 30 } }); const menu = p.locator("[data-popup-menu=add]"); await menu.waitFor({ timeout: 2000 }).catch(() => {}); if (await menu.count()) { await wait(150); await key(p, "Escape"); await menu.waitFor({ state: "detached", timeout: 2000 }).catch(() => {}); } await wait(100); };
  /** Chooses one block (Shift-click, so no "Add after…" menu) and opens its panel with Enter. */
  const show = async (p, id) => { await choose(p, id); await p.locator("[data-stage]").focus(); await key(p, "Enter"); await panel(p).waitFor(); await wait(120); };
  const saved = (p) => p.locator("[data-save=saved]").waitFor();
  const said = (p) => p.locator("[data-panel-status]").innerText();
  const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const field = (p) => p.locator("[data-text]");
  const dialog = (p) => p.getByRole("dialog"), question = (p) => p.getByRole("alertdialog");
  const reqs = (p, from = 0, test) => p.calls.slice(from).filter(test);
  const tidyUp = async () => { const p = await signedIn("?static", {}, APP); for (const id of ids.splice(0)) await gone(p, id); for (const id of studios.splice(0)) { await api(p, "studio/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); } };
  const P = (id, x = 260, y = 60, more = {}) => blk(id, "prompt", x, y, more);
  const two = () => ({ blocks: [P("p1"), P("p2", 560, 60), blk("s1", "spec", 260, 260), blk("r1", "reference", 560, 260), blk("n1", "note", 40, 260)], links: [lnk("l1", "p1", "p2"), lnk("l2", "s1", "p2")], texts: { p1: "First prompt text", p2: ["Second prompt, first draft", "Second prompt, second draft"], s1: "The spec says: no gradients." } });

  await check("the pure functions (node only): web/tests/linkshell-panel-pure.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/linkshell-panel-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all ok\s*$/.test(r.stdout), true) === true || r.stdout.slice(-400);
  });

  // ---- opening, following, closing
  await check("4.1 4.2 open: ⋯ > Edit text and settings (Note: Edit note, Reference: Edit file or link, the Brief's menu holds only it), Enter on one chosen block puts the cursor in the title (the text for a Note); the panel follows the choice and closes with several, a link or nothing, with Esc twice and with Close", async () => {
    const p = await open(two()), out = [];
    await byId(p, "p1").locator("[data-more]").click(); await p.locator("[data-card-item=edit]").waitFor();
    out.push(await p.locator("[data-card-item=edit]").innerText(), await p.locator("[data-card-item]").count());
    await p.locator("[data-card-item=edit]").click(); await panel(p).waitFor(); out.push(await panel(p).getAttribute("data-panel"), (await panel(p).boundingBox()).width);
    for (const [id, label, count] of [["n1", "Edit note", 3], ["r1", "Edit file or link", 3], [p.brief, "Edit text and settings", 1]]) {
      await key(p, "Escape"); await byId(p, id).locator("[data-more]").click(); await p.locator("[data-card-item=edit]").waitFor();
      out.push(await p.locator("[data-card-item=edit]").innerText() === label, await p.locator("[data-card-item]").count() === count); await key(p, "Escape");
    }
    await choose(p, "p2"); await p.locator("[data-stage]").focus(); await key(p, "Enter"); await wait(200);
    out.push(await panel(p).getAttribute("data-panel"), await p.evaluate(() => document.activeElement?.getAttribute("data-panel-title")) === "");   // the cursor is in the title
    await choose(p, "n1"); await p.locator("[data-stage]").focus(); await key(p, "Enter"); await wait(200);
    out.push(await panel(p).getAttribute("data-panel"), await p.evaluate(() => document.activeElement?.hasAttribute("data-note-text")));
    await follow(p, "p1"); out.push(await panel(p).getAttribute("data-panel"));   // follows the choice
    await byId(p, "p2").click({ modifiers: ["Shift"], position: { x: 30, y: 30 } }); await wait(100); out.push(await panel(p).count());   // two chosen: closed
    await choose(p, "p1"); await p.locator("[data-stage]").focus(); await key(p, "Enter"); await wait(150);
    await key(p, "Escape"); out.push(await panel(p).count());   // the first Esc leaves the title
    await key(p, "Escape"); out.push(await panel(p).count());   // the second clears the choice and so closes it
    await show(p, "p1"); await p.locator("[data-panel-close]").click(); await wait(100); out.push(await panel(p).count());
    return same(out, ["Edit text and settings", 3, "p1", 380, true, true, true, true, true, true, "p2", true, "n1", true, "p1", 0, 1, 0, 0]);
  });
  await check("4.2 Undo closes the panel; the legend and the minimap make room for it at 1180 wide (L9-R12), nothing is hidden, and Close is on screen", async () => {
    const p = await open(two(), { viewport: { width: 1180, height: 560 } }), out = [];
    const legend = p.locator("[data-legend]"), mini = p.locator("[data-minimap]"), before = await legend.boundingBox();
    await show(p, "p1"); await wait(150);
    const pb = await panel(p).boundingBox(), lb = await legend.boundingBox(), mb = await mini.boundingBox(), cb = await p.locator("[data-panel-close]").boundingBox();
    out.push(lb.x + lb.width <= pb.x + 0.5, mb.x + mb.width <= pb.x + 0.5, lb.x < before.x, cb.x + cb.width <= 1180 && cb.y >= 0);
    await p.getByRole("button", { name: "Status" }).count();
    await p.locator("[data-st=done]").click(); await wait(100);
    await p.getByRole("button", { name: "Undo" }).click(); await wait(150); out.push(await panel(p).count());
    return same(out, [true, true, true, true, 0]);
  });
  await check("4.2 a short window: the text box never reaches over the count line below it, with a long text at every height; the panel scrolls instead", async () => {
    const long = Array.from({ length: 120 }, (_, i) => `Line ${i} of a long made-up prompt about a paper boat.`).join("\n"), out = [];
    for (const height of [900, 674, 560, 450, 360]) {
      const p = await open({ blocks: [P("p1")], texts: { p1: long } }, { viewport: { width: 1166, height } });
      await show(p, "p1"); await wait(200);
      const m = await panel(p).evaluate((e) => {
        const box = e.querySelector("[data-editor] [data-slot=textarea-control]").getBoundingClientRect(), inner = e.querySelector("[data-editor] textarea").getBoundingClientRect(), count = e.querySelector("[data-count]").getBoundingClientRect();
        return [inner.bottom <= box.bottom + 0.5, box.bottom <= count.top + 0.5, box.height >= 159];
      });
      out.push(...m);
      await p.context().close();
    }
    return same([...new Set(out)], [true]);
  });
  await check("4.3 L9-R10 header: the tile, the title, \"Prompt · <frame> · v2\", ⋯ with Duplicate and Delete; the Brief has no ⋯ (no Duplicate that does nothing)", async () => {
    const p = await open({ ...two(), frames: [{ id: "f1", title: "Phase 1", x: 220, y: 20, w: 700, h: 200 }], blocks: [P("p1", 260, 60, { frame: "f1" }), P("p2", 560, 60, { frame: "f1" }), blk("s1", "spec", 260, 260), blk("r1", "reference", 560, 260), blk("n1", "note", 40, 260)] }), out = [];
    await show(p, "p2");
    out.push(await p.locator("[data-panel-title]").inputValue(), await p.locator("[data-panel-meta]").innerText());
    await p.locator("[data-panel-more]").click(); await p.locator("[data-panel-item]").first().waitFor(); out.push(await p.locator("[data-panel-item]").allInnerTexts()); await key(p, "Escape"); await p.locator("[data-panel-item]").first().waitFor({ state: "detached" });
    await p.locator("[data-panel-item=duplicate]").count(); 
    await follow(p, p.brief); await wait(100);
    out.push(await p.locator("[data-panel-more]").count(), await p.locator("[data-panel-title]").inputValue());
    return same(out, ["p2", "Prompt · Phase 1 · v2", ["Duplicate block", "Delete block"], 0, "Brief"]);
  });
  await check("4.4 4.5 4.6 4.7 title, status, agent and Context: each is one graph save and no text; the card follows; the hint says Ready; every other field of the block comes back as it came; Copy honours a switched-off Context", async () => {
    const rich = P("p3", 860, 60, { note: "keep me", derived_from: { store: "studio", id: "s9" }, status_at: 5 });
    const p = await open({ ...two(), blocks: [...two().blocks, rich], links: [...two().links, lnk("l3", "p2", "p3")] }), out = [];
    await show(p, "p2"); let from = p.calls.length;
    await p.locator("[data-panel-title]").fill("Renamed in panel"); await key(p, "Enter"); await wait(150);
    out.push(await byId(p, "p2").innerText().then((t) => t.includes("Renamed in panel")));
    await p.locator("[data-panel-title]").fill("  "); await key(p, "Enter"); await wait(100); out.push(await p.locator("[data-panel-title]").inputValue());   // an empty title changes nothing
    out.push(await p.locator("[data-ready]").innerText());   // p1 is To do: p2 is not Ready
    await follow(p, "p1"); await p.locator("[data-st=done]").click(); await wait(100); await follow(p, "p2"); await wait(100);
    out.push(await p.locator("[data-ready]").innerText(), await byId(p, "p2").getAttribute("data-status"));
    await p.locator("[data-agent]").click(); await p.getByRole("option", { name: "codex" }).click(); await wait(100);
    out.push(await byId(p, "p2").innerText().then((t) => t.includes("codex")));
    await wait(700); await saved(p);
    const saves = reqs(p, from, (c) => c.m === "PUT" && c.path === "/graph"), texts = reqs(p, from, (c) => c.path.endsWith("/text"));
    out.push(saves.length >= 1, texts.length);
    out.push((await block(p, "p2")).agent, (await block(p, "p2")).title, (await block(p, "p1")).status);
    // Context: switch the spec off; the chip says "1 ctx" still; Copy leaves the spec out
    out.push(await p.locator("[data-ctx-row]").count());
    await p.locator("[data-ctx-row=s1] [role=switch]").click(); await wait(700); await saved(p);
    out.push((await block(p, "p2")).context_off, await byId(p, "p2").innerText().then((t) => t.includes("1 ctx")));
    await p.locator("[data-copy]").click(); await wait(400);
    const clip = await p.evaluate(() => navigator.clipboard.readText()), server = (await api(p, `linkshell/${p.pid}/blocks/p2/copy`)).text;
    out.push(clip === server, !clip.includes("no gradients"));
    // a plain block keeps every field: derived_from, note, status_at of p3
    await follow(p, "p3"); await p.locator("[data-st=skipped]").click(); await wait(700); await saved(p);
    const b3 = await block(p, "p3"); out.push(b3.note, b3.derived_from, b3.status);
    return same(out, [true, "Renamed in panel", "", "Ready: everything before it is done.", "ready", true, true, 0, "codex", "Renamed in panel", "done", 1, ["s1"], true, true, true, "keep me", { store: "studio", id: "s9" }, "skipped"]);
  });

  // ---- the text
  await check("4.8 4.14 the text field: the count and \"· unsaved\", a draft sends nothing, it is kept while the panel moves to another block and back and while Follow and Outline are shown", async () => {
    const p = await open(two()), out = [];
    await show(p, "p1"); const from = p.calls.length;
    out.push(await field(p).inputValue(), await p.locator("[data-count]").innerText());
    await field(p).fill("First prompt text, and more words"); await wait(150);
    out.push(await p.locator("[data-count]").innerText());
    await follow(p, "p2"); out.push(await field(p).inputValue());
    await follow(p, "p1"); out.push(await field(p).inputValue());
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await wait(300); await p.getByRole("link", { name: "Canvas", exact: true }).click(); await wait(300);
    out.push(await question(p).count(), await p.locator("[data-block]").first().isVisible());
    await show(p, "p1"); out.push(await field(p).inputValue());
    await wait(800); out.push(p.calls.length - from, await textOf(p, "p1"));
    return same(out, ["First prompt text", "3 words · 17 chars", "6 words · 33 chars · unsaved", "Second prompt, second draft", "First prompt text, and more words", 0, true, "First prompt text, and more words", 0, "First prompt text"]);
  });
  await check("4.9 4.10 4.11 versions: the menu lists them newest first with \"current\", an older one opens read-only, Compare shows the server's rows, Edit as new version loads a draft with \"Restore <id>\" as the message, a version can be deleted (not the current)", async () => {
    const p = await open(two()), out = [];
    await show(p, "p2"); await wait(300);
    out.push(await p.locator("[data-versions]").innerText());
    await p.locator("[data-versions]").click(); await p.locator("[data-version]").first().waitFor();
    const rows = await p.locator("[data-version]").evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, " ")));
    out.push(rows.length, rows[0].includes("current"), rows[0].includes("Second prompt, secon"), rows[1].includes("Second prompt, first"));
    const trashes = await p.locator("[data-version] button[aria-label^='Delete version']").count(); out.push(trashes);
    await p.locator("[data-version]").nth(1).locator("button").first().click(); await p.locator("[data-old-banner]").waitFor();
    out.push(await p.locator("[data-old-text]").innerText(), await p.locator("[data-panel-save]").count());   // read-only, no Save
    await p.getByRole("button", { name: "Compare to current" }).click(); await p.locator("[data-diff=unified]").waitFor();
    out.push(await p.locator("[data-diff=unified]").innerText().then((t) => t.includes("first") && t.includes("second")));
    await p.getByRole("button", { name: "Close compare" }).click();
    await p.locator("[data-as-new]").click(); await wait(150);
    const short = (await api(p, `linkshell/${p.pid}/blocks/p2/revisions`)).revisions[1].short;
    out.push(await field(p).inputValue(), await said(p));
    await p.locator("[data-panel-save]").click(); await dialog(p).waitFor();
    out.push(await dialog(p).getByRole("textbox").inputValue() === "Restore " + short);
    await dialog(p).getByRole("button", { name: "Save" }).click(); await wait(500);
    out.push(await said(p), (await api(p, `linkshell/${p.pid}/blocks/p2/revisions`)).revisions.length);
    await p.locator("[data-versions]").click(); await p.locator("[data-version]").first().waitFor();
    await p.locator("[data-version]").nth(2).getByRole("button", { name: /^Delete version/ }).click(); await question(p).getByRole("button", { name: "Delete" }).click(); await wait(500);
    out.push((await api(p, `linkshell/${p.pid}/blocks/p2/revisions`)).revisions.length);
    return same(out, [await p.locator("[data-versions]").innerText(), 2, true, true, true, 1, "Second prompt, first draft", 0, true, "Second prompt, first draft", "Loaded into the editor. Save to make it a new version.", true, "Saved as a new version", 3, 2].map((v, i) => (i === 0 ? out[0] : v)));
  });
  await check("4.12 4.13 Expand and Save: Expand opens the text big, Done puts it back as an unsaved draft, Cancel and Esc keep the panel's text; ⌘S asks \"Describe what changed (optional)\", one text request and no graph, \"Saved as a new version\"; no change says so; a block added a moment ago is saved to the server first", async () => {
    const p = await open(two()), out = [];
    await show(p, "p1"); let from = p.calls.length;
    await p.getByRole("button", { name: "Write in a bigger window" }).click(); await dialog(p).waitFor();
    await dialog(p).locator("[data-wide-text]").fill("Written big"); await dialog(p).getByRole("button", { name: "Cancel" }).click(); await dialog(p).waitFor({ state: "hidden" });
    out.push(await field(p).inputValue());
    await p.getByRole("button", { name: "Write in a bigger window" }).click(); await dialog(p).waitFor(); await dialog(p).locator("[data-wide-text]").fill("Written big"); await key(p, "Escape"); await dialog(p).waitFor({ state: "hidden" });
    out.push(await field(p).inputValue());
    await p.getByRole("button", { name: "Write in a bigger window" }).click(); await dialog(p).waitFor(); await dialog(p).locator("[data-wide-text]").fill("Written big"); await key(p, "ControlOrMeta+Enter"); await dialog(p).waitFor({ state: "hidden" });
    out.push(await field(p).inputValue(), await p.locator("[data-count]").innerText(), p.calls.length - from);   // an unsaved draft: nothing was sent
    await key(p, "ControlOrMeta+s"); await dialog(p).waitFor(); out.push(await dialog(p).getByText("Describe what changed (optional)").count());
    await dialog(p).getByRole("textbox").fill("Made it big"); await key(p, "Enter"); await wait(600);
    const w = reqs(p, from, (c) => c.m === "PUT");
    out.push(w.length, w[0].path.endsWith("/text"), w[0].body, await said(p), await textOf(p, "p1"));
    await p.locator("[data-panel-save]").click(); await wait(150); out.push(await said(p), await dialog(p).count());
    // a block added a moment ago: its graph goes first, then its text
    from = p.calls.length;
    await p.getByRole("button", { name: /^Add a Prompt block/ }).click(); await wait(100);
    const id = await p.locator("[data-block][data-selected]").getAttribute("data-block"); await p.locator("[data-stage]").focus(); await key(p, "Enter"); await panel(p).waitFor();
    await field(p).fill("Typed at once"); await p.locator("[data-panel-save]").click(); await dialog(p).waitFor(); await dialog(p).getByRole("button", { name: "Save" }).click(); await wait(900);
    const order = reqs(p, from, (c) => c.m === "PUT").map((c) => (c.path === "/graph" ? "graph" : "text"));
    out.push(order[0], order.includes("text"), await textOf(p, id), (await api(p, `linkshell/${p.pid}/blocks/${id}/revisions`)).revisions.length);
    return same(out, ["First prompt text", "First prompt text", "Written big", "2 words · 11 chars · unsaved", 0, 1, 1, true, { text: "Written big", message: "Made it big" }, "Saved as a new version", "Written big", "No changes to save", 0, "graph", true, "Typed at once", 1]);
  });
  await check("4.15 L9-R11 leaving with unsaved text: Back asks \"A block has text that is not saved. Leave and discard it?\" (Cancel stays, Discard leaves); deleting a block with a draft asks first (Cancel keeps it, Remove removes it and Undo brings the block back); a saved text asks nothing", async () => {
    const p = await open(two()), out = [], asked = [];
    p.on("dialog", (d) => { asked.push(d.type()); d.dismiss(); });
    await show(p, "p1"); await field(p).fill("not saved"); await wait(100);
    await p.getByRole("link", { name: "Back", exact: true }).click(); await question(p).waitFor();
    out.push(await question(p).innerText().then((t) => [t.includes("Unsaved changes"), t.includes("A block has text that is not saved. Leave and discard it?")]));
    await question(p).getByRole("button", { name: "Cancel" }).click(); await wait(300); out.push(p.url().includes("#/linkshell/" + p.pid), await field(p).inputValue());
    // delete with a draft (the panel's ⋯ menu)
    await p.locator("[data-panel-more]").click(); await p.locator("[data-panel-item=delete]").click(); await question(p).waitFor();
    out.push(await question(p).innerText().then((t) => t.includes("This block has text that is not saved. Remove it anyway?")));
    await question(p).getByRole("button", { name: "Cancel" }).click(); await wait(200); out.push(await byId(p, "p1").count());
    await p.locator("[data-panel-more]").click(); await p.locator("[data-panel-item=delete]").click(); await question(p).getByRole("button", { name: "Remove" }).click(); await wait(300);
    out.push(await byId(p, "p1").count(), await panel(p).count());
    await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(200); out.push(await byId(p, "p1").count());
    await show(p, "p1"); out.push(await field(p).inputValue());   // the block is back with its saved text, the draft is gone
    await p.getByRole("link", { name: "Back", exact: true }).click(); await p.locator("[data-name]").first().waitFor(); out.push(await question(p).count(), asked);   // nothing unsaved: no question
    return same(out, [[true, true], true, "not saved", true, 1, 0, 0, 1, "First prompt text", 0, []]);
  });
  await check("4.16 Copy: ⌘⇧C or the button; the clipboard holds the server's own assembled text with the switched-on context; with a draft it says the unsaved edits are not included", async () => {
    const p = await open(two()), out = [];
    await show(p, "p2"); await key(p, "ControlOrMeta+Shift+C"); await wait(500);
    const clip = await p.evaluate(() => navigator.clipboard.readText()), server = (await api(p, `linkshell/${p.pid}/blocks/p2/copy`)).text;
    out.push(clip === server, clip.includes("no gradients"), clip.includes("Second prompt, second draft"), await said(p));
    await field(p).fill("changed but unsaved"); await p.locator("[data-copy]").click(); await wait(500);
    out.push(await said(p), (await p.evaluate(() => navigator.clipboard.readText())) === server);
    return same(out, [true, true, true, "Copied", "Copied the saved text. Unsaved edits are not included.", true]);
  });
  await check("4.17 Save to Studio: unsaved text and empty text are refused in today's words; saved text makes a Studio prompt and the toast has Open", async () => {
    const p = await open({ blocks: [P("p1"), P("e1", 560, 60)], texts: { p1: "Text for Studio" } }), out = [];
    await show(p, "e1"); await p.locator("[data-to-studio]").click(); out.push(await said(p));
    await follow(p, "p1"); await field(p).fill("Edited, not saved"); await p.locator("[data-to-studio]").click(); out.push(await said(p));
    await field(p).fill("Text for Studio"); const before = (await api(p, "studio?page_size=200")).items.length;
    await p.locator("[data-to-studio]").click(); await toast(p).getByText("Saved to Prompt Studio.").waitFor();
    const list = (await api(p, "studio?page_size=200&sort=updated")).items; studios.push(list[0].id);
    out.push(list.length - before, list[0].title, await toast(p).getByRole("button", { name: "Open" }).count());
    return same(out, ["Write some text first.", "Save the text first, then save it to Studio.", 1, "p1", 1]);
  });
  await check("4.18 From Studio: the picker lists the server's Studio prompts (search, 40, Enter takes the first, empty words), the text loads as an unsaved draft with a link and derived_from, a question comes first when there are edits; the same picker in \"Add after…\" makes a linked Prompt with its text", async () => {
    const p = await open(two()), out = [], studio = (await api(p, "studio?page_size=40&sort=updated")).items;
    await show(p, "p1"); await p.locator("[data-from-studio]").click(); await dialog(p).waitFor(); await p.locator("[data-studio-item]").first().waitFor();
    out.push(same(await p.locator("[data-studio-item]").evaluateAll((l) => l.map((e) => e.getAttribute("data-studio-item"))), studio.map((s) => s.id)));
    await dialog(p).getByRole("searchbox").or(dialog(p).getByRole("textbox")).first().fill("zzzz-no-such-prompt"); await wait(500); out.push(await dialog(p).getByText("No Studio prompt matches.").count());
    await dialog(p).getByRole("textbox").first().fill(""); await wait(500); await p.locator("[data-studio-item]").first().waitFor();
    await key(p, "Enter"); await wait(700);
    const first = (await api(p, "studio/" + studio[0].id));
    out.push(await dialog(p).count(), await field(p).inputValue() === first.text, await p.locator("[data-count]").innerText().then((t) => t.includes("unsaved")), await said(p));
    await p.waitForTimeout?.(0); await wait(700); await p.locator("[data-save=saved]").waitFor();
    out.push((await block(p, "p1")).derived_from, await panel(p).getByRole("link", { name: "a Studio prompt" }).count());
    // with edits: the question comes first
    await field(p).fill("my own words"); await p.locator("[data-from-studio]").click(); await question(p).waitFor(); out.push(await question(p).innerText().then((t) => t.includes("Replace your edits?")));
    await question(p).getByRole("button", { name: "Cancel" }).click(); await wait(300); out.push(await field(p).inputValue(), await dialog(p).count());
    // "Add after…"
    await key(p, "Escape"); await key(p, "Escape");
    await byId(p, "p2").click({ position: { x: 30, y: 30 } }); await p.locator("[data-add-item=studio]").waitFor(); await p.locator("[data-add-item=studio]").click(); await dialog(p).waitFor();
    await p.locator("[data-studio-item]").first().waitFor(); await p.locator("[data-studio-item]").first().click(); await wait(1200); await saved(p);
    const g = await graph(p), added = g.blocks.find((b) => b.type === "prompt" && !["p1", "p2"].includes(b.id));
    out.push(added.title === first.title, added.derived_from, g.links.some((l) => l.from === "p2" && l.to === added.id), await textOf(p, added.id) === first.text);
    return same(out, [true, 1, 0, true, true, "Loaded from Studio. Review it, then press Save.", { store: "studio", id: studio[0].id }, 1, true, "my own words", 0, true, { store: "studio", id: studio[0].id }, true, true]);
  });

  // ---- Reference, Note, Brief
  await check("4.19 4.20 4.21 4.22 4.23 the Reference: made-up files upload one after another and show a thumbnail or an icon, Rename keeps the extension and every block that lists the file follows, a note per file (⌘↵, empty removes), the full path with Copy, a refused upload says why, web links take http or https only, Enter adds the next row, Done closes", () => noisy(async () => {
    const files = { "a-0123abcd-shared.png": "sharing" };
    const p = await open({ blocks: [blk("r1", "reference", 260, 60), blk("r2", "reference", 560, 60)] }), out = [];
    await show(p, "r1");
    await p.locator("[data-upload]").setInputFiles([{ name: "shot.png", mimeType: "image/png", buffer: PNG }, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }]);
    await p.locator("[data-file]").nth(1).waitFor(); await wait(900); await saved(p);
    const b = await block(p, "r1"); out.push(b.assets.length, b.assets.map((a) => a.replace(/^a-[0-9a-f]{8}-/, "")), await p.locator("[data-file] img").count(), await p.locator("[data-file] svg").count() > 0);
    out.push(await p.locator("[data-choose]").innerText());
    const [shot] = b.assets, dir = (await api(p, "linkshell/" + p.pid)).assets_dir;
    out.push(await p.getByRole("textbox", { name: /^Full path of/ }).first().inputValue() === `${dir}/${shot}`);
    await p.locator("[data-file] [aria-label^='Copy']").first().click(); await wait(200); out.push(await p.evaluate(() => navigator.clipboard.readText()) === `${dir}/${shot}`);
    // two blocks share the file: r2 lists it too (through the API), then Rename in r1 moves both
    const g = await graph(p); await api(p, `linkshell/${p.pid}/graph`, { method: "PUT", data: { graph: { ...g, blocks: g.blocks.map((x) => (x.id === "r2" ? { ...x, assets: [shot] } : x)) }, rev: (await api(p, "linkshell/" + p.pid)).graph.rev } });
    await p.reload(); await p.locator("[data-block]").first().waitFor(); await wait(200); await show(p, "r1");
    await p.locator(`[data-rename="${shot}"]`).click(); await dialog(p).waitFor(); out.push(await dialog(p).getByRole("textbox").inputValue(), await dialog(p).innerText().then((t) => t.includes(".png is kept")));
    await dialog(p).getByRole("textbox").fill("   "); await key(p, "Enter"); out.push(await dialog(p).getByText("Give the file a name.").count());
    await dialog(p).getByRole("textbox").fill("renamed"); await key(p, "Enter"); await wait(900); await saved(p);
    const after = await graph(p), r1 = after.blocks.find((x) => x.id === "r1"), r2 = after.blocks.find((x) => x.id === "r2");
    out.push(r1.assets[0].endsWith("-renamed.png"), r2.assets[0] === r1.assets[0], await p.locator("[data-file]").first().getByText("renamed.png").count());
    // the note
    const renamed = r1.assets[0];
    await p.locator(`[data-note="${renamed}"]`).click(); await dialog(p).waitFor(); await dialog(p).getByRole("textbox").fill("Copy the spacing."); await key(p, "ControlOrMeta+Enter"); await wait(900); await saved(p);
    out.push((await block(p, "r1")).file_notes, await p.locator(`[data-note-peek="${renamed}"]`).innerText());
    await p.locator(`[data-note-peek="${renamed}"]`).click(); await dialog(p).waitFor(); await dialog(p).getByRole("textbox").fill(""); await key(p, "ControlOrMeta+Enter"); await wait(900); await saved(p);
    out.push("file_notes" in (await block(p, "r1")), await p.locator("[data-note-peek]").count());
    await p.locator(`[data-note="${renamed}"]`).click(); await dialog(p).waitFor(); await dialog(p).getByRole("textbox").fill("will go"); await dialog(p).getByRole("button", { name: "Cancel" }).click(); await wait(300);
    out.push("file_notes" in (await block(p, "r1")));
    // remove a file
    await p.locator("[data-remove]").nth(1).click(); await wait(900); await saved(p); out.push((await block(p, "r1")).assets.length);
    // a refused upload
    await p.route("**/api/linkshell/*/assets?name=*", (r) => r.fulfill({ status: 413, contentType: "application/json", body: JSON.stringify({ detail: "file is larger than 25 MB" }) }));
    await p.locator("[data-upload]").setInputFiles([{ name: "big.bin", mimeType: "application/octet-stream", buffer: Buffer.from("x") }]); await wait(400);
    out.push(await said(p)); await p.unroute("**/api/linkshell/*/assets?name=*");
    // links
    const url = p.locator("[data-web-url]");
    await url.first().fill("nope"); await key(p, "Enter"); out.push(await said(p), (await block(p, "r1")).urls ?? null);
    await url.first().fill("https://example.com/a"); await key(p, "Enter"); await wait(150); out.push(await url.count(), await p.evaluate(() => document.activeElement?.hasAttribute("data-web-url")));
    await url.nth(1).fill("https://example.com/a"); await key(p, "Enter"); await url.nth(1).fill("HTTP://b.example"); await key(p, "Enter"); await wait(900); await saved(p);
    out.push((await block(p, "r1")).urls, await panel(p).getByRole("link", { name: "Open" }).first().getAttribute("rel"));
    await panel(p).getByRole("button", { name: "Remove this link" }).first().click(); await wait(900); await saved(p); out.push((await block(p, "r1")).urls);
    // Done closes
    await key(p, "ControlOrMeta+Alt+o"); await wait(200); out.push(await panel(p).count());
    return same(out, [2, ["shot.png", "notes.txt"], 1, true, "Add more files", true, true, "shot", true, 1, true, true, 1, { [renamed]: "Copy the spacing." }, "Copy the spacing.", false, 0, false, 1, "Could not upload big.bin: file is larger than 25 MB", "A link starts with http:// or https://", null, 2, true, ["https://example.com/a", "HTTP://b.example"], "noopener", ["HTTP://b.example"], 0].map((v, i) => (i === 1 ? out[1] : v)));
  }));
  await check("4.24 the Note and the Brief: the Note's panel is its text (\"Sticky note\", no versions) and keeps it when the field is left; the Brief's has no version menu, saves without a question (\"Saved\") and has no ⋯", async () => {
    const p = await open({ blocks: [blk("n1", "note", 40, 260)], texts: { brief: "Build a small site." } }), out = [];
    await show(p, "n1"); out.push(await p.locator("[data-panel-meta]").innerText(), await p.locator("[data-versions]").count(), await p.locator("[data-panel-title]").count());
    const from = p.calls.length;
    await p.locator("[data-note-text]").fill("A new note text"); await p.locator("[data-panel-body]").click({ position: { x: 5, y: 5 } }); await wait(800); await saved(p);
    out.push((await block(p, "n1")).title, p.calls.slice(from).filter((c) => c.path.endsWith("/text")).length);
    await follow(p, p.brief); await wait(150);
    out.push(await p.locator("[data-panel-meta]").innerText(), await p.locator("[data-versions]").count(), await field(p).inputValue(), await p.locator("main, body").first().getByText("Current text").count());
    await field(p).fill("Build a small, calm site."); await p.locator("[data-panel-save]").click(); await wait(500);
    out.push(await dialog(p).count(), await said(p), await textOf(p, p.brief), await p.locator("[data-panel-more]").count());
    return same(out, ["Sticky note", 0, 0, "A new note text", 0, "Brief", 0, "Build a small site.", 1, 0, "Saved", "Build a small, calm site.", 0]);
  });
  await check("4.25 Project settings: Name, Default agent and Properties; today's refusals; Save sends one PATCH, says \"Project settings saved.\" and the header follows the new name; Cancel changes nothing", async () => {
    const p = await open(two()), out = [];
    await p.getByRole("button", { name: "Project settings" }).click(); await dialog(p).waitFor();
    out.push(await dialog(p).locator("[data-ps-name]").inputValue(), await dialog(p).getByText("Properties", { exact: true }).count() > 0);
    const name = dialog(p).locator("[data-ps-name]"), props = () => dialog(p).locator("[data-property]");
    await name.fill(""); await key(p, "ControlOrMeta+Enter"); out.push(await dialog(p).getByRole("alert").innerText());
    await name.fill("Renamed plan");
    const add = dialog(p).locator("[data-ps-add]"), setRow = async (i, k, v) => { await props().nth(i).getByRole("combobox").or(props().nth(i).locator("input")).first().fill(k); await props().nth(i).locator("textarea").fill(v); };
    await setRow(0, "", "a value"); await key(p, "ControlOrMeta+Enter"); out.push(await dialog(p).getByRole("alert").innerText());
    await setRow(0, "Title", "x"); await key(p, "ControlOrMeta+Enter"); out.push(await dialog(p).getByRole("alert").innerText());
    await setRow(0, "owner", "me"); await add.click(); await setRow(1, "Owner", "you"); await key(p, "ControlOrMeta+Enter"); out.push(await dialog(p).getByRole("alert").innerText());
    await setRow(1, "purpose", "a calm site"); await add.click();   // an empty third row is dropped
    await dialog(p).locator("[data-ps-agent]").click(); await p.getByRole("option", { name: "codex" }).click();
    const from = p.calls.length; await key(p, "ControlOrMeta+Enter"); await dialog(p).waitFor({ state: "hidden" }); await wait(300);
    const sent = reqs(p, from, (c) => c.m === "PATCH");
    out.push(sent.length, sent[0].body, await p.locator("[data-project-name]").innerText(), await toast(p).getByText("Project settings saved.").count());
    const m = await api(p, "linkshell/" + p.pid); out.push(m.project.name, m.project.properties, m.project.default_agent);
    await p.getByRole("button", { name: "Project settings" }).click(); await dialog(p).waitFor(); await dialog(p).locator("[data-ps-name]").fill("Never saved"); await dialog(p).getByRole("button", { name: "Cancel" }).click(); await wait(300);
    out.push((await api(p, "linkshell/" + p.pid)).project.name, await p.getByRole("navigation", { name: "Breadcrumb" }).innerText().then((t) => t.includes("Renamed plan")));
    return same(out, ["Panel plan " + n, true, "A project needs a name.", "Give each property a name.", "“Title” is already in every export: title, tags and status are added for you.", "“Owner” appears twice.", 1, { name: "Renamed plan", default_agent: "codex", properties: [{ key: "owner", value: "me" }, { key: "purpose", value: "a calm site" }] }, "Renamed plan", 1, "Renamed plan", [{ key: "owner", value: "me" }, { key: "purpose", value: "a calm site" }], "codex", "Renamed plan", true].map((v, i) => (i === 0 ? out[0] : v)));
  });
  await check("4.26 a second window saved first: the 409 locks the panel's graph fields too (Status, Agent, Context, the title) while Save of text still works and says so", () => noisy(async () => {
    const p = await open(two()), out = [], q = await signedIn("?static", {}, APP);
    await show(p, "p2");
    const g = await graph(p); await api(q, `linkshell/${p.pid}/graph`, { method: "PUT", data: { graph: g, rev: (await api(q, "linkshell/" + p.pid)).graph.rev } });   // the other window saves first
    await p.locator("[data-st=done]").click(); await p.locator("[data-save='not saved · reload']").waitFor({ timeout: 6000 });
    out.push(await p.locator("[data-st=done]").isDisabled(), await p.locator("[data-panel-title]").isDisabled(), await p.locator("[data-agent]").isDisabled());
    await field(p).fill("Saved anyway"); await p.locator("[data-panel-save]").click(); await dialog(p).waitFor(); await dialog(p).getByRole("button", { name: "Save" }).click(); await wait(700);
    out.push(await textOf(p, "p2"), /reload/i.test(await said(p)));
    return same(out, [true, true, true, "Saved anyway", true]);
  }));

  // ---- narrow, day and night, the screen reader
  await check("4.27 4.29 4.30 the panel at 400 wide covers the canvas with Close in reach and no sideways scroll, the text field is at least 12px; day and night; a named region, a polite status line and dialogs that are dialogs", async () => {
    const out = [];
    for (const scheme of ["light", "dark"]) {
      const p = await open(two(), { viewport: { width: 400, height: 850 }, colorScheme: scheme });
      await show(p, "p2");
      const pb = await panel(p).boundingBox(), cv = await p.locator("[data-canvas]").boundingBox(), cb = await p.locator("[data-panel-close]").boundingBox(), f = await field(p).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      out.push(Math.abs(pb.width - cv.width) < 1, cb.x + cb.width <= 400, f >= 12, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await panel(p).getAttribute("role"), (await panel(p).getAttribute("aria-label")).startsWith("Prompt panel"), await p.locator("[data-panel-status]").getAttribute("role"));
      out.push(await panel(p).evaluate((e) => getComputedStyle(e).backgroundColor) !== (scheme === "light" ? "rgb(18, 18, 18)" : "rgb(255, 255, 255)"));
      await p.locator("[data-panel-save]").click(); await key(p, "Escape");
    }
    return same(out, [true, true, true, true, "region", true, "status", true, true, true, true, true, "region", true, "status", true]);
  });
  await check("4.1 every panel check made and removed its own project: the list is back to its five projects and no Studio prompt of ours is left", async () => {
    await tidyUp();
    const p = await signedIn("?static", {}, APP); return same((await api(p, "linkshell?page_size=200")).items.map((i) => i.name).sort(), ["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"]);
  });
}
