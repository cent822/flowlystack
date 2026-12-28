// Linkshell, stage 9 step 3: editing the plan (lines 3.1 to 3.24 of react-stage9-checklist.md, section C3; L9-R7 to L9-R9 are its repairs).
// Loaded by library.mjs after the canvas checks, on that file's throwaway server. The real build. Every check makes its own throwaway project through the API ("Edit plan N") and
// removes it again (Trash row too), so the projects of the list and canvas checks keep their counts. The Big plan is added only inside its timing check. What the pure functions do
// is checked in node by tests/linkshell-edit-pure.mjs (run from here the way the geometry check is).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, noisy, same, signedIn } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function linkshellEditChecks({ APP, server }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const blk = (id, type, x, y, more = {}) => ({ id, type, title: id, x, y, w: 190, h: 88, frame: "", status: type === "prompt" ? "todo" : undefined, ...(type === "prompt" ? { agent: "claude" } : {}), ...more });
  const lnk = (id, from, to, more = {}) => ({ id, from, to, kind: "order", ...more });
  const frm = (id, x, y, w, h, more = {}) => ({ id, title: id, x, y, w, h, ...more });
  let n = 0;
  /** A new throwaway project "Edit plan N" with these blocks, frames and links (the Brief is added at 40, 40); returns its id and the Brief's. `view` is where the canvas opens. */
  const make = async (p, { blocks = [], frames = [], links = [], texts = {}, view = { x: 60, y: 60, k: 1 } } = {}) => {
    const d = await api(p, "linkshell", { method: "POST", data: { name: "Edit plan " + ++n } }), brief = { ...d.graph.blocks[0], x: 40, y: 40, w: 160, h: 70, frame: "" };
    await api(p, `linkshell/${d.project.id}/graph`, { method: "PUT", data: { graph: { blocks: [brief, ...blocks], frames, links, viewport: view }, rev: d.graph.rev } });
    for (const [bid, text] of Object.entries(texts)) await api(p, `linkshell/${d.project.id}/blocks/${bid}/text`, { method: "PUT", data: { text, message: "" } });
    return { id: d.project.id, brief: brief.id, name: "Edit plan " + n };
  };
  const ids = [];
  /** Opens a new plan's canvas in a new window; `writes` holds every graph save the page sends (the body as sent). */
  const open = async (plan = {}, options = {}) => {
    const p = await signedIn("?static", options, APP), made = await make(p, plan), saves = [];
    ids.push(made.id);
    p.on("request", (r) => { if (r.method() === "PUT" && /\/graph$/.test(r.url())) saves.push(r.postDataJSON()); });
    await p.goto(APP + "#/linkshell/" + made.id); await p.locator("[data-block]").first().waitFor(); await wait(200);
    Object.assign(p, { pid: made.id, brief: made.brief, saves });
    return p;
  };
  const server_ = async (p) => (await api(p, "linkshell/" + p.pid));
  const graph = async (p) => (await server_(p)).graph;
  const block = async (p, id) => (await graph(p)).blocks.find((b) => b.id === id);
  const saved = (p) => p.locator("[data-save=saved]").waitFor();
  const tidyUp = async () => { const p = await signedIn("?static", {}, APP); for (const id of ids.splice(0)) await gone(p, id); };
  const stage = (p) => p.locator("[data-stage]");
  const card = (p, title) => p.locator("[data-block]").filter({ has: p.getByText(title, { exact: true }) });
  const byId = (p, id) => p.locator(`[data-block="${id}"]`), frameEl = (p, id) => p.locator(`[data-frame="${id}"]`);
  const view = (p) => p.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector("[data-world]")).transform); return { x: +m.e.toFixed(2), y: +m.f.toFixed(2), k: +m.a.toFixed(4) }; });
  const worldPt = async (p, wx, wy) => { const v = await view(p), b = await stage(p).boundingBox(); return [b.x + v.x + wx * v.k, b.y + v.y + wy * v.k]; };
  const at = (p, id) => p.evaluate((i) => { const e = document.querySelector(`[data-block="${i}"]`); return e && [parseFloat(e.style.left), parseFloat(e.style.top), parseFloat(e.style.width), parseFloat(e.style.height)]; }, id);
  const frameAtPos = (p, id) => p.evaluate((i) => { const e = document.querySelector(`[data-frame="${i}"]`); return e && [parseFloat(e.style.left), parseFloat(e.style.top), parseFloat(e.style.width), parseFloat(e.style.height)]; }, id);
  const key = async (p, k) => { await p.keyboard.press(k); await wait(40); };
  const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style])");
  const says = async (p) => (await toast(p).first().innerText().catch(() => "")).split("\n").map((x) => x.trim()).filter(Boolean);
  const dragBy = async (p, [x, y], [dx, dy], hold = []) => { for (const k of hold) await p.keyboard.down(k); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); for (const k of hold) await p.keyboard.up(k); await wait(60); };
  const grip = async (p, id) => { const b = await byId(p, id).boundingBox(); return [b.x + 18, b.y + b.height / 2]; };   // the left of a card: not the badge, the ⋯ or a port
  const centreOf = async (p, id) => { const b = await p.locator(`[data-block="${id}"], [data-frame="${id}"]`).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  /** Drags from a port of `from` to a screen point; `end` false leaves the button down. */
  const linkDrag = async (p, from, side, to, release = true) => {
    const c = await centreOf(p, from); await p.mouse.move(...c); await wait(40);
    const pb = await p.locator(`[data-block="${from}"], [data-frame="${from}"]`).first().locator(`[data-port=${side}]`).boundingBox();
    await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.mouse.down(); await p.mouse.move(to[0], to[1], { steps: 8 });
    if (release) { await p.mouse.up(); await wait(150); }
  };
  const meta = (p) => p.locator("[data-meta]").innerText();
  const ctl = (p, name) => p.getByRole("group", { name: "Zoom" }).getByRole("button", { name });
  const count = (p) => p.locator("[data-block]").count();
  const boxes = async (p, sel) => p.locator(sel).evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  await check("the pure functions (node only): web/tests/linkshell-edit-pure.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/linkshell-edit-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all ok\s*$/.test(r.stdout), true) === true || r.stdout.slice(-400);
  });

  // ---- saving
  await check("3.1 3.2 autosave: one PUT graph after a burst, none for a choice or a pan, the view in the body, the header says saving… then saved; every field of every block comes back as it came", async () => {
    const rich = blk("rich", "prompt", 260, 60, { status: "done", agent: "codex", note: "a note to keep", context_off: ["s1"], urls: ["https://example.com/a"], assets: ["a-0123abcd-pic.png"], file_notes: { "a-0123abcd-pic.png": "a picture" }, derived_from: { store: "studio", id: "s1" } });
    const p = await open({ blocks: [rich, blk("plain", "prompt", 560, 60)], links: [lnk("l1", "rich", "plain")] }), out = [];
    const before = (await graph(p)).blocks.find((b) => b.id === "rich");
    await wait(900); out.push(p.saves.length);   // opening sends no graph
    await byId(p, "rich").click(); await p.mouse.move(700, 600); await p.mouse.wheel(30, 30); await wait(800); out.push(p.saves.length);   // a choice and a pan send none
    for (let i = 0; i < 4; i++) await key(p, "ArrowRight");
    out.push(await p.locator("[data-save]").getAttribute("data-save")); await wait(900); await saved(p); out.push(p.saves.length, await meta(p));
    const body = p.saves[0], v = await view(p);
    out.push(Object.keys(body).sort(), typeof body.rev, body.graph.viewport.k === v.k, Math.abs(body.graph.viewport.x - v.x) < 1);
    const after = (await graph(p)).blocks.find((b) => b.id === "rich");
    out.push(same({ ...after, x: before.x }, before) === true, after.x - before.x);
    out.push((await graph(p)).viewport.k > 0);
    return same(out, [0, 0, "saving…", 1, "· 3 blocks · 1 / 2 done · saved", ["graph", "rev"], "number", true, true, true, 40, true]);
  });
  await check("3.1 a save waiting goes out when the project is left (Back, a link), when the tab is hidden (a normal request, so the page keeps its `rev`) and when it is closed (the beacon), without a question", async () => {
    const out = [], p = await open({ blocks: [blk("a", "prompt", 260, 60)] }), asked = [];
    p.on("dialog", (d) => { asked.push(d.type()); d.dismiss(); });
    await p.getByRole("button", { name: /^Add a Spec block/ }).click(); await p.getByRole("link", { name: "Back", exact: true }).click(); await p.locator("[data-name]").first().waitFor(); await wait(400);
    out.push((await graph(p)).blocks.length, p.saves.length, await p.getByRole("alertdialog").count());   // the edit made a moment before leaving is on the server
    await p.goto(APP + "#/linkshell/" + p.pid); await p.locator("[data-block]").first().waitFor(); await wait(200);
    await p.getByRole("button", { name: /^Add a sticky note/ }).click(); const n = p.saves.length;
    await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await wait(500);
    out.push(p.saves.length - n, (await graph(p)).blocks.length);   // sent at once, not after the half second
    await p.getByRole("button", { name: /^Add a frame/ }).click(); await p.evaluate(() => dispatchEvent(new Event("pagehide"))); await wait(500);
    out.push((await graph(p)).frames.length, asked);
    return same(out, [3, 1, 0, 1, 4, 1, []]);
  });
  await check("3.3 L9-R7 a second window saved first: the toast with Reload that stays, \"not saved · reload\", no more edits and no more requests; Reload loads the project again", () => noisy(async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60)] }), out = [], b = await p.context().newPage();
    await b.goto(APP + "#/linkshell/" + p.pid); await b.locator("[data-block]").first().waitFor();
    await b.getByRole("button", { name: /^Add a Spec block/ }).click(); await wait(900); await saved(b);
    await byId(p, "a").click({ modifiers: ["Shift"] }); await key(p, "ArrowRight"); await wait(900);
    out.push(await meta(p), await says(p), await toast(p).getByRole("button", { name: "Reload" }).count());
    await wait(8500); out.push(await toast(p).getByRole("button", { name: "Reload" }).count());   // not 7 seconds: until pressed
    const x0 = (await at(p, "a"))[0], n0 = p.saves.length;
    await key(p, "ArrowRight"); await key(p, "Delete"); await dragBy(p, await grip(p, "b"), [80, 40]);
    out.push((await at(p, "a"))[0] === x0, await count(p), p.saves.length === n0, await p.locator("[data-undo]").isDisabled(), await p.locator("[data-tidy]").isDisabled());
    await byId(p, "b").click({ modifiers: ["Shift"] }); await wait(50); out.push(await p.locator("[data-block][data-selected]").count());   // a click still chooses
    await p.getByRole("button", { name: /^Add a Prompt block/ }).click(); await wait(80); out.push(await count(p));
    await toast(p).getByRole("button", { name: "Reload" }).click(); await p.locator("[data-block]").nth(3).waitFor(); await wait(300);
    out.push(await count(p), await meta(p));
    return same(out, ["· 3 blocks · 0 / 2 done · not saved · reload", ["This project changed in another tab or window. Reload this page to keep working.", "Reload"], 1, 1, true, 3, true, true, true, 2, 3, 4, "· 4 blocks · 0 / 2 done · saved"]);
  }));
  await check("3.4 the server's 400 answers are shown in its words; the header says not saved; the next change tries again", () => noisy(async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60)] }), out = [];
    await p.route("**/api/linkshell/*/graph", (r) => (r.request().method() === "PUT" ? r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ detail: "That link would make a loop." }) }) : r.continue()));
    await p.getByRole("button", { name: /^Add a Spec block/ }).click(); await wait(900);
    out.push(await meta(p), await says(p), await p.locator("[data-save]").getAttribute("data-save"));
    await p.unroute("**/api/linkshell/*/graph");
    await p.getByRole("button", { name: /^Add a Spec block/ }).click(); await wait(900); await saved(p);
    out.push(await meta(p), (await graph(p)).blocks.length);
    return same(out, ["· 3 blocks · 0 / 1 done · not saved", ["Could not save: That link would make a loop."], "not saved", "· 4 blocks · 0 / 1 done · saved", 4]);
  }));

  // ---- adding
  await check("3.5 the toolbar and the keys add blocks: the titles and sizes, in the middle of the view, on the grid, chosen; a crowded middle gives each its own place; the canvas keeps the focus", async () => {
    const p = await open(), out = [], before = await view(p), s = await stage(p).boundingBox();
    const mid = [(s.width / 2 - before.x) / before.k, (s.height / 2 - before.y) / before.k];
    out.push(await p.getByRole("toolbar", { name: "Add" }).getByRole("button").evaluateAll((l) => l.map((e) => e.getAttribute("aria-label"))));
    const made = {};
    for (const [name, type] of [["Prompt block", "prompt"], ["Spec block", "spec"], ["Reference block", "reference"], ["sticky note", "note"]]) {
      const ids = await p.locator("[data-block]").evaluateAll((l) => l.map((e) => e.dataset.block));
      await p.getByRole("button", { name: new RegExp("^Add a " + name) }).click(); await wait(80);
      const now = await p.locator("[data-block]").evaluateAll((l) => l.map((e) => e.dataset.block)), id = now.find((i) => !ids.includes(i)), box = await at(p, id);
      made[type] = [await byId(p, id).getAttribute("data-type"), box.slice(2), await byId(p, id).innerText().then((t) => t.split("\n")[0]), box[0] % 10 === 0 && box[1] % 10 === 0, await p.locator("[data-block][data-selected]").count(), await p.evaluate(() => document.activeElement?.hasAttribute("data-stage"))];
      if (type === "prompt") made.centre = [Math.abs(box[0] + box[2] / 2 - mid[0]) < 60, Math.abs(box[1] + box[3] / 2 - mid[1]) < 60];
    }
    out.push(made);
    await p.getByRole("button", { name: /^Add a frame/ }).click(); await wait(80);
    const f = await p.locator("[data-frame]").evaluateAll((l) => l.map((e) => [e.getAttribute("aria-label"), parseFloat(e.style.width), parseFloat(e.style.height)]));
    out.push(f);
    for (const k of ["Meta+Alt+p", "Meta+Alt+r", "Meta+Alt+s", "Meta+Alt+f"]) await key(p, k);
    out.push(await p.locator("[data-block]").evaluateAll((l) => l.map((e) => e.dataset.type)), await p.locator("[data-frame]").count());
    for (let i = 0; i < 3; i++) await p.getByRole("button", { name: /^Add a Prompt block/ }).click();
    const boxesNow = []; for (const id of await p.locator("[data-block]").evaluateAll((l) => l.map((e) => e.dataset.block))) boxesNow.push(await at(p, id));
    out.push(boxesNow.every((a, i) => boxesNow.every((b, j) => i === j || !(a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1]))));
    await wait(800); await saved(p); out.push((await graph(p)).blocks.length, (await graph(p)).frames.length);
    return same(out, [["Add a Prompt block (⌘⌥P)", "Add a Spec block", "Add a Reference block (⌘⌥R)", "Add a sticky note (⌘⌥S)", "Add a frame (⌘⌥F)"],
      { prompt: ["prompt", [190, 88], "New prompt", true, 1, true], centre: [true, true], spec: ["spec", [170, 70], "New spec", true, 1, true], reference: ["reference", [170, 70], "New reference", true, 1, true], note: ["note", [240, 80], "Sticky note. Double-click to edit.", true, 1, true] },
      [["Frame: New phase, 0/0 done", 300, 200]], ["start", "prompt", "spec", "reference", "note", "prompt", "reference", "note"], 2, true, 11, 2]);
  });

  // ---- moving and sizing
  await check("3.6 dragging a block: 10px steps in world units at 100% and at 50%; the whole choice goes along; its frame is worked out by its centre; one Undo step; Space pans instead; ports, badge and ⋯ do not drag", async () => {
    const plan = { blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60), blk("c", "prompt", 260, 260)], frames: [frm("f", 40, 420, 700, 260)] }, out = [];
    let p = await open(plan);
    const a0 = await at(p, "a"); await dragBy(p, await grip(p, "a"), [103, 47]);
    out.push((await at(p, "a")).map((v, i) => v - a0[i]), await p.locator("[data-block][data-selected]").count());
    await key(p, "Meta+z"); out.push((await at(p, "a")).map((v, i) => v - a0[i]), await p.locator("[data-undo]").isDisabled());
    await byId(p, "a").click({ modifiers: ["Shift"] }); await byId(p, "b").click({ modifiers: ["Shift"] }); const b0 = await at(p, "b");   // two chosen: the drag moves both
    await dragBy(p, await grip(p, "a"), [60, 30]); out.push((await at(p, "a")).slice(0, 2).map((v, i) => v - a0[i]), (await at(p, "b")).slice(0, 2).map((v, i) => v - b0[i]));
    await key(p, "Meta+z"); out.push((await at(p, "b")).slice(0, 2).map((v, i) => v - b0[i]));   // one step for both
    await dragBy(p, await grip(p, "c"), [100, 330]); await wait(900); await saved(p);
    out.push((await block(p, "c")).frame);
    await key(p, "Meta+z"); out.push((await at(p, "c"))[1], await p.locator("[data-block]").count());
    const c1 = await at(p, "c"); await dragBy(p, await grip(p, "c"), [100, 40], ["Space"]); out.push((await at(p, "c")).join() === c1.join());   // Space pans
    await byId(p, "c").locator("[data-status-btn]").hover(); const w = await byId(p, "c").locator("[data-status-btn]").boundingBox();
    await dragBy(p, [w.x + 8, w.y + 8], [80, 0]); out.push((await at(p, "c")).join() === c1.join());
    for (let i = 0; i < 3; i++) await ctl(p, "Zoom out").click(); await wait(600);   // 51%: a drag of 100 screen pixels is about 195 world units
    const v = await view(p), a1 = await at(p, "a"); await dragBy(p, await grip(p, "a"), [100, 0]); const moved = (await at(p, "a"))[0] - a1[0];
    out.push(v.k < 0.7, Math.abs(moved - 100 / v.k) <= 10, moved % 10 === 0);
    return same(out, [[100, 50, 0, 0], 1, [0, 0, 0, 0], true, [60, 30], [60, 30], [0, 0], "f", 260, 4, true, true, true, true, true]);
  });
  await check("3.7 dragging a frame by its title row, or by empty canvas inside it, takes its blocks along and chooses it", async () => {
    const p = await open({ blocks: [blk("m", "prompt", 100, 340, { frame: "f" })], frames: [frm("f", 60, 280, 420, 260)] }), out = [];
    const f0 = await frameAtPos(p, "f"), m0 = await at(p, "m"), f = await frameEl(p, "f").boundingBox();
    await dragBy(p, [f.x + 40, f.y + 14], [50, 30]); out.push((await frameAtPos(p, "f")).map((v, i) => v - f0[i]), (await at(p, "m")).map((v, i) => v - m0[i]), await p.locator("[data-frame][data-selected]").count());
    await key(p, "Meta+z"); out.push((await frameAtPos(p, "f")).map((v, i) => v - f0[i]), (await at(p, "m")).map((v, i) => v - m0[i]));
    const g = await frameEl(p, "f").boundingBox();
    await dragBy(p, [g.x + g.width - 40, g.y + g.height - 60], [-20, 20]); out.push((await frameAtPos(p, "f")).map((v, i) => v - f0[i]).slice(0, 2), (await at(p, "m")).slice(0, 2).map((v, i) => v - m0[i]));
    await wait(900); await saved(p); const s = await graph(p); out.push(s.frames[0].x - f0[0], s.blocks.find((b) => b.id === "m").x - m0[0]);
    return same(out, [[50, 30, 0, 0], [50, 30, 0, 0], 1, [0, 0, 0, 0], [0, 0, 0, 0], [-20, 20], [-20, 20], -20, -20]);
  });
  await check("3.8 the corner resizes a frame: at least 160 x 100, 10px steps; afterwards a block with no frame is a member when its centre is inside", async () => {
    const p = await open({ blocks: [blk("free", "prompt", 330, 100)], frames: [frm("f", 60, 80, 240, 180)] }), out = [];
    const r = await frameEl(p, "f").locator("[data-resize]").boundingBox();
    await dragBy(p, [r.x + r.width / 2, r.y + r.height / 2], [-400, -300]); out.push(await frameAtPos(p, "f"));
    await dragBy(p, ...[(await frameEl(p, "f").locator("[data-resize]").boundingBox())].map((q) => [[q.x + q.width / 2, q.y + q.height / 2], [333, 87]])[0]); const f1 = await frameAtPos(p, "f"); out.push(f1.slice(2).map((v) => v % 10 === 0), f1[2] >= 400);
    await wait(900); await saved(p); out.push((await block(p, "free")).frame);
    await key(p, "Meta+z"); out.push(await frameAtPos(p, "f"));
    return same(out, [[60, 80, 160, 100], [true, true], true, "f", [60, 80, 160, 100]]);
  });
  await check("3.9 the chevron collapses a frame to a 34px row that hides its blocks, and opens it again, moving blocks that overlap it out to 30px beside it", async () => {
    const p = await open({ blocks: [blk("in", "prompt", 330, 140, { frame: "f" }), blk("over", "prompt", 520, 150)], frames: [frm("f", 300, 100, 400, 220, { collapsed: true })] }), out = [];
    out.push(await frameEl(p, "f").getAttribute("data-collapsed"), await p.locator("[data-block]").count(), (await frameEl(p, "f").boundingBox()).height);
    await frameEl(p, "f").locator("[data-tog]").click(); await wait(100);
    const o = await at(p, "over"), f = await frameAtPos(p, "f"); out.push(await frameEl(p, "f").getAttribute("data-collapsed"), await p.locator("[data-block]").count(), o[0] >= f[0] + f[2] + 30 || o[0] + o[2] <= f[0] - 30 || o[1] >= f[1] + f[3] + 30 || o[1] + o[3] <= f[1] - 30);
    await frameEl(p, "f").locator("[data-tog]").click(); await wait(100); out.push(await frameEl(p, "f").getAttribute("data-collapsed"), await p.locator("[data-block]").count(), (await frameEl(p, "f").boundingBox()).height < 60);
    await key(p, "Meta+z"); await key(p, "Meta+z"); out.push(await frameEl(p, "f").getAttribute("data-collapsed"));
    return same(out, ["true", 2, 34, null, 3, true, "true", 2, true, "true"]);
  });

  // ---- links
  await check("3.10 3.20 a link by a port: the ports show while a link is dragged over a block, the one taken is lit, the link keeps its sides; every refusal in today's words", async () => {
    const plan = { blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60), blk("c", "prompt", 560, 260), blk("n", "note", 260, 300, { w: 240, h: 80 })], links: [lnk("l1", "b", "c")] };
    const p = await open(plan), out = [], toastText = async () => (await says(p))[0];
    const shown = (id, s) => byId(p, id).locator(`[data-port=${s}]`).evaluate((e) => getComputedStyle(e).display !== "none");
    const leftEdge = async (id) => { const b = await byId(p, id).boundingBox(); return [b.x + 6, b.y + b.height / 2]; };
    out.push(await shown("a", "t")); await byId(p, "a").hover(); out.push(await shown("a", "t"), await shown("b", "t"));
    await linkDrag(p, "a", "r", await leftEdge("b"), false);
    out.push(await shown("b", "t"), await byId(p, "b").locator("[data-port=l][data-near]").count(), (await p.locator("[data-live]").getAttribute("d")).length > 10);
    await p.mouse.up(); await wait(150); await p.mouse.move(900, 800);
    out.push(await p.locator("[data-link]").count(), await p.locator("[data-live]").getAttribute("d"), await shown("b", "t"));
    await wait(900); await saved(p); const l = (await graph(p)).links.find((x) => x.from === "a"); out.push([l.to, l.kind, l.fs, l.ts]);
    for (const [from, to] of [["a", p.brief], ["a", "n"], ["a", "b"], ["c", "a"]]) { await linkDrag(p, from, "r", await centreOf(p, to)); out.push(await toastText()); }
    out.push(await p.locator("[data-link]").count());
    return same(out, [false, true, false, true, 1, true, 2, "", false, ["b", "order", "r", "l"], "Nothing links into the Brief block.", "Sticky notes are not linked.", "Those are already linked.", "That link would make a loop.", 2]);
  });
  await check("3.21 a link may start or end at a frame; a frame cannot link to a block in it; deleting a frame removes its links and keeps its blocks", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("m", "prompt", 100, 480, { frame: "f" })], frames: [frm("f", 60, 440, 300, 200, { collapsed: true })] }), out = [];
    let fb = await frameEl(p, "f").boundingBox();
    await linkDrag(p, "a", "b", [fb.x + 120, fb.y + 17]);   // anywhere on the row of a collapsed frame
    await wait(900); await saved(p); out.push((await graph(p)).links.map((l) => [l.from, l.to, l.fs, l.ts]));
    await frameEl(p, "f").locator("[data-tog]").click(); await wait(100); fb = await frameEl(p, "f").boundingBox();
    await p.mouse.click(fb.x + fb.width - 30, fb.y + fb.height - 40); out.push(await p.locator("[data-frame][data-selected]").count());   // chosen: its ports show
    await linkDrag(p, "f", "r", await centreOf(p, "m")); out.push((await says(p))[0]);
    await key(p, "Delete"); await wait(900); await saved(p);
    const g = await graph(p); out.push(g.frames.length, g.links.length, g.blocks.find((b) => b.id === "m").frame, (await says(p))[0]);
    return same(out, [[["a", "f", "b", "l"]], 1, "A frame cannot link to a block inside it.", 0, 0, "", "Frame removed"]);
  });
  await check("3.11 3.12 a link dropped on empty canvas, or a plain click on a block, opens \"Add after…\": Prompt, Spec, Reference; the new block lands beside it, linked with its sides; the menu leaves with Esc, a click elsewhere, or when the pointer goes away; none on a note or with several chosen", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("n", "note", 560, 60, { w: 240, h: 80 }), blk("b", "prompt", 260, 260)] }), out = [], menu = () => p.locator("[data-popup-menu=add]");
    await linkDrag(p, "a", "r", [1300, 600]); out.push((await menu(p).innerText()).split("\n"));
    await p.locator("[data-add-item=spec]").click(); await wait(300); await saved(p);
    const g = await graph(p), spec = g.blocks.find((b) => b.type === "spec"), l = g.links.find((x) => x.to === spec.id);
    out.push(spec.x >= 260 + 190 + 60, spec.x % 10 === 0, [l.from, l.fs, l.ts], await menu(p).count(), await p.locator("[data-block][data-selected]").count());
    await linkDrag(p, "a", "b", [1300, 700]); await key(p, "Escape"); out.push(await menu(p).count());
    await linkDrag(p, "a", "b", [1300, 700]); await p.mouse.click(900, 800); await wait(150); out.push(await menu(p).count());
    await linkDrag(p, "a", "b", [1300, 700]); await p.mouse.move(1500, 120, { steps: 6 }); await wait(500); out.push(await menu(p).count());   // far away for a moment: it leaves
    await byId(p, "b").click(); await wait(250); out.push((await menu(p).innerText()).split("\n")[0]); await p.mouse.move(900, 100, { steps: 4 }); await wait(500); out.push(await menu(p).count());
    await byId(p, "n").click(); await wait(250); out.push(await menu(p).count());   // a note: none
    await byId(p, "a").click(); await wait(250); await key(p, "Escape"); await byId(p, "b").click({ modifiers: ["Shift"] }); await byId(p, "a").click({ modifiers: ["Shift"] }); await wait(250); out.push(await menu(p).count());
    return same(out, [["Add after a", "Prompt", "Spec", "Reference", "From Studio…"], true, true, ["a", "r", "l"], 0, 1, 0, 0, 0, "Add after b", 0, 0, 0]);
  });

  // ---- deleting, undo, rename, keys, badge, menu
  await check("3.13 Delete: a chosen link, a frame (its blocks stay, its links go), blocks (their links go), each with an Undo toast; the Brief cannot be removed", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60), blk("m", "prompt", 100, 480, { frame: "f" })], frames: [frm("f", 60, 440, 300, 200)], links: [lnk("l1", "a", "b"), lnk("l2", "b", "f")] }), out = [];
    const hit = (i) => p.locator("[data-hit]").nth(i).evaluate((e) => { const pt = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return [m.a * pt.x + m.c * pt.y + m.e, m.b * pt.x + m.d * pt.y + m.f]; });
    const [x, y] = await hit(0); await p.mouse.click(x, y); out.push(await p.locator("[data-chosen]").innerText()); await key(p, "Delete");
    out.push(await p.locator("[data-link]").count(), await says(p)); await toast(p).getByRole("button", { name: "Undo" }).click(); await wait(100); out.push(await p.locator("[data-link]").count());
    const fb = await frameEl(p, "f").boundingBox(); await p.mouse.click(fb.x + fb.width - 30, fb.y + fb.height - 30); await key(p, "Delete");
    out.push(await p.locator("[data-frame]").count(), await p.locator("[data-link]").count(), await count(p), await says(p)); await key(p, "Meta+z"); out.push(await p.locator("[data-frame]").count(), await p.locator("[data-link]").count());
    await key(p, "Escape"); await byId(p, "a").click(); await wait(200); await key(p, "Escape"); await byId(p, "a").click(); await byId(p, "b").click({ modifiers: ["Shift"] }); await key(p, "Delete");
    out.push(await count(p), await p.locator("[data-link]").count(), await says(p)); await key(p, "Meta+z"); out.push(await count(p));
    await byId(p, p.brief).click(); await wait(150); await key(p, "Delete"); out.push(await count(p), await says(p));
    await key(p, "Escape"); await key(p, "Meta+a"); await key(p, "Delete"); out.push(await count(p), (await says(p))[0]);
    return same(out, ["Chosen: a link", 1, ["Link removed", "Undo"], 2, 0, 1, 4, ["Frame removed", "Undo"], 1, 2, 2, 0, ["2 blocks removed", "Undo"], 4, 4, ["The Brief block cannot be removed."], 1, "3 blocks removed"]);
  });
  await check("3.14 L9-R9 Undo and Redo: the buttons and ⌘Z, ⌘⇧Z; a new change clears Redo; only the last 100 steps are kept", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60)] }), out = [], x0 = (await at(p, "a"))[0];
    out.push(await p.locator("[data-undo]").isDisabled(), await p.locator("[data-redo]").isDisabled());
    await byId(p, "a").click();
    for (let i = 0; i < 105; i++) await p.keyboard.press("ArrowRight");
    await wait(150); out.push((await at(p, "a"))[0] - x0, await p.locator("[data-undo]").isDisabled());
    for (let i = 0; i < 110; i++) await p.keyboard.press("Meta+z");
    await wait(150); out.push((await at(p, "a"))[0] - x0, await p.locator("[data-undo]").isDisabled(), await p.locator("[data-redo]").isDisabled());   // 105 steps made, the last 100 kept: 5 stay done
    for (let i = 0; i < 110; i++) await p.keyboard.press("Meta+Shift+z");
    await wait(150); out.push((await at(p, "a"))[0] - x0, await p.locator("[data-redo]").isDisabled());
    await ctl(p, "Undo").click(); await ctl(p, "Undo").click(); out.push((await at(p, "a"))[0] - x0, await p.locator("[data-redo]").isDisabled()); await ctl(p, "Redo").click(); out.push((await at(p, "a"))[0] - x0);
    await ctl(p, "Undo").click(); await byId(p, "a").click({ modifiers: ["Shift"] }); await key(p, "ArrowDown"); out.push(await p.locator("[data-redo]").isDisabled(), await p.locator("[data-block][data-selected]").count());
    await wait(900); await saved(p); out.push(p.saves.length >= 1);
    return same(out, [true, true, 1050, false, 50, true, false, 1050, true, 1030, false, 1040, true, 1, true]);
  });
  await check("3.15 L9-R8 renaming in place: double-click a title, a note's text or a frame's title; Enter and clicking away keep it; an empty name changes nothing; Esc puts the old name back", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60, { title: "Alpha" }), blk("n", "note", 560, 60, { title: "Remember this", w: 240, h: 80 })], frames: [frm("f", 60, 300, 300, 200, { title: "Phase" })] }), out = [], title = (id) => byId(p, id).locator("[data-title]").innerText();
    await card(p, "Alpha").locator("[data-title]").dblclick(); await wait(100); out.push(await p.locator("[data-rename]").count(), await p.evaluate(() => document.activeElement?.hasAttribute("data-rename")));
    await p.keyboard.type("Beta"); await key(p, "Enter"); out.push(await title("a"), await p.locator("[data-rename]").count(), await p.evaluate(() => document.activeElement?.hasAttribute("data-stage")));
    await byId(p, "a").locator("[data-title]").dblclick(); await p.keyboard.type("Gamma"); await p.mouse.click(900, 700); out.push(await title("a"));   // clicking away keeps it
    await byId(p, "a").locator("[data-title]").dblclick(); await key(p, "Backspace"); await key(p, "Enter"); out.push(await title("a"));   // empty: nothing
    await byId(p, "a").locator("[data-title]").dblclick(); await p.keyboard.type("Never"); await key(p, "Escape"); out.push(await title("a"), await p.locator("[data-rename]").count());   // Esc: the old name
    await byId(p, "n").locator("[data-title]").dblclick(); await p.keyboard.type("Buy seeds"); await key(p, "Enter"); out.push(await title("n"));
    await frameEl(p, "f").locator("[data-frame-title]").dblclick(); await p.keyboard.type("Phase two"); await key(p, "Enter"); out.push(await frameEl(p, "f").getAttribute("aria-label"));
    await frameEl(p, "f").locator("[data-frame-title]").dblclick(); await p.keyboard.type("Never"); await key(p, "Escape"); out.push(await frameEl(p, "f").getAttribute("aria-label"));
    await wait(900); await saved(p); out.push((await graph(p)).blocks.find((b) => b.id === "a").title, (await graph(p)).frames[0].title);
    for (let i = 0; i < 4; i++) await key(p, "Meta+z"); out.push(await title("a"));
    return same(out, [1, true, "Beta", 0, true, "Gamma", "Gamma", "Gamma", 0, "Buy seeds", "Frame: Phase two, 0/0 done", "Frame: Phase two, 0/0 done", "Gamma", "Phase two", "Alpha"]);
  });
  await check("3.16 the arrow keys move the chosen blocks 10px (Shift 50px), or the chosen frame with its blocks; membership is worked out again", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("m", "prompt", 100, 340, { frame: "f" })], frames: [frm("f", 60, 300, 300, 200)] }), out = [], a0 = await at(p, "a");
    await byId(p, "a").click(); await wait(150); await key(p, "ArrowRight"); await key(p, "Shift+ArrowDown"); await key(p, "ArrowLeft"); out.push((await at(p, "a")).slice(0, 2).map((v, i) => v - a0[i]));
    await key(p, "Escape"); const fb = await frameEl(p, "f").boundingBox(); await p.mouse.click(fb.x + fb.width - 20, fb.y + fb.height - 20); const m0 = await at(p, "m"), f0 = await frameAtPos(p, "f");
    await key(p, "ArrowDown"); out.push((await frameAtPos(p, "f")).slice(0, 2).map((v, i) => v - f0[i]), (await at(p, "m")).slice(0, 2).map((v, i) => v - m0[i]));
    await key(p, "Escape"); await byId(p, "m").click(); await wait(150); for (let i = 0; i < 12; i++) await key(p, "Shift+ArrowRight"); await wait(900); await saved(p); out.push((await block(p, "m")).frame);
    return same(out, [[0, 50], [0, 10], [0, 10], ""]);
  });
  await check("3.17 the badge: Done from anything else, To do from Done; the title says which; the numbers and the next step's Ready follow", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60)], links: [lnk("l1", "a", "b")] }), out = [], badge = (id) => byId(p, id).locator("[data-status-btn]");
    out.push(await badge("a").getAttribute("title"), await byId(p, "b").getAttribute("data-status"), await meta(p));
    await badge("a").click(); await wait(80); out.push(await badge("a").getAttribute("title"), await byId(p, "b").getAttribute("data-status"), await meta(p), await badge("b").getAttribute("title"), await p.locator("[data-block][data-selected]").count());
    await badge("a").click(); await wait(80); out.push(await badge("a").getAttribute("title"), await byId(p, "b").getAttribute("data-status"), await byId(p, p.brief).locator("[data-status-btn]").getAttribute("title"));
    await byId(p, p.brief).locator("[data-status-btn]").click(); await wait(80); out.push(await byId(p, p.brief).locator("[data-status-btn]").getAttribute("title"));
    return same(out, ["Ready. Click to mark Done.", "todo", "· 3 blocks · 0 / 2 done · saved", "Done. Click to mark To do.", "ready", "· 3 blocks · 1 / 2 done · saving…", "Ready. Click to mark Done.", 0, "Ready. Click to mark Done.", "todo", "To do. Click to mark Done.", "Done. Click to mark To do."]);
  });
  await check("3.18 the ⋯ menu: Edit text and settings, Duplicate and Delete (the Brief's menu has only the first); a copy is \"<title> copy\", 30px to the right and below the original, To do, with its text copied; Delete is one Undo step", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60, { status: "done" }), blk("n", "note", 560, 60, { w: 240, h: 80 })], texts: { a: "The text of a" } }), out = [], menu = () => p.locator("[data-popup-menu=card]");
    await byId(p, p.brief).locator("[data-more]").click(); await wait(150); out.push((await menu().innerText()).split("\n")); await key(p, "Escape"); await wait(450);
    out.push(await byId(p, "a").locator("[data-more]").count());
    await byId(p, "a").locator("[data-more]").click(); await wait(150); out.push((await menu().innerText()).split("\n"));
    await p.locator("[data-card-item=duplicate]").click(); await wait(300); await saved(p);
    const g = await server_(p), copy = g.graph.blocks.find((b) => b.title === "a copy");
    out.push(!!copy, copy.x - 260, copy.y >= 60 + 88 + 20 && copy.y % 10 === 0, copy.status, g.texts[copy.id], await p.locator("[data-block][data-selected]").count());
    await wait(300); out.push((await server_(p)).texts[copy.id]);
    await byId(p, copy.id).locator("[data-more]").click(); await p.locator("[data-card-item=delete]").click(); await wait(150); out.push(await count(p), (await says(p))[0]); await key(p, "Meta+z"); out.push(await count(p));
    await byId(p, "n").locator("[data-more]").click(); out.push((await menu().innerText()).split("\n")); await key(p, "Escape"); await wait(100); out.push(await menu().count());
    return same(out, [["Brief", "Edit text and settings"], 1, ["a", "Edit text and settings", "Duplicate", "Delete"], true, 30, true, "todo", "The text of a", 1, "The text of a", 3, "Block removed", 4, ["n", "Edit note", "Duplicate", "Delete"], 0]);
  });

  // ---- the three ⌘K actions of a canvas (L9-R17): each presses the real button
  await check("L9-R17 ⌘K on a canvas: Add prompt block adds one Prompt block (Undo takes it away); Tidy up canvas arranges like the button, or says \"Nothing to tidy yet.\"; Project settings opens its dialog and Esc closes it", async () => {
    const out = [], pal = async (p, words) => { await p.keyboard.press("Meta+k"); const d = p.getByRole("dialog", { name: "Command palette" }); await d.getByRole("combobox").fill(words); await wait(200); await p.keyboard.press("Enter"); await d.waitFor({ state: "detached" }); await wait(300); };
    const p = await open({ blocks: [blk("a", "prompt", 260, 400), blk("b", "prompt", 560, 60)], links: [lnk("l1", "a", "b")] }), n0 = await count(p);
    await pal(p, "add prompt block"); out.push(await count(p) - n0, await p.locator("[data-block]").last().isVisible());
    await key(p, "Meta+z"); await wait(200); out.push(await count(p) === n0);
    const before = [await at(p, "a"), await at(p, "b")].join();
    await pal(p, "tidy up canvas"); await wait(500); out.push([await at(p, "a"), await at(p, "b")].join() !== before, await says(p));
    const q = await open(); await pal(q, "tidy up canvas"); out.push(await says(q));
    await pal(p, "project settings"); const dlg = p.getByRole("dialog", { name: "Project settings" }); await dlg.waitFor(); out.push(await dlg.count());
    await p.keyboard.press("Escape"); await dlg.waitFor({ state: "detached" }); out.push(await dlg.count());
    return same(out, [1, true, true, true, ["Blocks arranged", "Undo"], ["Nothing to tidy yet."], 1, 0]);
  });

  // ---- Tidy up
  await check("3.19 Tidy up: the button and ⌘⌥L arrange the blocks left to right, clear the link sides and fit the view, with \"Blocks arranged\" and Undo; with fewer than two blocks \"Nothing to tidy yet.\"", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 400), blk("b", "prompt", 560, 60), blk("c", "prompt", 100, 200)], links: [lnk("l1", "a", "b", { fs: "b", ts: "t" }), lnk("l2", "b", "c")] }), out = [];
    const pos = async () => ["a", "b", "c"].map((i) => at(p, i)); const before = await Promise.all(await pos());
    await ctl(p, "Tidy up").click(); await wait(500); const after = await Promise.all(await pos());
    out.push(before.join() !== after.join(), after[0][0] < after[1][0], after[1][0] < after[2][0], await says(p), await p.evaluate(() => document.activeElement?.hasAttribute("data-stage")));
    await wait(900); await saved(p); out.push((await graph(p)).links.map((l) => [l.fs ?? null, l.ts ?? null]));
    await key(p, "Meta+z"); out.push((await Promise.all(await pos())).join() === before.join());
    await key(p, "Meta+Alt+l"); await wait(400); out.push((await Promise.all(await pos())).join() === after.join());
    const q = await open(); await ctl(q, "Tidy up").click(); out.push(await says(q), await q.locator("[data-undo]").isDisabled());
    return same(out, [true, true, true, ["Blocks arranged", "Undo"], true, [[null, null], [null, null]], true, true, ["Nothing to tidy yet."], true]);
  });

  // ---- the look
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`3.22 3.24 the look at ${width} x ${height}, ${colorScheme}: the toolbar, zoom bar, legend and minimap do not overlap or leave the canvas; a menu opens inside the window and is readable`, async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60), blk("b", "prompt", 560, 60)], links: [lnk("l1", "a", "b")], view: { x: 40, y: 80, k: 1 } }, { viewport: { width, height }, colorScheme }), out = [];
    const s = await stage(p).boundingBox(), parts = await boxes(p, "[data-legend], [aria-label=Zoom], [data-minimap], [data-toolbar]");
    out.push(parts.length, parts.every((b, i) => parts.every((o, j) => i === j || !overlaps(b, o))), parts.every((b) => b[0] >= s.x && b[2] <= s.x + s.width && b[1] >= s.y && b[3] <= s.y + s.height));
    out.push(await p.getByRole("group", { name: "Zoom" }).getByRole("button").count(), await p.getByRole("toolbar", { name: "Add" }).getByRole("button").count());
    await byId(p, "a").locator("[data-more]").click(); await wait(200); const m = await p.locator("[data-popup-menu]").boundingBox();
    out.push(m.x >= 0 && m.y >= 0 && m.x + m.width <= width && m.y + m.height <= height);
    const look = await p.locator("[data-popup-menu]").evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]); out.push(look[0] !== look[1]);
    await key(p, "Escape"); await linkDrag(p, "a", "r", [width - 200, height / 2]); const m2 = await p.locator("[data-popup-menu]").boundingBox(); out.push(!!m2 && m2.x + m2.width <= width && m2.y + m2.height <= height);
    return same(out, [4, true, true, 7, 5, true, true, true]);
  });
  await check("3.24 a change of theme redraws nothing: the same card stays, the toolbar and the menu change their colours", async () => {
    const p = await open({ blocks: [blk("a", "prompt", 260, 60)] }), out = [];
    await byId(p, "a").evaluate((e) => { e.__mark = 1; }); const bar = () => p.locator("[data-toolbar]").evaluate((e) => getComputedStyle(e).backgroundColor);
    const b0 = await bar(); await p.emulateMedia({ colorScheme: "dark" }); await wait(300);
    out.push(await byId(p, "a").evaluate((e) => e.__mark), (await bar()) !== b0);
    return same(out, [1, true]);
  });

  // ---- timing, last
  await check("3.23 timing on the Big plan (301 blocks, 378 links, 5 frames): a drag, Tidy up and the save of about 100 KB, not clearly worse than today's", async () => {
    await server("add-linkshell-big", "--port", "8391");
    const p = await signedIn("?static", {}, APP), id = (await api(p, "linkshell?page_size=200")).items.find((i) => i.name === "Big plan").id, out = [], body = [];
    try {
      p.on("request", (r) => { if (r.method() === "PUT" && /\/graph$/.test(r.url())) body.push((r.postData() ?? "").length); });
      await p.goto(APP + "#/linkshell/" + id); await p.locator("[data-block]").nth(300).waitFor(); await wait(1200);
      await p.getByRole("group", { name: "Zoom" }).getByRole("button", { name: /^Zoom \d+%/ }).click(); await wait(500);   // 100%
      const frames = async (act) => { await p.evaluate(() => { window.__f = []; let last = performance.now(); const tick = (t) => { window.__f.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); }); await act(); const f = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__f.slice(2); }); return { fps: Math.round(1000 / (f.reduce((a, b) => a + b, 0) / f.length)), worst: Math.round(Math.max(...f)) }; };
      const s = await stage(p).boundingBox(), inside = (await p.locator("[data-block]").evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }))).filter((r) => r[0] > s.x + 160 && r[1] > s.y + 20 && r[0] + r[2] < s.x + s.width - 160 && r[1] + r[3] < s.y + s.height - 100);
      const first = { x: inside[0][0], y: inside[0][1], height: inside[0][3] }, c = [first.x + 18, first.y + first.height / 2];
      out.push(inside.length > 5);
      const drag = await frames(async () => { await p.mouse.move(...c); await p.mouse.down(); for (let i = 0; i < 40; i++) { await p.mouse.move(c[0] + i * 3, c[1] + i * 2); await wait(16); } await p.mouse.up(); });
      await wait(900); await p.locator("[data-save=saved]").waitFor({ timeout: 10000 });
      const t0 = Date.now(); await p.getByRole("button", { name: "Tidy up" }).click(); await p.locator("[data-toolbar]").waitFor(); await p.waitForFunction(() => document.querySelector("[data-said]")?.textContent === "Blocks arranged"); const tidy = Date.now() - t0;
      await wait(900); await p.locator("[data-save=saved]").waitFor({ timeout: 10000 });
      console.log(`     timing: drag with 378 links ${drag.fps} fps (worst frame ${drag.worst} ms), Tidy up on 301 blocks ${tidy} ms, saves ${body.map((b) => Math.round(b / 1000) + " KB").join(", ")}; today: not measured, redraws every link at every move`);
      out.push(drag.fps >= 30, drag.worst <= 150, tidy < 4000, body.length >= 2, Math.max(...body) > 60000 && Math.max(...body) < 200000);
    } finally { await gone(p, id); }
    return same(out, [true, true, true, true, true, true]);
  });
  await check("3.23 the Big plan is gone again, and so is every Edit plan: the list is back to its five projects", async () => {
    await tidyUp();
    const p = await signedIn("?static", {}, APP); return same((await api(p, "linkshell?page_size=200")).items.map((i) => i.name).sort(), ["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"]);
  });
}
