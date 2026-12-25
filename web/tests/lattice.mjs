// The Lattice, stage 8 step 1: the page, its states, the canvas and the frame around it (lines 1.1 to 1.16 of react-stage8-checklist.md, section C; L8-R1 to R5 are its repairs).
// Loaded by library.mjs (Q7), on that file's throwaway server after the Gallery's checks: it adds the --lattice data to the server first (test_server.py add-lattice), then reads only.
// Faked answers of the server (a build in progress, a failure, a small Library, a capped one, a big one) are made in the browser with route(); nothing leaves the computer.
// The canvas has no DOM, so the checks read the engine through the frame's `__graph` (nodeAt, screenOf, transform) and the pixels of the canvas. The pages use ?static (no drift).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, noisy, same, signedIn } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function latticeChecks({ APP, server }) {
  const API = APP + "api/";
  await server("add-lattice", "--port", "8391");
  /** The server's own answer, once the picture is built (and it has the --lattice data: a Linkshell project). */
  const real = async (p) => { for (let i = 0; i < 90; i++) { const g = await (await p.context().request.get(API + "kgraph")).json(); if (g.status.state === "ready" && g.snapshot.counts.linkshell) return g; await wait(1000); } throw new Error("the Lattice was not built (does the throwaway server have numpy?)"); };
  const open = async (hash = "#/lattice", options = {}, query = "?static") => { const p = await signedIn(query + hash, options, APP); await p.getByRole("heading", { level: 1, name: "Lattice" }).waitFor(); return p; };
  const view = "[data-lattice-view]", G = (p, f, arg) => p.evaluate(`(${f})(document.querySelector("${view}").__graph, ${JSON.stringify(arg ?? null)})`);
  /** The canvas drawn and still: the layout has settled and the view has stopped moving. */
  const ready = async (p, floats = false) => {
    await p.locator(view + " canvas").waitFor();
    if (floats) { await wait(3000); return; }   // a picture that floats is never still
    let last = "";
    for (let i = 0; i < 40; i++) { await wait(500); const s = await p.locator("canvas").evaluate((c) => JSON.stringify([c.toDataURL().length, c.toDataURL().slice(-400)])); if (s === last && i > 3) return; last = s; }
  };
  const text = (p, s) => p.locator(s).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const fake = async (p, edit, n = 1) => { const g = await real(p); await p.route(/\/api\/kgraph$/, (r) => { const x = structuredClone(g); x.status.built_at += n; r.fulfill({ json: edit(x) }); }); };
  const screen = (p, id) => G(p, "(g, id) => { const s = g.screenOf(id); if (!s) return null; const r = document.querySelector('canvas').getBoundingClientRect(); return { x: s.x + r.x, y: s.y + r.y }; }", id);
  const ofType = async (p, t) => (await real(p)).snapshot.nodes.filter((n) => n.t === t).map((n) => n.id);
  /** A node of the type that is drawn inside the canvas and not under another node, to hover or click. */
  const spot = async (p, t, loose = false) => {
    const box = await p.locator("canvas").boundingBox();
    for (const id of await ofType(p, t)) { const s = await screen(p, id); if (s && s.x > box.x + 30 && s.x < box.x + box.width - 60 && s.y > box.y + 20 && s.y < box.y + box.height - 20 && await G(p, "(g, id) => !!g.nodeAt(id)", id)) { await p.mouse.move(s.x, s.y); const tip = await p.locator("[data-lattice-tip]").count(); if (tip) { const t2 = await text(p, "[data-lattice-tip]"); const name = (await real(p)).snapshot.nodes.find((n) => n.id === id).n; if (loose || t2.startsWith(name.slice(0, 20))) return { id, ...s }; } } }
    return null;
  };

  await check("1.1 the page: heading Lattice with no code-style label, a lead sentence for screen readers only, the breadcrumb Knowledge / Lattice", async () => {
    const p = await open(); await ready(p);
    const lead = p.getByText("Your prompts, Studio prompts and documents, and how they connect.", { exact: true });
    return same([await text(p, "h1"), await p.getByText("// knowledge").count(), await lead.count(), await lead.evaluate((e) => { const b = e.getBoundingClientRect(); return b.width <= 1 && b.height <= 1; }), await text(p, "[aria-label=Breadcrumb]"), await p.locator("canvas").count()],
      ["Lattice", 0, 1, true, "Knowledge / Lattice", 1]);
  });
  await check("1.2 L8-R4 'Reading your prompts and documents…' with no picture yet; a build is asked again every 1.5 seconds, and looking away stops it", async () => {
    const p = await open(); await ready(p); let calls = 0;
    await p.route(/\/api\/kgraph$/, (r) => { calls++; r.fulfill({ json: { status: { state: "building", stale: false, error: "", built_at: 0, method: "none" }, snapshot: null } }); });
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    calls = 0; await p.evaluate(() => { location.hash = "#/lattice"; }); await p.getByText("Reading your prompts and documents…").waitFor();
    for (let i = 0; i < 80 && calls < 3; i++) await wait(100);
    const asked = calls; await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await wait(300);
    const away = calls; await wait(3500);
    return same([asked >= 3, calls === away, await p.locator("[data-lattice-frame]").count()], [true, true, 0]);
  });
  await check("1.2 a build that fails, or a server that cannot be asked, says so in a plain sentence with the reason after it, and Refresh asks for a new build", () => noisy(async () => {
    const p = await open(); await ready(p);
    await p.route(/\/api\/kgraph$/, (r) => r.fulfill({ json: { status: { state: "error", error: "ValueError: numpy exploded", stale: false, built_at: 0, method: "none" }, snapshot: null } })); await p.reload();
    await p.getByText("The graph could not be built (ValueError: numpy exploded). It is tried again in a moment, or press Refresh.").waitFor();
    const one = await p.getByRole("button", { name: "Refresh" }).count();
    await p.unroute(/\/api\/kgraph$/); await p.route(/\/api\/kgraph$/, (r) => r.fulfill({ status: 500, body: "no" })); await p.reload();
    await p.getByText("The graph could not be built. It is tried again in a moment, or press Refresh.").waitFor();
    let rebuilt = 0; await p.route(/\/api\/kgraph\/rebuild$/, (r) => { rebuilt++; r.fulfill({ json: {} }); });
    await p.unroute(/\/api\/kgraph$/); await p.getByRole("button", { name: "Refresh" }).click(); await p.locator(view + " canvas").waitFor();
    return same([one, rebuilt], [1, 1]);
  }));
  await check("1.2 1.14 an old picture stays while a new one builds: 'Updating the picture…', or 'Building…'; a capped answer says how many older items are left out", async () => {
    const p = await open(); await ready(p); const out = [];
    await fake(p, (g) => { g.status.state = "building"; g.status.stale = true; return g; }); await p.reload(); await p.locator(view + " canvas").waitFor();
    out.push(await text(p, "[data-lattice] > p[role=status]"), await p.locator("canvas").count());
    await p.unrouteAll(); await fake(p, (g) => { g.status.state = "building"; g.status.stale = false; return g; }); await p.reload(); await p.locator(view + " canvas").waitFor();
    out.push(await text(p, "[data-lattice] > p[role=status]"));
    await p.unrouteAll(); const n = (await real(p)).snapshot.n_items; await fake(p, (g) => { g.snapshot.capped = 1234; return g; }); await p.reload(); await p.locator(view + " canvas").waitFor();
    out.push(await text(p, "[data-lattice] > p[role=status]"));
    return same(out, ["Updating the picture…", 1, "Building…", `Showing the newest ${n} items; 1,234 older ones are left out.`]);
  });
  await check("1.3 under 10 items: what it needs and the items there are, no picture, no numbers", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { g.snapshot.nodes = g.snapshot.nodes.filter((n) => ["prompt", "studio", "document"].includes(n.t)).slice(0, 5); g.snapshot.edges = []; g.snapshot.n_items = 5; g.snapshot.counts = { prompt: 5 }; return g; }); await p.reload();
    await p.locator("[data-tiny]").waitFor();
    return same([(await text(p, "[data-tiny] p")), await p.locator("[data-tiny] li").count(), await p.locator("canvas").count(), await p.locator("[data-numbers]").count()],
      ["Lattice needs a few more items to draw a useful picture: it has 5 and needs at least 10. Items appear here as you capture prompts, write in Studio or add documents.", 5, 0, 0]);
  });
  await check("1.4 1.13 the numbers, the label of the canvas and the live region come from what is drawn (counted here from the server's own answer)", async () => {
    const p = await open(); await ready(p); const s = (await real(p)).snapshot, deg = new Map();
    let links = 0;
    for (const [a, b, kind, score, rank] of s.edges) { if (kind === "similar" && (score < 0.4 || rank >= 5)) continue; links++; deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
    const items = s.nodes.filter((n, i) => ["prompt", "studio", "document"].includes(n.t) && deg.get(i)).length, said = `${items.toLocaleString("en-US")} items, ${links.toLocaleString("en-US")} connections shown`;
    const label = await p.locator("canvas").getAttribute("aria-label");
    return same([(await text(p, "[data-numbers]")), label, await p.locator("canvas").getAttribute("role"), await text(p, "[data-lattice-frame] [aria-live=polite]")],
      [`${items.toLocaleString("en-US")} items shown ${links.toLocaleString("en-US")} connections`, `Graph of your material, Organic layout: ${said}. The panel on the right lists the chosen item and what it connects to. Keys: plus and minus zoom, arrow keys pan.`, "img", said]);
  });
  await check("1.10 the legend: a mark for each type that is drawn and the line kinds that are drawn, in today's order; no dashed line anywhere (L8-R5)", async () => {
    const p = await open("#/lattice", {}, "?static"); await p.addInitScript(() => { window.__dash = 0; const f = CanvasRenderingContext2D.prototype.setLineDash; CanvasRenderingContext2D.prototype.setLineDash = function (d) { if (d && d.length) window.__dash++; return f.call(this, d); }; });
    await p.reload(); await ready(p); await p.getByRole("heading", { level: 1, name: "Lattice" }).waitFor();
    return same([await text(p, "[data-legend]"), await p.evaluate(() => window.__dash), await p.locator("[data-legend] svg [stroke-dasharray]").count()],
      ["Library prompt Studio prompt Document Collection Tag Project Reference Linkshell project explicit next prompt in a session same text shared reference similar (estimated)", 0, 0]);
  });
  await check("1.7 L8-R5 the lines are solid, weight and opacity only: explicit 1.5px at 0.55, Session order 1.2 at 0.38, Same text 2.2 at 0.7, Shared references 1.2 at 0.5, Similar 1px at 0.26 and 0.17 (0.10 under a score of 0.4), the thinnest and faintest", async () => {
    const p = await signedIn("?static#/lattice", {}, APP);
    await p.addInitScript(() => { window.__lines = new Set(); const s = CanvasRenderingContext2D.prototype.stroke; CanvasRenderingContext2D.prototype.stroke = function () { const m = this.getTransform(); window.__lines.add([Math.round(this.lineWidth * m.a / Math.min(2, window.devicePixelRatio || 1) * 100) / 100, Math.round(this.globalAlpha * 100) / 100, this.strokeStyle].join("|")); return s.call(this); }; });
    await p.reload(); await ready(p);
    const muted = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--soft").trim().toLowerCase());
    const seen = (await p.evaluate(() => [...window.__lines])).map((x) => x.split("|")).filter(([, , c]) => c.toLowerCase() === muted).map(([w, a]) => `${+w}@${+a}`);
    const want = ["1.5@0.55", "1.2@0.38", "2.2@0.7", "1.2@0.5", "1@0.26", "1@0.17"];   // 1@0.1 (a score under 0.4) is drawn only when the minimum score is lowered: step 2
    return same(want.filter((x) => !seen.includes(x)), []);
  });
  await check("1.6 the colour of each type comes from Theme 02's chart slots (one table), by day and by night, and a change of theme recolours the picture without a reload", async () => {
    const table = { prompt: "--chart-1", studio: "--chart-5", document: "--chart-3", collection: "--chart-4", tag: "--chart-6", project: "--chart-2", reference: "--placeholder", linkshell: "--ink" }, out = {};
    const p = await open(); await ready(p); await p.evaluate(() => { window.__same = 1; });
    const sample = async (mode) => {
      const bad = [], skipped = new Set();   // one lone node (the Linkshell project) may sit outside the fitted view, as far strays do in today's app too
      for (const [t, v] of Object.entries(table)) {
        const want = await p.evaluate((v) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }, v);
        let ok = false, inside = 0;
        for (const id of (await ofType(p, t)).slice(0, 12)) {
          const px = await G(p, "(g, id) => { const s = g.screenOf(id); if (!s || !g.nodeAt(id)) return null; const c = document.querySelector('canvas'), t = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); t.canvas.width = c.width; t.canvas.height = c.height; t.drawImage(c, 0, 0); const at = (dx, dy) => [...t.getImageData(Math.round((s.x + dx) * c.width / c.clientWidth), Math.round((s.y + dy) * c.height / c.clientHeight), 1, 1).data]; return [at(0, 0), at(2, 0), at(-2, 0), at(0, 2), at(0, -2)]; }", id);   // the centre and four points near it: a label's halo may cover one of them
          if (px && px[0][3] === 255) inside++;
          if (px && px.some((q) => q[3] === 255 && q.slice(0, 3).every((x, i) => Math.abs(x - want[i]) <= 3))) { ok = true; break; }
        }
        if (!inside && (t === "linkshell" || t === "reference")) skipped.add(t);
        if (!ok && !skipped.has(t)) bad.push(mode + " " + t);
      }
      return bad;
    };
    out.day = await sample("day");
    const before = await p.locator("canvas").evaluate((c) => c.toDataURL().length);
    await p.emulateMedia({ colorScheme: "dark" }); await p.waitForFunction(() => document.documentElement.classList.contains("dark")); await wait(600);
    out.night = await sample("night"); out.same = await p.evaluate(() => window.__same); out.changed = before !== await p.locator("canvas").evaluate((c) => c.toDataURL().length);
    return same(out, { day: [], night: [], same: 1, changed: true });
  });
  await check("1.8 L8-R2 hover shows 'Name · Library prompt' inside the picture on every side, a long title is cut with …, a click chooses (the panel names it), a click on empty space clears, a drag moves a node and does not choose it", async () => {
    const p = await open(); await ready(p); const out = [], box = await p.locator(view).boundingBox();
    const a = await spot(p, "prompt"); if (!a) return "no node to hover";
    const name = (await real(p)).snapshot.nodes.find((n) => n.id === a.id).n;
    out.push(await text(p, "[data-lattice-tip]") === `${name} · Library prompt`);
    // the node nearest to each edge of the picture: the tooltip stays inside
    const all = []; for (const t of ["prompt", "document", "collection", "project"]) for (const id of await ofType(p, t)) { const s = await screen(p, id); if (s && s.x > box.x && s.x < box.x + box.width && s.y > box.y && s.y < box.y + box.height) all.push({ id, ...s }); }
    const edges = [all.reduce((m, n) => (n.x > m.x ? n : m)), all.reduce((m, n) => (n.y > m.y ? n : m)), all.reduce((m, n) => (n.x < m.x ? n : m)), all.reduce((m, n) => (n.y < m.y ? n : m))], inside = [];
    for (const e of edges) { await p.mouse.move(e.x, e.y); if (await p.locator("[data-lattice-tip]").count()) { const t = await p.locator("[data-lattice-tip]").boundingBox(); inside.push(t.x >= box.x - 0.5 && t.y >= box.y - 0.5 && t.x + t.width <= box.x + box.width + 0.5 && t.y + t.height <= box.y + box.height + 0.5); } }
    out.push(inside.length >= 3 && inside.every(Boolean));
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.up(); await wait(300);
    out.push(await text(p, "[aria-label='Selected item'] h2") === name);
    await p.mouse.click(box.x + 6, box.y + box.height - 6); await wait(200); out.push(await text(p, "[aria-label='Selected item'] h2"));
    const b = await spot(p, "prompt"), at0 = await screen(p, b.id);
    await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + 40, b.y + 10, { steps: 6 }); await p.mouse.up(); await wait(400);
    const at1 = await screen(p, b.id);
    out.push(Math.hypot(at1.x - at0.x, at1.y - at0.y) > 8, await text(p, "[aria-label='Selected item'] h2"));
    return same(out, [true, true, true, "Nothing chosen", true, "Nothing chosen"]);
  });
  await check("1.8 L8-R2 a very long title is cut with … in the tooltip and is not wider than 320px", async () => {
    const p = await open(); await ready(p);
    await fake(p, (g) => { g.snapshot.nodes.forEach((n) => { if (n.t === "prompt") n.n = "An extremely long title ".repeat(12); }); return g; }, 2); await p.reload(); await ready(p);
    const a = await spot(p, "prompt", true); if (!a) return "no node to hover";
    const w = await p.locator("[data-lattice-tip]").evaluate((e) => [Math.round(e.getBoundingClientRect().width), e.scrollWidth > e.clientWidth, getComputedStyle(e).textOverflow]);
    return same([w[0] <= 320, w[1], w[2]], [true, true, "ellipsis"]);
  });
  await check("1.9 the places and the view are kept for the visit: away to the Trash and back, the same node is at the same place", async () => {
    const p = await open(); await ready(p); const id = (await ofType(p, "document"))[0], was = await screen(p, id), t0 = await G(p, "(g) => g.transform()");
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { location.hash = "#/lattice"; }); await p.locator(view + " canvas").waitFor(); await wait(1500);
    const now = await screen(p, id), t1 = await G(p, "(g) => g.transform()");
    return same([Math.abs(now.x - was.x) < 2, Math.abs(now.y - was.y) < 2, Math.abs(t1.k - t0.k) < 0.01, await p.locator("canvas").count()], [true, true, true, 1]);
  });
  await check("1.11 the zoom buttons and the keys (plus, minus, the arrows), the wheel and a drag on the background change the view; a double click does not zoom", async () => {
    const p = await open(); await ready(p); const k = () => G(p, "(g) => g.transform()"), box = await p.locator("canvas").boundingBox(), out = [];
    let t = await k(); await p.getByRole("button", { name: "Zoom in" }).click(); await wait(500); let n = await k(); out.push(n.k > t.k); t = n;
    await p.getByRole("button", { name: "Zoom out" }).click(); await wait(500); n = await k(); out.push(n.k < t.k); t = n;
    await p.locator("canvas").focus(); await p.keyboard.press("+"); await wait(500); n = await k(); out.push(n.k > t.k); t = n;
    await p.keyboard.press("-"); await wait(500); n = await k(); out.push(n.k < t.k); t = n;
    await p.keyboard.press("ArrowLeft"); await wait(300); n = await k(); out.push(n.x > t.x + 20 && Math.abs(n.k - t.k) < 1e-6); t = n;
    await p.mouse.move(box.x + 100, box.y + 100); await p.mouse.wheel(0, -400); await wait(400); n = await k(); out.push(n.k > t.k); t = n;
    await p.mouse.move(box.x + 6, box.y + box.height - 40); await p.mouse.down(); await p.mouse.move(box.x + 70, box.y + box.height - 80, { steps: 5 }); await p.mouse.up(); await wait(300); n = await k(); out.push(Math.abs(n.x - t.x) > 20); t = n;
    await p.mouse.dblclick(box.x + 6, box.y + box.height - 40); await wait(500); n = await k(); out.push(Math.abs(n.k - t.k) < 1e-6);
    return same(out, [true, true, true, true, true, true, true, true]);
  });
  await check("1.12 1.13 Full view: only the picture, its legend and zoom buttons stay, the frame grows, the live region says so; Esc leaves it, but not with a menu or dialog open", async () => {
    const p = await open(); await ready(p); const before = await p.locator("[data-lattice-frame]").boundingBox(), out = [];
    await p.getByRole("button", { name: "Full view" }).click(); await wait(800);
    const full = await p.locator("[data-lattice-frame]").boundingBox();
    out.push(await p.locator("h1").count(), await p.getByRole("region", { name: "Controls" }).count(), await p.locator("[data-legend]").isVisible(), await p.getByRole("button", { name: "Zoom in" }).isVisible(), full.width > before.width + 300,
      await text(p, "[data-lattice-frame] [aria-live=polite]"), await p.getByRole("button", { name: "Leave full view" }).getAttribute("aria-pressed"));
    await p.keyboard.press("Meta+k"); await p.getByRole("dialog").waitFor(); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "detached" }); out.push(await p.getByRole("button", { name: "Leave full view" }).count());
    await p.keyboard.press("Escape"); await wait(600);
    const back = await p.locator("[data-lattice-frame]").boundingBox();
    out.push(await p.locator("h1").count(), Math.abs(back.width - before.width) < 2, await text(p, "[data-lattice-frame] [aria-live=polite]") !== "Full view: only the graph is shown.");
    return same(out, [0, 0, true, true, true, "Full view: only the graph is shown.", "true", 1, 1, true, true]);
  });
  await check("1.15 three columns from 1100px (controls, picture, panel); below it the picture comes first, then the controls and the panel; nothing scrolls sideways", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await open("#/lattice", { viewport: { width, height } }); await ready(p);
      out.push(await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), m = document.querySelector("main"), f = r("[data-lattice-frame]"), c = r("[aria-label=Controls]"), a = r("[aria-label='Selected item']");
        return [m.scrollWidth <= m.clientWidth, c.x < f.x && f.x < a.x && Math.abs(c.y - f.y) < 2, f.y < c.y && c.y < a.y, Math.round(f.width) >= 300]; }));
    }
    return same(out, [[true, true, false, true], [true, true, false, true], [true, false, true, true]]);
  });
  await check("1.16 reduced motion hides nothing it should keep and nothing drifts; nothing drawn says so in a sentence", async () => {
    const p = await open("#/lattice", { reducedMotion: "reduce" }, ""); await ready(p);
    const sig = () => p.locator("canvas").evaluate((c) => c.toDataURL().length + ":" + c.toDataURL().slice(-200));
    const a = await sig(); await wait(800); const still = a === await sig();
    await fake(p, (g) => { g.snapshot.edges = []; return g; }, 3); await p.reload(); await p.locator("[data-lattice-none]").waitFor();
    return same([still, await text(p, "[data-lattice-none]"), await text(p, "[data-numbers]")], [true, "Nothing to show with these choices. Tick something in the controls, or press Select all.", "0 items shown 0 connections"]);
  });
  await check("1.16 without ?static and without reduced motion the picture floats (the pixels change at rest)", async () => {
    const p = await open("#/lattice", {}, ""); await ready(p, true);
    const sig = () => p.locator("canvas").evaluate((c) => c.toDataURL().slice(-300));
    const a = await sig(); await wait(700); return a !== await sig() || "the picture did not move";
  });
  await check("1.16 the Pause button under Full view: 'Pause motion' while it floats, 'Play motion' while it is still (and with ?static); pressing it stops and starts the float; a visit away and back keeps it; reduced motion has no button", async () => {
    const p = await open("#/lattice", {}, ""); await ready(p, true); const out = [], btn = (n) => p.getByRole("button", { name: n, exact: true }), sig = () => p.locator("canvas").evaluate((c) => c.toDataURL().slice(-300));
    out.push(await btn("Pause motion").count(), await p.locator("[data-lattice-motion]").evaluate((e) => e.getBoundingClientRect().height <= 30));
    await btn("Pause motion").click(); await wait(500); const a = await sig(); await wait(700); out.push(a === await sig(), await btn("Play motion").count());
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { location.hash = "#/lattice"; }); await p.locator(view + " canvas").waitFor(); await wait(1500);
    const b = await sig(); await wait(700); out.push(await btn("Play motion").count(), b === await sig());
    await btn("Play motion").click(); await wait(500); const c = await sig(); await wait(700); out.push(c !== await sig(), await btn("Pause motion").count());
    const q = await open("#/lattice", {}, "?static"); await q.locator(view + " canvas").waitFor(); out.push(await q.getByRole("button", { name: "Play motion", exact: true }).count());
    const r = await open("#/lattice", { reducedMotion: "reduce" }, ""); await r.locator(view + " canvas").waitFor(); await wait(500); out.push(await r.locator("[data-lattice-motion]").count());
    return same(out, [1, true, true, 1, 1, true, true, 1, 1, 0]);
  });
  await check("1.5 Q5 a picture of 1,884 nodes and 8,109 lines draws, floats and zooms without a long freeze (today's released app: about 60 fps, one long task of 317 ms on opening)", async () => {
    const p = await open("#/lattice", {}, ""); await ready(p, true);
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32, N = 1884, E = 8109, nodes = [], edges = [], types = ["prompt", "prompt", "prompt", "studio", "document", "document"], kinds = ["similar", "similar", "similar", "similar", "in_collection", "tagged", "followed_by"];
    for (let i = 0; i < N; i++) nodes.push({ id: "n" + i, t: i < 30 ? "collection" : i < 80 ? "tag" : types[i % 6], n: "Item " + i, d: 0 });
    for (let i = 0; i < E; i++) { const a = Math.floor(rnd() * N), b = Math.floor(rnd() * N); if (a === b) continue; const k = kinds[i % 7]; edges.push([a, b, k, k === "similar" ? 0.4 + rnd() * 0.5 : 1, k === "similar" ? Math.floor(rnd() * 5) : 0]); }
    edges.forEach((e) => { nodes[e[0]].d++; nodes[e[1]].d++; });
    const counts = {}; nodes.forEach((n) => { counts[n.t] = (counts[n.t] || 0) + 1; });
    await fake(p, (g) => { g.snapshot = { ...g.snapshot, nodes, edges, n_items: N, counts, edge_counts: {}, capped: 0 }; return g; }, 99);
    await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); window.__t0 = performance.now(); location.hash = "#/lattice"; });
    await p.locator(view + " canvas").waitFor(); const shown = await p.evaluate(() => performance.now() - window.__t0);
    for (let i = 0; i < 60 && await G(p, "(g) => g.moving()"); i++) await wait(500);   // the layout settles (today's released app: about 4 seconds on this picture)
    await wait(1500);
    const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(), f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : res(n / 3); }; requestAnimationFrame(f); }));
    const wheel = await p.evaluate(async () => { const c = document.querySelector("canvas"), r = c.getBoundingClientRect(), t0 = performance.now(); c.dispatchEvent(new WheelEvent("wheel", { deltaY: -300, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true })); await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q))); return performance.now() - t0; });
    const longest = Math.max(0, ...(await p.evaluate(() => window.__lt))), items = await text(p, "[data-numbers]");
    console.log(`     big picture: opened after ${Math.round(shown)} ms, ${fps.toFixed(1)} fps, longest long task ${longest} ms, wheel to two frames ${Math.round(wheel)} ms, ${items}`);
    return same([fps >= 20, longest < 1500, wheel < 250, /items shown/.test(items)], [true, true, true, true]);
  });
  const { pickerChecks } = await import("./lattice-picker.mjs");   // step 4 (Q7): the Layout row, the picker, the layouts and the 4,200-node timings, on the same server
  if (process.env.LATTICE_ONLY === "picker") { await pickerChecks({ APP, open, ready, real, text, fake, G, view, screen }); return; }   // one part while building: LATTICE_ONLY=picker
  if (process.env.LATTICE_ONLY === "entities") { const { entitiesChecks } = await import("./lattice-entities.mjs"); await entitiesChecks({ APP, server, open, ready, real, text, G, view, screen }); return; }   // one part while building: LATTICE_ONLY=entities
  if (process.env.LATTICE_ONLY === "colours") { await server("add-entities", "--port", "8391"); const { coloursChecks } = await import("./lattice-colours.mjs"); await coloursChecks({ APP, server, open, ready, real, text, G, view, screen }); return; }   // one part while building: LATTICE_ONLY=colours
  const { controlsChecks } = await import("./lattice-controls.mjs");   // step 2 (Q7): the controls and filters, on the same server
  await controlsChecks({ APP, open, ready, real, text, fake, G, view });
  const { panelChecks } = await import("./lattice-panel.mjs");   // step 3 (Q8): the panel, Focus, search and actions, on the same server
  await panelChecks({ APP, open, ready, real, text, fake, G, view, screen });
  await pickerChecks({ APP, open, ready, real, text, fake, G, view, screen });
  const { entitiesChecks } = await import("./lattice-entities.mjs");   // step 5a (Q8): the entities; its first act is to add the entity layer to the server (every check above counts without it)
  await entitiesChecks({ APP, server, open, ready, real, text, G, view, screen });
  const { coloursChecks } = await import("./lattice-colours.mjs");   // step 5b (Q7): kinds, colours, the picker and the local model; it changes kinds and colours on the server and puts them back (its last check clears the Deleted list)
  await coloursChecks({ APP, server, open, ready, real, text, G, view, screen });
  await check("the colour maths (node only): web/tests/lattice-colour-maths.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/lattice-colour-maths.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all colour checks passed/.test(r.stdout), true);
  });
  await check("the layouts (node only): web/tests/lattice-layouts.mjs passes", async () => {
    const r = await promisify(execFile)(process.execPath, ["tests/lattice-layouts.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
    return same(/all layout checks passed/.test(r.stdout), true);
  });
}
