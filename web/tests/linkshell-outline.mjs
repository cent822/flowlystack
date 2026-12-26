// Linkshell, stage 9 step 6: the Outline (lines 6.1 to 6.20 of react-stage9-step6-brief.md; L9-R15 is its repair). Loaded by library.mjs after the Follow checks, on that file's throwaway server. The real build.
// Every check makes its own throwaway project through the API ("Outline plan N") and removes it again (Trash row too), so the projects of the earlier checks keep their counts.
// What the pure functions do is checked in node by tests/linkshell-outline-pure.mjs.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check as realCheck, noisy, same, signedIn } from "./setup.mjs";

const only = process.env.OUTLINE_ONLY;   // a name part: runs only the checks whose names hold it (for working on one)
const check = (name, run) => (only && !name.includes(only) ? undefined : realCheck(name, run));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function linkshellOutlineChecks({ APP }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: type === "prompt" ? "todo" : undefined, ...(type === "prompt" ? { agent: "claude" } : {}), ...more });
  const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });
  let n = 0;
  const make = async (p, { blocks = [], frames = [], links = [], texts = {}, view = { x: 60, y: 60, k: 1 } } = {}) => {
    const d = await api(p, "linkshell", { method: "POST", data: { name: "Outline plan " + ++n } }), brief = { ...d.graph.blocks[0], x: 40, y: 40, w: 160, h: 70, frame: "" };
    await api(p, `linkshell/${d.project.id}/graph`, { method: "PUT", data: { graph: { blocks: [brief, ...blocks], frames, links, viewport: view }, rev: d.graph.rev } });
    for (const [bid, text] of Object.entries(texts)) await api(p, `linkshell/${d.project.id}/blocks/${bid === "brief" ? brief.id : bid}/text`, { method: "PUT", data: { text, message: "" } });
    return { id: d.project.id, brief: brief.id, briefTitle: brief.title };
  };
  const ids = [];
  /** A new plan's Outline (or `tail`: "" for the canvas) in a new window. `calls` holds every write the page sends (method, path after linkshell/<id>, body), in order. */
  const open = async (plan = {}, options = {}, tail = "/outline") => {
    const p = await signedIn("?static", { permissions: ["clipboard-read", "clipboard-write"], ...options }, APP), made = await make(p, plan), calls = [], outside = [];
    ids.push(made.id);
    p.on("request", (r) => { if (!r.url().startsWith(APP)) outside.push(r.url()); if (r.method() !== "GET" && r.url().includes("/api/linkshell/")) calls.push({ m: r.method(), path: r.url().split(`/api/linkshell/${made.id}`)[1] ?? r.url(), body: (() => { try { return r.postDataJSON(); } catch { return "(a file)"; } })() }); });
    await p.goto(APP + "#/linkshell/" + made.id + tail); await p.locator(tail ? "[data-outline]" : "[data-block]").first().waitFor(); await wait(250);
    Object.assign(p, { pid: made.id, brief: made.brief, calls, outside, made });
    return p;
  };
  const graph = async (p) => (await api(p, "linkshell/" + p.pid)).graph;
  const block = async (p, id) => (await graph(p)).blocks.find((b) => b.id === id);
  const saved = (p) => p.locator("[data-save=saved]").waitFor();
  const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const question = (p) => p.getByRole("alertdialog");
  const row = (p, id) => p.locator(`[data-outline] [data-row="${id}"]`);
  const field = (p, id) => row(p, id).locator("input[data-title]");
  /** The list as "depth title" lines: the Brief 0, a step in a phase 1, what hangs under a step 2. */
  const lines = (p) => p.locator("[data-outline] [data-row], [data-outline] [data-none]").evaluateAll((els) => els.map((e) => e.hasAttribute("data-none") ? "No phase" : `${Math.round((parseFloat(getComputedStyle(e).paddingInlineStart) - 8) / 20)}${e.hasAttribute("data-phase") ? "#" : " "}${e.querySelector("input").value}`));
  const key = async (p, k) => { await p.keyboard.press(k); await wait(80); };
  const active = (p) => p.evaluate(() => (document.activeElement?.tagName === "INPUT" ? document.activeElement.value : document.activeElement?.tagName ?? ""));
  const tidyUp = async () => { const p = await signedIn("?static", {}, APP); for (const id of ids.splice(0)) await gone(p, id); };
  const P = (id, x, y, more = {}) => blk(id, "prompt", x, y, more);
  /** Four prompts in two phases and a loose one, a Spec and a Reference attached to the second (the Reference to the third too), a Note; the Brief is not done. */
  const recipe = (view) => ({
    frames: [{ id: "f1", title: "Phase 1 · Plan", x: 220, y: 10, w: 620, h: 220 }, { id: "f2", title: "Phase 2 · Screens", x: 840, y: 10, w: 300, h: 220 }],
    blocks: [P("p1", 260, 60, { title: "Plan", frame: "f1" }), P("p2", 560, 60, { title: "Sketch", frame: "f1" }), P("p3", 860, 60, { title: "Screens", frame: "f2" }), P("p4", 1160, 60, { title: "Ship" }),
      blk("s1", "spec", 560, 300, { title: "Style spec" }), blk("r1", "reference", 860, 300, { title: "Mood board", urls: ["https://example.test/mood"] }), blk("n1", "note", 40, 300, { title: "Remember the fonts" })],
    links: [lnk("l0", "brief", "p1"), lnk("l1", "p1", "p2"), lnk("l2", "p2", "p3"), lnk("l3", "p3", "p4"), lnk("l4", "s1", "p2"), lnk("l5", "r1", "p2"), lnk("l6", "r1", "p3")],
    texts: { p1: "Plan the recipe app first.", p2: "Sketch the screens.", p3: "Build the screens.", s1: "The spec says: no gradients." },
    ...(view ? { view } : {}),
  });
  const go = async (plan, options, tail) => {   // the Brief's id is only known after the project is made: its link is added then
    const q = await open({ ...plan, links: (plan.links ?? []).filter((l) => l.from !== "brief") }, options, "");
    const g = await graph(q); if (g.blocks.some((b) => b.id === "p1")) await api(q, `linkshell/${q.pid}/graph`, { method: "PUT", data: { graph: { ...g, links: [...g.links, lnk("l0", q.brief, "p1")] }, rev: g.rev } });
    await q.goto(APP + "#/linkshell/" + q.pid + (tail ?? "/outline")); await q.reload(); await q.locator(tail === "" ? "[data-block]" : "[data-outline]").first().waitFor(); await wait(250);
    q.calls.length = 0;
    return q;
  };
  const RECIPE_LINES = ["0 Brief", "0#Phase 1 · Plan", "1 Plan", "1 Sketch", "2 Style spec", "2 Mood board", "0#Phase 2 · Screens", "1 Screens", "No phase", "1 Ship", "1 Remember the fonts"];

  await check("the pure functions (node only): web/tests/linkshell-outline-pure.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/linkshell-outline-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all ok\s*$/.test(r.stdout), true) === true || r.stdout.slice(-400);
  });

  // ---- 6.1 to 6.3: opening and the rows
  await check("6.1 6.2 6.3 the Outline opens: the header stays, the Brief, each phase with its steps, a Spec and a Reference under the Prompt they feed, \"No phase\" last; a dot, a chip and \"+N more\"; opening writes nothing", async () => {
    const p = await go(recipe()), out = [];
    out.push(await p.getByRole("heading", { level: 1 }).innerText(), await p.getByRole("navigation", { name: "View" }).locator("[aria-current=page]").innerText(), await lines(p));
    out.push(await p.locator("[data-outline] [data-row] [data-act=status]").evaluateAll((els) => els.map((e) => e.dataset.status)));
    out.push(await row(p, "p2").locator("span").filter({ hasText: /^claude$/ }).count(), await row(p, "s1").locator("span").filter({ hasText: /^spec$/ }).count(), await row(p, "r1").locator("[data-also]").innerText(), await row(p, "s1").locator("[data-also]").count(), await row(p, p.brief).locator("span").filter({ hasText: /^brief$/ }).count());
    out.push(await p.locator('[data-row][data-phase] [data-count]').allInnerTexts(), await p.getByRole("list", { name: "Outline" }).count(), await row(p, "p2").getAttribute("aria-label"), await row(p, "f1").getAttribute("aria-label"), p.calls.length);
    out.push(await row(p, p.brief).locator("[data-act=delete]").count(), await row(p, "p1").locator("[data-act=delete]").count(), await row(p, "p1").locator("[data-act=open]").count(), await row(p, "f1").locator("[data-act=addin]").count(), await row(p, "f1").locator("[data-act=delphase]").count());
    return same(out, ["Outline plan " + n, "Outline", RECIPE_LINES, ["todo", "todo", "todo", "todo", "todo"], 1, 1, "+1 more", 0, 1, ["0/2", "0/1"], 1, "Prompt: Sketch, To do", "Phase: Phase 1 · Plan, 0 of 2 done", 0, 0, 1, 1, 1, 1]);
  });
  await check("6.1 a plan with no phase has no \"No phase\" heading and no indent; a plan that is only the Brief shows \"No prompts yet\" with Add a prompt, which adds the first one and puts the cursor in its title", async () => {
    const p = await go({ blocks: [P("p1", 260, 60, { title: "Alone" }), P("p2", 560, 60, { title: "Also alone" })], links: [lnk("l1", "p1", "p2")] }), out = [];
    out.push(await lines(p));
    const e = await go({}); out.push(await lines(e), await e.locator("[data-empty] p").innerText(), await e.getByRole("button", { name: "Clear plan" }).isDisabled());
    await e.getByRole("button", { name: "Add a prompt" }).click(); await e.locator("[data-outline] [data-row] input").nth(1).waitFor(); await wait(200);
    out.push(await lines(e), await e.locator("[data-empty]").count(), await e.evaluate(() => [document.activeElement.value, document.activeElement.selectionStart, document.activeElement.selectionEnd]), await e.getByRole("button", { name: "Clear plan" }).isDisabled());
    return same(out, [["0 Brief", "0 Alone", "0 Also alone"], ["0 Brief"], "No prompts yet. Add the first one, then press Ctrl+Enter in a title to add the next.", true, ["0 Brief", "0 New prompt"], 0, ["New prompt", 0, 10], false]);
  });
  await check("6.14 L9-R15 a Spec linked from its Prompt (the wrong way round) sits under that Prompt, and Copy puts it with the Prompt: what the Outline shows under a Prompt is what Copy sends", async () => {
    const plan = recipe(); plan.blocks.push(blk("s2", "spec", 560, 400, { title: "Wrong way spec" })); plan.links.push(lnk("l7", "p2", "s2")); plan.texts.s2 = "wrong way text";
    const p = await go(plan), out = [], copy = (await api(p, `linkshell/${p.pid}/blocks/p2/copy`)).text;
    out.push(await lines(p), copy.includes("wrong way text"), copy.includes("no gradients"));
    return same(out, [["0 Brief", "0#Phase 1 · Plan", "1 Plan", "1 Sketch", "2 Style spec", "2 Mood board", "2 Wrong way spec", "0#Phase 2 · Screens", "1 Screens", "No phase", "1 Ship", "1 Remember the fonts"], true, true]);
  });

  // ---- 6.4 6.5: typing a title, the keys
  await check("6.4 Q-B a title is saved when it is finished (Enter, leaving the field, or about 350 ms after the last key): one graph save for several keys, only `title` changes, an empty title is never stored; one Undo on the canvas takes it back", async () => {
    const p = await go(recipe()), before = await graph(p), out = [];
    await field(p, "p2").click(); await field(p, "p2").fill(""); await field(p, "p2").pressSequentially("Draft the screens", { delay: 25 }); await key(p, "Enter"); await saved(p); await wait(100);
    const g = await graph(p), puts = p.calls.filter((c) => c.m === "PUT" && c.path === "/graph");
    out.push(puts.length, g.blocks.find((b) => b.id === "p2").title, JSON.stringify({ ...g, rev: 0, blocks: g.blocks.map((b) => (b.id === "p2" ? { ...b, title: "" } : b)) }) === JSON.stringify({ ...before, rev: 0, blocks: before.blocks.map((b) => (b.id === "p2" ? { ...b, title: "" } : b)) }));
    await field(p, "p3").click(); await field(p, "p3").fill("Wait for it"); await wait(900); await saved(p); out.push((await block(p, "p3")).title, await field(p, "p3").evaluate((e) => document.activeElement === e));   // 350 ms after the last key, the field still has the focus
    await field(p, "p1").click(); await field(p, "p1").fill("   "); await field(p, "p4").click(); await wait(700); out.push(await field(p, "p1").inputValue(), (await block(p, "p1")).title);
    await field(p, "f1").click(); await field(p, "f1").fill("Phase one"); await key(p, "Enter"); await saved(p); out.push((await graph(p)).frames.find((f) => f.id === "f1").title);
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-block]").first().waitFor();
    await p.locator("[data-undo]").click(); await wait(150); await saved(p); out.push((await graph(p)).frames.find((f) => f.id === "f1").title);
    await p.locator("[data-undo]").click(); await wait(150); await saved(p); out.push((await block(p, "p3")).title);
    return same(out, [1, "Draft the screens", true, "Wait for it", true, "Plan", "Plan", "Phase one", "Phase 1 · Plan", "Screens"]);
  });
  await check("6.5 the keys in a title: Enter finishes (no field has the focus), ↑ and ↓ move between rows and carry on from the row that had the focus, Esc leaves the field, Backspace on an empty title deletes the row and moves up, Ctrl+Enter adds a prompt below with its title selected", async () => {
    const p = await go(recipe()), out = [];
    await field(p, "p2").click(); out.push(await active(p)); await key(p, "ArrowUp"); out.push(await active(p)); await key(p, "ArrowDown"); await key(p, "ArrowDown"); out.push(await active(p));
    await key(p, "Enter"); out.push(await active(p)); await key(p, "ArrowDown"); out.push(await active(p)); await key(p, "Escape"); out.push(await active(p));
    await key(p, "ArrowUp"); out.push(await active(p));
    await field(p, "p1").click(); await key(p, "ControlOrMeta+Enter"); await wait(200);
    out.push(await active(p), await p.evaluate(() => [document.activeElement.selectionStart, document.activeElement.selectionEnd, document.activeElement.value.length]));
    await p.keyboard.type("Fresh step"); await key(p, "Enter"); await saved(p);
    const g = await graph(p), fresh = g.blocks.find((b) => b.title === "Fresh step");
    out.push(await lines(p), g.links.some((l) => l.from === "p1" && l.to === fresh.id), g.links.some((l) => l.from === fresh.id && l.to === "p2"), g.links.some((l) => l.from === "p1" && l.to === "p2"), fresh.frame, fresh.agent, fresh.status);
    await field(p, fresh.id).click(); await field(p, fresh.id).fill(""); await key(p, "Backspace"); await saved(p);
    out.push((await graph(p)).blocks.some((b) => b.id === fresh.id), await active(p), await toast(p).innerText().then((t) => t.split("\n")[0]));
    return same(out, ["Sketch", "Plan", "Style spec", "BODY", "Mood board", "BODY", "Style spec", "New prompt", [0, 10, 10], ["0 Brief", "0#Phase 1 · Plan", "1 Plan", "1 Fresh step", "1 Sketch", "2 Style spec", "2 Mood board", "0#Phase 2 · Screens", "1 Screens", "No phase", "1 Ship", "1 Remember the fonts"], true, true, false, "f1", "claude", "todo", false, "Plan", "Block removed"]);
  });

  // ---- 6.6: the add bar
  await check("6.6 the add bar: Prompt goes after the row that had the focus last, Spec lands under its Prompt, Note and Phase; each new title is selected for typing; a new block sits in its phase on the canvas", async () => {
    const p = await go(recipe()), out = [];
    await field(p, "p2").click(); await p.getByRole("button", { name: "Prompt", exact: true }).click(); await wait(200); out.push(await active(p));
    await p.keyboard.type("After sketch"); await key(p, "Enter");
    await field(p, "p3").click(); await p.getByRole("button", { name: "Spec", exact: true }).click(); await wait(200); await p.keyboard.type("Screen spec"); await key(p, "Enter");
    await field(p, "p4").click(); await p.getByRole("button", { name: "Note", exact: true }).click(); await wait(200); out.push(await active(p)); await key(p, "Escape");
    await p.getByRole("button", { name: "Phase", exact: true }).click(); await wait(200); out.push(await active(p)); await p.keyboard.type("Phase 3"); await key(p, "Enter"); await saved(p);
    const g = await graph(p), at = (t) => g.blocks.find((b) => b.title === t);
    out.push(await lines(p), at("After sketch").frame, at("Screen spec").frame, g.links.some((l) => l.from === at("Screen spec").id && l.to === "p3"), g.frames.length, g.frames[2].title, g.frames[2].y > 300, at("After sketch").y > (g.blocks.find((b) => b.id === "p2").y), await p.locator("[data-outline-said]").innerText());
    return same(out, ["New prompt", "New note", "New phase", ["0 Brief", "0#Phase 1 · Plan", "1 Plan", "1 Sketch", "2 Style spec", "2 Mood board", "1 After sketch", "0#Phase 2 · Screens", "1 Screens", "2 Screen spec", "0#Phase 3", "No phase", "1 Ship", "1 Remember the fonts", "1 New note"], "f1", "f2", true, 3, "Phase 3", true, true, "Phase added"]);
  });

  // ---- 6.11: indent and outdent
  await check("6.11 L9-R16 Tab moves a loose step into the phase above it (the last phase of the list, as today) and places it under that phase's blocks; Shift+Tab takes it out; the refusals are today's words", async () => {
    const p = await go(recipe()), out = [];
    await field(p, "p4").click(); await key(p, "Tab"); await saved(p); let g = await graph(p), b4 = g.blocks.find((b) => b.id === "p4");
    out.push(b4.frame, b4.y > g.blocks.find((b) => b.id === "p3").y, await lines(p), await active(p));
    await key(p, "Tab"); out.push(await toast(p).innerText().then((t) => t.split("\n")[0]));
    await key(p, "Shift+Tab"); await saved(p); g = await graph(p); b4 = g.blocks.find((b) => b.id === "p4"); out.push(b4.frame, b4.x, await lines(p));
    await field(p, "s1").click(); await key(p, "Tab"); out.push(await toast(p).innerText().then((t) => t.split("\n")[0]));
    const q = await go({ blocks: [P("p1", 260, 60, { title: "Alone" })], links: [] }); await field(q, "p1").click(); await key(q, "Tab"); out.push(await toast(q).innerText().then((t) => t.split("\n")[0]), await field(q, "f1").count());
    await field(p, "f1").click(); await key(p, "Tab"); out.push(await active(p) !== "Phase 1 · Plan");   // a phase heading is not indented: Tab leaves the field as usual
    return same(out, ["f2", true, ["0 Brief", "0#Phase 1 · Plan", "1 Plan", "1 Sketch", "2 Style spec", "2 Mood board", "0#Phase 2 · Screens", "1 Screens", "1 Ship", "No phase", "1 Remember the fonts"], "Ship", "Already in a phase. Shift+Tab takes it out.", "", 30, RECIPE_LINES, "Specs and References sit under the prompt they feed.", "Add a phase first (the Phase button).", 0, true]);
  });

  // ---- 6.8 6.9: choosing rows, Delete
  await check("6.8 6.9 choosing rows: Cmd/Ctrl+click picks one, Shift+click a range, the bar says \"N selected\", the Brief is never picked, Esc clears; Delete removes the picked rows as one step with one Undo toast", async () => {
    const p = await go(recipe()), out = [], bar = async () => ((await p.locator("[data-picked-count]").count()) ? p.locator("[data-picked-count]").innerText() : "none");
    await row(p, p.brief).click({ modifiers: ["ControlOrMeta"], position: { x: 120, y: 10 } }); out.push(await bar());
    await row(p, "p2").click({ modifiers: ["ControlOrMeta"], position: { x: 120, y: 10 } }); out.push(await bar(), await row(p, "p2").getAttribute("data-picked") !== null);
    await row(p, "p3").click({ modifiers: ["Shift"], position: { x: 120, y: 10 } }); out.push(await bar());
    await key(p, "ArrowDown"); out.push(await bar(), await p.locator("[data-row][data-picked]").evaluateAll((els) => els.map((e) => e.dataset.row)));
    await key(p, "Escape"); out.push(await bar());
    await row(p, "p2").click({ modifiers: ["ControlOrMeta"], position: { x: 120, y: 10 } }); await row(p, "p3").click({ modifiers: ["Shift"], position: { x: 120, y: 10 } });
    await key(p, "Delete"); await saved(p); const g = await graph(p);
    out.push(g.blocks.map((b) => b.id), await toast(p).innerText().then((t) => t.split("\n")[0]), await bar());
    await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(200); await saved(p); out.push((await graph(p)).blocks.length, await lines(p));
    return same(out, ["none", "1 selected", true, "4 selected", "1 selected", ["p4"], "none", [p.brief, "p1", "p4", "n1"], "4 blocks removed", "none", 8, RECIPE_LINES]);
  });
  await check("6.9 Q-F Delete on a row: one Undo toast brings the block back; the Brief has no Delete; a phase is removed with its blocks staying, with an Undo toast; Delete on a block with text not saved in the panel asks first (L9-R11)", async () => {
    const p = await go(recipe()), out = [];
    await row(p, "p4").locator("[data-act=delete]").click(); await saved(p); out.push((await graph(p)).blocks.some((b) => b.id === "p4"), await toast(p).innerText().then((t) => t.split("\n")[0]), await active(p));
    await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(200); await saved(p); out.push((await graph(p)).blocks.some((b) => b.id === "p4"));
    await row(p, "f1").locator("[data-act=delphase]").click(); await saved(p); let g = await graph(p);
    out.push(g.frames.map((f) => f.id), g.blocks.find((b) => b.id === "p1").frame, await toast(p).innerText().then((t) => t.split("\n")[0]), (await lines(p)).slice(0, 4));
    await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(200); await saved(p); out.push((await graph(p)).frames.length);
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-block]").first().waitFor();
    await p.locator('[data-block="p4"] [data-more]').click(); await p.locator("[data-card-item=edit]").click(); await p.locator("[data-panel]").waitFor(); await p.locator("[data-text]").fill("not saved"); await wait(150);
    await p.getByRole("link", { name: "Outline", exact: true }).click(); await p.locator("[data-outline]").waitFor(); await row(p, "p4").locator("[data-act=delete]").click(); await question(p).waitFor();
    out.push(await question(p).innerText().then((t) => t.includes("This block has text that is not saved. Remove it anyway?")));
    await question(p).getByRole("button", { name: "Cancel" }).click(); await wait(300); out.push(await row(p, "p4").count());
    await row(p, "p4").locator("[data-act=delete]").click(); await question(p).getByRole("button", { name: "Remove" }).click(); await wait(300); await saved(p); out.push(await row(p, "p4").count());
    return same(out, [false, "Block removed", "Screens", true, ["f2"], "", "Phase removed", ["0 Brief", "0#Phase 2 · Screens", "1 Screens", "No phase"], 2, true, 1, 0]);
  });

  // ---- 6.10: Clear plan
  await check("6.10 Q-G Clear plan asks \"Clear the whole plan?\" and says what goes; Cancel keeps everything; Clear leaves only the Brief, saved; one Undo brings it all back; it is off when only the Brief is left", async () => {
    const p = await go(recipe()), out = [];
    await p.getByRole("button", { name: "Clear plan" }).click(); await question(p).waitFor();
    out.push(await question(p).innerText().then((t) => t.replace(/\s+/g, " ")));
    await question(p).getByRole("button", { name: "Cancel" }).click(); await wait(300); out.push((await graph(p)).blocks.length);
    await p.getByRole("button", { name: "Clear plan" }).click(); await question(p).getByRole("button", { name: "Clear plan" }).click(); await saved(p); await wait(200);
    const g = await graph(p); out.push(g.blocks.map((b) => b.id), g.frames.length, g.links.length, await lines(p), await p.getByRole("button", { name: "Clear plan" }).isDisabled(), await toast(p).innerText().then((t) => t.split("\n")[0]));
    await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(200); await saved(p); const h = await graph(p); out.push(h.blocks.length, h.frames.length, h.links.length, await lines(p));
    return same(out, ["Clear the whole plan? This removes 7 blocks and 2 phases and every link, here and on the canvas. The Brief stays. You can Undo it right after. Cancel Clear plan", 8, [p.brief], 0, 0, ["0 Brief"], true, "Plan cleared (7 blocks, 2 phases)", 8, 2, 7, RECIPE_LINES]);
  });

  // ---- 6.12 6.13: Open on the canvas, behind the view
  await check("6.12 6.13 Open on the canvas goes to the canvas with that block chosen and in view; a change made on the canvas or Undone shows in the Outline; a dot click makes a Prompt Done and To do, in the same dots as Follow", async () => {
    const plan = recipe(); plan.blocks = plan.blocks.map((b) => (b.id === "p4" ? { ...b, x: 3600 } : b));
    const p = await go(plan), out = [];
    await row(p, "p1").locator("[data-act=status]").click(); await saved(p); out.push((await graph(p)).blocks.find((b) => b.id === "p1").status, await row(p, "p1").locator("[data-act=status]").getAttribute("data-status"), await row(p, "p2").locator("[data-act=status]").getAttribute("data-status"), await p.locator("[data-meta]").innerText());
    await row(p, "p1").locator("[data-act=status]").click(); await saved(p); out.push((await graph(p)).blocks.find((b) => b.id === "p1").status);
    await row(p, "p4").locator("[data-act=open]").click(); await p.locator('[data-block="p4"][data-selected]').waitFor(); await wait(250);
    out.push((await p.evaluate(() => location.hash)) === "#/linkshell/" + p.pid, await p.locator('[data-block="p4"]').evaluate((e) => { const r = e.getBoundingClientRect(), s = document.querySelector("[data-stage]").getBoundingClientRect(); return r.left >= s.left && r.right <= s.right; }));
    await p.locator('[data-block="p4"] [data-status-btn]').click(); await wait(150);
    await p.getByRole("link", { name: "Outline", exact: true }).click(); await p.locator("[data-outline]").waitFor(); out.push(await row(p, "p4").locator("[data-act=status]").getAttribute("data-status"), await row(p, "p3").locator("[data-act=status]").getAttribute("data-status"));
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-undo]").click(); await wait(150); await p.getByRole("link", { name: "Outline", exact: true }).click(); await p.locator("[data-outline]").waitFor();
    out.push(await row(p, "p4").locator("[data-act=status]").getAttribute("data-status"));
    return same(out, ["done", "done", "ready", "· 8 blocks · 1 / 4 done · saved", "todo", true, true, "done", "todo", "todo"]);
  });

  // ---- 6.16 6.17 6.18 6.19 6.20: locked, narrow, day and night, export, nothing sent
  await check("6.16 a second window saved first: every edit is disabled and the page says why; Open on the canvas still works; a typed key changes nothing", () => noisy(async () => {
    const p = await go(recipe()), q = await signedIn("?static", {}, APP), out = [];
    const g = await graph(p); await api(q, `linkshell/${p.pid}/graph`, { method: "PUT", data: { graph: g, rev: g.rev } });   // the other window saves first
    await row(p, "p1").locator("[data-act=status]").click(); await p.locator("[data-save='not saved · reload']").waitFor({ timeout: 6000 });
    out.push(await p.locator("[data-outline-locked]").innerText(), await p.locator("[data-add]").evaluateAll((els) => els.every((e) => e.disabled)), await p.getByRole("button", { name: "Clear plan" }).isDisabled(), await field(p, "p1").evaluate((e) => e.readOnly), await row(p, "p1").locator("[data-act=delete]").isDisabled(), await row(p, "p1").locator("[data-act=status]").isDisabled(), await row(p, "p1").locator("[data-act=open]").isDisabled());
    await field(p, "p1").click(); await p.keyboard.type("xyz"); await key(p, "Tab"); out.push(await field(p, "p1").inputValue(), await p.locator("[data-slot=toast-popup]").count() >= 1);
    return same(out, ["This project changed in another tab or window. Reload this page to keep working. Nothing here can be changed until then.", true, true, true, true, true, false, "Plan", true]);
  }));
  await check("6.17 6.18 the Outline at 1180 x 560 and 400 x 850, day and night: nothing scrolls sideways, the add bar and every row button are on screen, the title field is readable, text is at least 12px, the list and its rows are named, the theme changes colours without a redraw", async () => {
    const out = [];
    for (const [width, height] of [[1180, 560], [400, 850]]) for (const scheme of ["light", "dark"]) {
      const p = await go(recipe(), { viewport: { width, height }, colorScheme: scheme }), tag = await row(p, "p2").evaluate((e) => (e.__mark = 7));
      const r = await p.evaluate(() => {
        const inView = (e) => { const b = e.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1; };
        const small = [...document.querySelector("[data-outline]").querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest(".sr-only")).length;
        return { wide: document.documentElement.scrollWidth <= innerWidth, bar: [...document.querySelectorAll("[data-outline-bar] button")].every(inView), btns: [...document.querySelectorAll("[data-outline] [data-row] button")].every(inView), title: document.querySelector('[data-row="p2"] input').getBoundingClientRect().width, small,
          bg: getComputedStyle(document.querySelector("[data-outline-bar]")).backgroundColor };
      });
      out.push([width, scheme, r.wide, r.bar, r.btns, r.title >= 100, r.small, r.bg !== (scheme === "light" ? "rgb(25, 27, 28)" : "rgb(246, 247, 247)")]);
      if (width === 1180 && scheme === "light") { await p.emulateMedia({ colorScheme: "dark" }); await wait(200); out.push(await row(p, "p2").evaluate((e) => e.__mark), await p.locator("[data-outline-bar]").evaluate((e) => getComputedStyle(e).backgroundColor !== "rgb(255, 255, 255)")); }
    }
    return same(out, [[1180, "light", true, true, true, true, 0, true], 7, true, [1180, "dark", true, true, true, true, 0, true], [400, "light", true, true, true, true, 0, true], [400, "dark", true, true, true, true, 0, true]]);
  });
  await check("6.19 Export from the Outline's header: the three downloads, named by the server", async () => {
    const p = await go(recipe()), out = [];
    for (const name of ["Export Markdown", "Export JSON", "Export to share (zip)"]) { await p.getByRole("button", { name: "Export" }).click(); const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("menuitem", { name }).click()]); out.push(d.suggestedFilename().replace(p.pid, "ID")); }
    return same(out.map((x) => /\.(md|json|zip)$/.test(x)), [true, true, true]);
  });
  await check("6.20 nothing is sent anywhere: no request leaves the app, the only writes are the graph and the viewport, and a title with markup is shown as text", async () => {
    const p = await go(recipe({ x: 10, y: 10, k: 1 })), out = [];
    await field(p, "p1").click(); await field(p, "p1").fill("<b>bold?</b>"); await key(p, "Enter"); await saved(p);
    out.push([...new Set(p.calls.map((c) => c.m + " " + c.path))], await field(p, "p1").inputValue(), await p.locator("[data-outline] b").count(), p.outside);
    return same(out, [["PUT /graph"], "<b>bold?</b>", 0, []]);
  });

  await check("6 every Outline check made and removed its own project: the list is back to its five projects", async () => {
    await tidyUp();
    const p = await signedIn("?static", {}, APP); return same((await api(p, "linkshell?page_size=200")).items.map((i) => i.name).sort(), ["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"]);
  });
}
