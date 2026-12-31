// Linkshell, stage 9 step 5: Follow and Copy (lines 5.1 to 5.20 of react-stage9-step5-brief.md; L9-R13 and L9-R14 are its repairs). Loaded by library.mjs after the panel checks, on that file's throwaway
// server. The real build. Every check makes its own throwaway project through the API ("Follow plan N") and removes it again (Trash row too), so the projects of the earlier checks keep their counts.
// What the pure functions do is checked in node by tests/linkshell-follow-pure.mjs.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check as realCheck, noisy, same, signedIn } from "./setup.mjs";

const only = process.env.FOLLOW_ONLY;   // a name part: runs only the checks whose names hold it (for working on one)
const check = (name, run) => (only && !name.includes(only) ? undefined : realCheck(name, run));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function linkshellFollowChecks({ APP }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: type === "prompt" ? "todo" : undefined, ...(type === "prompt" ? { agent: "claude" } : {}), ...more });
  const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });
  let n = 0;
  const make = async (p, { blocks = [], frames = [], links = [], texts = {}, view = { x: 60, y: 60, k: 1 } } = {}) => {
    const d = await api(p, "linkshell", { method: "POST", data: { name: "Follow plan " + ++n } }), brief = { ...d.graph.blocks[0], x: 40, y: 40, w: 160, h: 70, frame: "" };
    await api(p, `linkshell/${d.project.id}/graph`, { method: "PUT", data: { graph: { blocks: [brief, ...blocks], frames, links, viewport: view }, rev: d.graph.rev } });
    for (const [bid, text] of Object.entries(texts)) await api(p, `linkshell/${d.project.id}/blocks/${bid === "brief" ? brief.id : bid}/text`, { method: "PUT", data: { text, message: "" } });
    return { id: d.project.id, brief: brief.id, briefTitle: brief.title, name: "Follow plan " + n };
  };
  const ids = [];
  /** A new plan's Follow (or `tail`: "" for the canvas) in a new window. `calls` holds every write the page sends (method, path after linkshell/<id>/, body), in order. */
  const open = async (plan = {}, options = {}, tail = "/follow") => {
    const p = await signedIn("?static", { permissions: ["clipboard-read", "clipboard-write"], ...options }, APP), made = await make(p, plan), calls = [];
    ids.push(made.id);
    p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/linkshell/")) calls.push({ m: r.method(), path: r.url().split(`/api/linkshell/${made.id}`)[1] ?? r.url(), body: (() => { try { return r.postDataJSON(); } catch { return "(a file)"; } })() }); });
    await p.goto(APP + "#/linkshell/" + made.id + tail); await p.locator(tail ? "[data-follow]" : "[data-block]").first().waitFor(); await wait(250);
    Object.assign(p, { pid: made.id, brief: made.brief, calls, made });
    return p;
  };
  const graph = async (p) => (await api(p, "linkshell/" + p.pid)).graph;
  const block = async (p, id) => (await graph(p)).blocks.find((b) => b.id === id);
  const saved = (p) => p.locator("[data-save=saved]").waitFor();
  const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const rail = (p) => p.locator("[data-follow-rail] [data-step]");
  const title = (p) => p.locator("[data-follow-title]").innerText();
  const stepNamed = (p, name) => p.locator("[data-follow-rail] [data-step]").filter({ hasText: new RegExp("^" + name) });
  const showStep = async (p, name) => { await stepNamed(p, name).click(); await p.locator("[data-follow-title]", { hasText: name }).waitFor(); await wait(120); };
  const clip = (p) => p.evaluate(() => navigator.clipboard.readText());
  const copyOf = async (p, id) => (await api(p, `linkshell/${p.pid}/blocks/${id}/copy`)).text;
  const key = async (p, k) => { await p.keyboard.press(k); await wait(80); };
  const tidyUp = async () => { const p = await signedIn("?static", {}, APP); for (const id of ids.splice(0)) await gone(p, id); };
  const P = (id, x, y, more = {}) => blk(id, "prompt", x, y, more);
  /** Four prompts in two phases and a loose one, a Spec and a Reference linked to the second, a Note; the Brief is not done. */
  const recipe = (view) => ({
    frames: [{ id: "f1", title: "Phase 1 · Plan", x: 220, y: 10, w: 620, h: 220 }, { id: "f2", title: "Phase 2 · Screens", x: 840, y: 10, w: 300, h: 220 }],
    blocks: [P("p1", 260, 60, { title: "Plan", frame: "f1" }), P("p2", 560, 60, { title: "Sketch", frame: "f1" }), P("p3", 860, 60, { title: "Screens", frame: "f2" }), P("p4", 1160, 60, { title: "Ship" }),
      blk("s1", "spec", 560, 300, { title: "Style spec" }), blk("r1", "reference", 860, 300, { title: "Mood board", urls: ["https://example.test/mood"] }), blk("n1", "note", 40, 300, { title: "Remember the fonts" })],
    links: [lnk("l0", "brief", "p1"), lnk("l1", "p1", "p2"), lnk("l2", "p2", "p3"), lnk("l3", "p3", "p4"), lnk("l4", "s1", "p2"), lnk("l5", "r1", "p2")],
    texts: { p1: "Plan the recipe app first.", p2: "Sketch the screens.", p3: "Build the screens.", s1: "The spec says: no gradients." },
    ...(view ? { view } : {}),
  });
  const go = async (p, plan, options, tail) => {   // the Brief's id is only known after the project is made: its link is added then
    const q = await open({ ...plan, links: (plan.links ?? []).filter((l) => l.from !== "brief") }, options, "");
    const g = await graph(q); if (g.blocks.some((b) => b.id === "p1")) await api(q, `linkshell/${q.pid}/graph`, { method: "PUT", data: { graph: { ...g, links: [...g.links, lnk("l0", q.brief, "p1")] }, rev: g.rev } });
    await q.goto(APP + "#/linkshell/" + q.pid + (tail ?? "/follow")); await q.reload(); await q.locator(tail === "" ? "[data-block]" : "[data-follow]").first().waitFor(); await wait(250);
    q.calls.length = 0;
    return q;
  };

  await check("the pure functions (node only): web/tests/linkshell-follow-pure.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/linkshell-follow-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all ok\s*$/.test(r.stdout), true) === true || r.stdout.slice(-400);
  });

  // ---- 5.1 to 5.3: opening, the rail, the step shown
  await check("5.1 5.2 5.3 Follow opens: the header stays, the rail has the steps by phase with a dot each and the progress, the first unfinished step is shown with what it waits for; opening writes nothing", async () => {
    const p = await go(null, recipe()), out = [];
    out.push(await p.getByRole("heading", { level: 1 }).innerText(), await p.locator("[data-meta]").innerText(), await p.getByRole("navigation", { name: "View" }).locator("[aria-current=page]").innerText());
    out.push(await p.locator("[data-follow-rail] h3").allInnerTexts(), await rail(p).evaluateAll((els) => els.map((e) => e.querySelector("span.min-w-0").textContent)), await rail(p).evaluateAll((els) => els.map((e) => e.dataset.status)));
    out.push(await p.locator("[data-follow-progress]").innerText().then((t) => t.replace(/\s+/g, " ")), await p.locator("[data-follow-rail] [aria-current=step]").innerText().then((t) => t.split("\n")[0]), await p.locator("[data-follow-rail]").getByText("Only Prompt blocks are followed. Specs, References and notes are not counted.").count());
    out.push(await title(p), await p.locator("[data-follow-state]").innerText(), await p.locator("[data-follow-main] header p").first().innerText(), await p.getByText(/^waits for /).innerText(), await p.getByRole("button", { name: "Mark Brief done" }).count());
    out.push(await p.locator("[data-follow-rail]").evaluate((e) => e.getAttribute("aria-label")), await p.locator("[data-follow-main]").getAttribute("aria-label"), await p.locator("[data-follow-said]").getAttribute("aria-live"), p.calls.length);
    return same(out, ["Follow plan 1".replace(/\d+/, String(n)), "· 8 blocks · 0 / 4 done · saved", "Follow", ["Phase 1 · Plan", "Phase 2 · Screens", "No phase"], ["Plan", "Sketch", "Screens", "Ship"], ["todo", "todo", "todo", "todo"],
      "0 / 4 done", "Plan", 1, "Plan", "To do", "Prompt 1 of 4 · Phase 1 · Plan", "waits for " + p.made.briefTitle, 1, "Prompts", "Step", "polite", 0]);
  });
  await check("5.3 no phase titles when no frame holds a step; no prompts shows \"No prompts yet\" with Back to canvas; Back goes to the canvas", async () => {
    const out = [], q = await go(null, { blocks: [P("p1", 260, 60, { title: "Alone" }), P("p2", 560, 60, { title: "Also alone" })], links: [lnk("l0", "p1", "p2")] });
    out.push(await q.locator("[data-follow-rail] h3").count(), await rail(q).count());
    const e = await go(null, { blocks: [blk("n1", "note", 260, 60, { title: "just a note" })] });
    out.push(await e.getByRole("heading", { level: 2, name: "No prompts yet" }).count(), await e.locator("[data-follow-rail] [data-step]").count(), await e.getByText("A plan is followed one Prompt block at a time. Add Prompt blocks on the canvas and link them in the order to run them.").count());
    await e.getByRole("link", { name: "Back to canvas" }).click(); await e.locator("[data-block]").first().waitFor(); out.push((await e.evaluate(() => location.hash)) === "#/linkshell/" + e.pid);
    return same(out, [0, 2, 1, 0, 1, true]);
  });

  // ---- 5.4 5.5: the head and the prompt
  await check("5.4 5.5 the prompt is the server's own text: \"What Copy puts on the clipboard\" with \"Goes with it:\" chips when something goes with it, else \"Prompt\"; no text and a failed load say so", async () => {
    const p = await go(null, recipe()), out = [];
    out.push(await p.locator("#follow-prompt").innerText(), await p.locator("[data-follow-text]").innerText(), await p.locator("[data-follow-along]").count());
    await showStep(p, "Sketch"); await p.getByText("no gradients").waitFor();
    const text = await p.locator("[data-follow-text]").innerText(), server = await copyOf(p, "p2");
    out.push(await p.locator("#follow-prompt").innerText(), text === server, text.includes("no gradients"), text.includes("https://example.test/mood"), await p.locator("[data-follow-along]").innerText().then((t) => t.replace(/\s+/g, " ")));
    await showStep(p, "Ship"); await p.getByText("(This prompt has no text yet.)").waitFor(); out.push(await p.locator("[data-follow-text]").innerText());
    await noisy(async () => { await p.route("**/blocks/p3/copy", (r) => r.fulfill({ status: 500, body: "" })); await showStep(p, "Screens"); await p.getByText("Could not load the prompt.").waitFor(); out.push(await p.locator("[data-follow-text]").innerText()); await p.unroute("**/blocks/p3/copy"); });
    return same(out, ["Prompt", "Plan the recipe app first.", 0, "What Copy puts on the clipboard", true, true, true, "Goes with it: Style spec Mood board", "(This prompt has no text yet.)", "Could not load the prompt."]);
  });
  await check("5.5 the text is asked for again when the step's Context, a link or a saved text changes, never for a note or a status", async () => {
    const p = await go(null, recipe()), asked = []; p.on("request", (r) => { if (r.url().includes("/copy")) asked.push(r.url().split("/blocks/")[1]); });
    await showStep(p, "Sketch"); await p.getByText("no gradients").waitFor(); const first = asked.length;
    await p.locator("[data-follow-note]").fill("a note"); await wait(900); const afterNote = asked.length;
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-block]").first().waitFor(); await wait(200);
    await p.locator('[data-block="p2"] [data-more]').click(); await p.locator("[data-card-item=edit]").click(); await p.locator("[data-panel]").waitFor();
    await p.locator("[data-context] [role=switch]").first().click(); await wait(150);
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await p.locator("[data-follow]").waitFor(); await wait(400);
    return same([first >= 1, afterNote === first, asked.length > afterNote], [true, true, true]);
  });

  // ---- 5.6 5.7: Mark done, Skip, Reopen, Mark Brief done
  await check("5.4 5.6 Mark Brief done: a toast with Undo, the first step becomes Ready, the plan saves once and only the Brief's status changes", async () => {
    const p = await go(null, recipe()), out = [], before = await graph(p);
    await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    out.push(await toast(p).innerText().then((t) => t.split("\n")[0]), await p.locator("[data-follow-state]").innerText(), await p.getByText(/^waits for /).count(), await p.getByRole("button", { name: "Mark Brief done" }).count());
    await saved(p); await wait(100);
    const after = await graph(p), puts = p.calls.filter((c) => c.m === "PUT" && c.path === "/graph");
    const strip = (g) => ({ ...g, blocks: g.blocks.map((b) => (b.id === p.brief ? { ...b, status: "", status_at: 0 } : b)), rev: 0 });
    out.push(puts.length, after.blocks.find((b) => b.id === p.brief).status, JSON.stringify(strip(after)) === JSON.stringify(strip(before)), JSON.stringify(after.viewport) === JSON.stringify(before.viewport));
    await toast(p).getByRole("button", { name: "Undo" }).click(); await p.locator("[data-follow-state=todo]").waitFor(); await saved(p);
    out.push(await p.getByRole("button", { name: "Mark Brief done" }).count(), (await block(p, p.brief)).status);
    return same(out, ["Brief marked done.", "Ready", 0, 0, 1, "done", true, true, 1, "todo"]);
  });
  await check("5.6 5.7 5.15 Mark done (the key too) moves to the next Ready step with a toast and Undo; Skip says skipped; Reopen puts a finished step back to To do and stays on it; the plan saves each time", async () => {
    const p = await go(null, recipe()), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    await key(p, "ControlOrMeta+Enter"); await p.locator("[data-follow-title]", { hasText: "Sketch" }).waitFor();
    out.push(await toast(p).innerText().then((t) => t.split("\n")[0]), await title(p), await p.locator("[data-follow-state]").innerText(), await p.locator("[data-follow-progress]").innerText().then((t) => t.replace(/\s+/g, " ")), await p.locator("[data-follow-said]").innerText());
    await toast(p).getByRole("button", { name: "Undo" }).click(); await p.locator("[data-follow-title]", { hasText: "Plan" }).waitFor(); await wait(150);
    out.push(await title(p), await p.locator("[data-follow-state]").innerText());
    await p.locator("[data-follow-done]").click(); await p.locator("[data-follow-title]", { hasText: "Sketch" }).waitFor();
    await p.locator("[data-follow-skip]").click(); await p.locator("[data-follow-title]", { hasText: "Screens" }).waitFor();
    out.push(await toast(p).innerText().then((t) => t.split("\n")[0]), await p.locator("[data-follow-progress]").innerText().then((t) => t.replace(/\s+/g, " ")), await rail(p).evaluateAll((els) => els.map((e) => e.dataset.status)));
    await showStep(p, "Sketch"); out.push(await p.locator("[data-follow-state]").innerText(), await p.locator("[data-follow-skip]").count(), await p.locator("[data-follow-reopen]").innerText().then((t) => t.split("\n")[0]));
    await p.locator("[data-follow-reopen]").click(); await p.locator("[data-follow-done]").waitFor(); out.push(await title(p), await p.locator("[data-follow-state]").innerText());
    await saved(p); out.push((await graph(p)).blocks.filter((b) => b.type === "prompt").map((b) => b.status));
    return same(out, ["Plan marked done.", "Sketch", "Ready", "1 / 4 done", "Plan marked done", "Plan", "Ready", "Sketch marked skipped.", "1 / 4 done · 1 skipped", ["done", "skipped", "ready", "todo"], "Skipped", 0, "Reopen", "Sketch", "Ready",
      ["done", "todo", "todo", "todo"]]);
  });
  await check("5.6 5.12 every step finished shows Plan complete with its numbers and Back to canvas; a step picked from the rail is shown and Reopen leaves the screen", async () => {
    const p = await go(null, recipe()), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    for (const k of ["done", "done", "skip", "done"]) { await p.locator(`[data-follow-${k}]`).click(); await wait(150); }
    await p.getByRole("heading", { level: 2, name: "Plan complete" }).waitFor();
    out.push(await p.locator("[data-follow-main] p.hint").innerText(), await p.getByRole("link", { name: "Back to canvas" }).count(), await rail(p).evaluateAll((els) => els.map((e) => e.dataset.status)), await p.locator("[data-follow-rail] [aria-current=step]").count());
    await showStep(p, "Screens"); out.push(await p.locator("[data-follow-state]").innerText(), await p.locator("[data-follow-reopen]").count());
    await p.locator("[data-follow-reopen]").click(); await p.locator("[data-follow-done]").waitFor(); out.push(await title(p), await p.locator("[data-follow-state]").innerText());
    return same(out, ["3 of 4 prompts done, 1 skipped. Pick any prompt on the left to look at it again or to reopen it.", 1, ["done", "done", "skipped", "done"], 0, "Skipped", 1, "Screens", "Ready"]);
  });

  // ---- 5.8 5.15: Copy
  await check("5.8 5.15 Copy prompt puts the server's text on the clipboard, shows a tick and \"Copied\", says so politely; the key does the same", async () => {
    const p = await go(null, recipe()), out = []; await showStep(p, "Sketch"); await p.getByText("no gradients").waitFor();
    const want = await copyOf(p, "p2"); await p.evaluate(() => navigator.clipboard.writeText("x"));
    await p.locator("[data-follow-copy]").click(); await p.getByRole("button", { name: /^Copied/ }).waitFor();
    out.push(await clip(p) === want, await p.locator("[data-follow-copy]").innerText().then((t) => t.split("\n")[0]), await p.locator("[data-follow-said]").innerText());
    await p.getByRole("button", { name: /^Copy prompt/ }).waitFor({ timeout: 4000 }); out.push(await p.locator("[data-follow-copy]").innerText().then((t) => t.split("\n")[0]));
    await p.evaluate(() => navigator.clipboard.writeText("y")); await key(p, "ControlOrMeta+Shift+C"); await wait(300); out.push(await clip(p) === want);
    return same(out, [true, "Copied", "Copied", "Copy prompt", true]);
  });
  await check("5.8 Copy saves the plan first: a Context switch changed a moment ago is in the text", async () => {
    const p = await go(null, recipe(), {}, ""); await p.locator('[data-block="p2"] [data-more]').click(); await p.locator("[data-card-item=edit]").click(); await p.locator("[data-panel]").waitFor();
    const sw = p.locator("[data-context] [role=switch]").first(); await sw.waitFor(); await sw.click();
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await p.locator("[data-follow]").waitFor(); await showStep(p, "Sketch"); await p.locator("[data-follow-copy]").click(); await p.getByRole("button", { name: /^Copied/ }).waitFor();
    const text = await clip(p); await saved(p);
    return same([text === await copyOf(p, "p2"), (await block(p, "p2")).context_off.length], [true, 1]);
  });

  // ---- 5.9: the prompt note
  await check("5.9 the prompt note saves about 400 ms after typing and when the box is left, is never rebuilt under the cursor, and is not a step of history (an Undo keeps it)", async () => {
    const p = await go(null, recipe()), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor(); await key(p, "ControlOrMeta+Enter"); await p.locator("[data-follow-title]", { hasText: "Sketch" }).waitFor();
    const note = p.locator("[data-follow-note]"); await note.click(); await p.keyboard.type("ab"); await wait(900); await p.keyboard.type("cd"); await wait(150);
    out.push(await note.inputValue(), await p.evaluate(() => document.activeElement?.hasAttribute("data-follow-note")));
    await p.locator("[data-follow-title]").click(); await saved(p); await wait(100); out.push((await block(p, "p2")).note);
    await toast(p).getByRole("button", { name: "Undo" }).click().catch(() => {}); await wait(200);   // the toast may have gone: then the canvas Undo below does the same
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-block]").first().waitFor(); await p.locator("[data-stage]").focus(); await key(p, "ControlOrMeta+z"); await key(p, "ControlOrMeta+z"); await saved(p); await wait(200);
    const g = await graph(p); out.push(g.blocks.find((b) => b.id === "p2").note, g.blocks.find((b) => b.id === "p1").status);
    return same(out, ["abcd", true, "abcd", "abcd", "todo"]);
  });
  await check("5.9 5.13 a note typed and left at once is saved by the time the step changes; the step shown and its note come back after a visit to the canvas", async () => {
    const p = await go(null, recipe()), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    await p.locator("[data-follow-note]").fill("quick note"); await showStep(p, "Screens"); await saved(p);
    out.push((await block(p, "p1")).note);
    await p.getByRole("link", { name: "Canvas", exact: true }).click(); await p.locator("[data-block]").first().waitFor();
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await p.locator("[data-follow]").waitFor(); out.push(await title(p));
    await showStep(p, "Plan"); out.push(await p.locator("[data-follow-note]").inputValue());
    return same(out, ["quick note", "Screens", "quick note"]);
  });

  // ---- 5.10 5.11: Next up, Show on canvas
  await check("5.10 5.11 Next up lists up to three unfinished steps after this one and a click shows that step; Show on canvas goes to the canvas with the block chosen and in view", async () => {
    const plan = recipe({ x: 60, y: 60, k: 1 }); plan.blocks = plan.blocks.map((b) => (b.id === "p4" ? { ...b, x: 3600 } : b));
    const p = await go(null, plan), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    out.push(await p.locator("[data-next]").evaluateAll((els) => els.map((e) => e.querySelector(".truncate").textContent)));
    await p.locator('[data-next="p4"]').click(); await p.locator("[data-follow-title]", { hasText: "Ship" }).waitFor(); out.push(await p.locator("[data-next]").count());
    await p.locator("[data-follow-show]").click(); await p.locator('[data-block="p4"][data-selected]').waitFor(); await wait(200);
    out.push((await p.evaluate(() => location.hash)) === "#/linkshell/" + p.pid, await p.locator('[data-block="p4"]').evaluate((e) => { const r = e.getBoundingClientRect(), s = document.querySelector("[data-stage]").getBoundingClientRect(); return r.left >= s.left && r.right <= s.right; }), await p.locator("[data-block][data-selected]").count());
    return same(out, [["Sketch", "Screens", "Ship"], 0, true, true, 1]);
  });

  // ---- 5.16 5.17: locked, unsaved edits
  await check("5.16 a second window saved first: Mark done, Skip, Mark Brief done and the note are disabled and the page says why; Copy still works", () => noisy(async () => {
    const p = await go(null, recipe()), q = await signedIn("?static", {}, APP), out = []; await showStep(p, "Plan");
    const g = await graph(p); await api(q, `linkshell/${p.pid}/graph`, { method: "PUT", data: { graph: g, rev: g.rev } });   // the other window saves first
    await p.locator("[data-follow-note]").fill("typed after the other window saved"); await p.locator("[data-save='not saved · reload']").waitFor({ timeout: 6000 });
    out.push(await p.locator("[data-follow-done]").isDisabled(), await p.locator("[data-follow-skip]").isDisabled(), await p.getByRole("button", { name: "Mark Brief done" }).isDisabled(), await p.locator("[data-follow-note]").isDisabled(), await p.locator("[data-follow-locked]").innerText());
    await p.evaluate(() => navigator.clipboard.writeText("x")); await p.locator("[data-follow-copy]").click(); await p.getByRole("button", { name: /^Copied/ }).waitFor(); out.push(await clip(p) === await copyOf(p, "p1"));
    return same(out, [true, true, true, true, "This project changed in another tab or window. Reload this page to keep working. Copy still works.", true]);
  }));
  await check("5.17 L9-R13 a block with unsaved text in the panel says Copy uses the saved text; none says nothing; the clipboard has the saved text", async () => {
    const p = await go(null, recipe(), {}, ""), out = []; await p.locator('[data-block="p1"] [data-more]').click(); await p.locator("[data-card-item=edit]").click(); await p.locator("[data-panel]").waitFor();
    await p.locator("[data-text]").fill("Typed but not saved"); await wait(150);
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await p.locator("[data-follow]").waitFor(); await p.locator("[data-follow-title]", { hasText: "Plan" }).waitFor();
    out.push(await p.locator("[data-follow-unsaved]").innerText(), await p.locator("[data-follow-text]").innerText());
    await p.locator("[data-follow-copy]").click(); await p.getByRole("button", { name: /^Copied/ }).waitFor(); out.push(await clip(p));
    await showStep(p, "Sketch"); out.push(await p.locator("[data-follow-unsaved]").count());
    return same(out, ["This prompt has unsaved edits in the panel. Copy uses the saved text.", "Plan the recipe app first.", "Plan the recipe app first.", 0]);
  });

  // ---- Q-E and L9-R14: the whole-graph trap
  await check("Q-E L9-R14 a status change and a note write only status and note: every other field of every block, the frames, the links and the saved view come back as they were", async () => {
    const plan = recipe({ x: 123, y: 77, k: 0.8 });
    plan.blocks = plan.blocks.map((b) => (b.id === "p3" ? { ...b, note: "keep me", derived_from: { store: "studio", id: "s9" }, context_off: ["r1"], status_at: 0, chip: "x" } : b));
    const p = await go(null, plan), before = await graph(p), out = [];
    await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor(); await key(p, "ControlOrMeta+Enter"); await p.locator("[data-follow-title]", { hasText: "Sketch" }).waitFor();
    await p.locator("[data-follow-note]").fill("typed"); await p.locator("[data-follow-title]").click(); await saved(p); await wait(100);
    const after = await graph(p), strip = (g) => JSON.stringify({ ...g, rev: 0, blocks: g.blocks.map((b) => (["p1", "p2", p.brief].includes(b.id) ? { ...b, status: "", status_at: 0, note: "" } : b)) });
    out.push(strip(after) === strip(before), after.blocks.find((b) => b.id === "p3").note, after.blocks.find((b) => b.id === "p3").derived_from.id, JSON.stringify(after.viewport) === JSON.stringify(before.viewport), after.blocks.find((b) => b.id === "p2").note, after.blocks.find((b) => b.id === "p1").status);
    return same(out, [true, "keep me", "s9", true, "typed", "done"]);
  });

  await check("5.13 5.18 Q-I a status changed on the canvas shows in Follow at once, the step chosen in Follow stays chosen on the way back; the rail's steps are buttons you reach with Tab and Enter shows one", async () => {
    const p = await go(null, recipe(), {}, ""), out = []; await p.locator('[data-block="p1"] [data-status-btn]').click(); await wait(150);
    await p.getByRole("link", { name: "Follow", exact: true }).click(); await p.locator("[data-follow]").waitFor();
    out.push(await rail(p).evaluateAll((els) => els.map((e) => e.dataset.status)), await p.locator("[data-follow-progress]").innerText().then((t) => t.replace(/\s+/g, " ")));
    await rail(p).first().focus(); await key(p, "Tab"); await key(p, "Tab"); await key(p, "Enter"); await p.locator("[data-follow-title]", { hasText: "Screens" }).waitFor();
    out.push(await title(p), await p.locator("[data-follow-rail] [aria-current=step]").evaluate((e) => e.tagName), await rail(p).first().evaluate((e) => e.tagName));
    return same(out, [["done", "ready", "todo", "todo"], "1 / 4 done", "Screens", "BUTTON", "BUTTON"]);
  });

  // ---- 5.14 5.19: narrow, day and night, the screen reader
  await check("5.14 5.19 Follow at 1180 x 560 and 400 x 850, day and night: the rail is above the step on a narrow window and at most 40% of the height, the footer buttons are on screen, nothing scrolls sideways, text is at least 12px, roles and a polite line", async () => {
    const out = [];
    for (const [width, height] of [[1180, 560], [400, 850]]) for (const scheme of ["light", "dark"]) {
      const p = await go(null, recipe(), { viewport: { width, height }, colorScheme: scheme }); await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor(); await wait(150);
      const r = await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect(), rail = box("[data-follow-rail]"), main = box("[data-follow-main]"), foot = box("[data-follow-foot]"), page = box("[data-follow]");
        const small = [...document.querySelector("[data-follow]").querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest("kbd")).length;
        const btn = (s) => { const b = box(s); return b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1; };
        return { above: rail.bottom <= main.top + 1, side: rail.right <= main.left + 1, share: rail.height / page.height, foot: foot.bottom <= innerHeight + 1, copy: btn("[data-follow-copy]"), done: btn("[data-follow-done]"), skip: btn("[data-follow-skip]"), show: btn("[data-follow-show]"), wide: document.documentElement.scrollWidth <= innerWidth, small,
          bg: getComputedStyle(document.querySelector("[data-follow-main]")).backgroundColor };
      });
      out.push([width, scheme, width < 768 ? r.above : r.side, width < 768 ? r.share <= 0.401 : true, r.foot, r.copy, r.done, r.skip, r.show, r.wide, r.small, r.bg !== (scheme === "light" ? "rgb(18, 20, 31)" : "rgb(249, 250, 251)")]);
    }
    return same(out, [[1180, "light", true, true, true, true, true, true, true, true, 0, true], [1180, "dark", true, true, true, true, true, true, true, true, 0, true], [400, "light", true, true, true, true, true, true, true, true, 0, true], [400, "dark", true, true, true, true, true, true, true, true, 0, true]]);
  });
  await check("5.14 the Undo toast does not hide the footer for good: Mark done is reachable at 400 wide and the toast leaves by itself", async () => {
    const p = await go(null, recipe(), { viewport: { width: 400, height: 850 } }); await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    await p.locator("[data-follow-done]").click(); await p.locator("[data-follow-title]", { hasText: "Sketch" }).waitFor();
    await p.mouse.move(5, 5); await toast(p).waitFor({ state: "detached", timeout: 7000 });   // a toast under the pointer stays while the pointer is on it const b = await p.locator("[data-follow-done]").boundingBox(); return same([b.y + b.height <= 850, await p.locator("[data-follow-done]").isEnabled()], [true, true]);
  });
  await check("5.20 nothing is sent anywhere: no request leaves the app and Follow's only writes are the graph and the viewport; prompt text is shown as text", async () => {
    const p = await go(null, recipe({ x: 10, y: 10, k: 1 })), out = []; await p.getByRole("button", { name: "Mark Brief done" }).click(); await p.locator("[data-follow-state=ready]").waitFor();
    await p.locator("[data-follow-note]").fill("<b>bold?</b>"); await p.locator("[data-follow-title]").click(); await saved(p);
    out.push([...new Set(p.calls.map((c) => c.m + " " + c.path))], await p.locator("[data-follow-note]").inputValue(), await p.locator("[data-follow] b").count());
    return same(out, [["PUT /graph"], "<b>bold?</b>", 0]);
  });

  await check("5 every Follow check made and removed its own project: the list is back to its five projects", async () => {
    await tidyUp();
    const p = await signedIn("?static", {}, APP); return same((await api(p, "linkshell?page_size=200")).items.map((i) => i.name).sort(), ["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"]);
  });
}
