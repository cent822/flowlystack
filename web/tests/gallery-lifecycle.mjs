// The Gallery, stage 7 step 4: Lifecycle (the flow, where prompts live, version history). The numbers are the lines of the agreed list
// (react-stage7-step4-brief.md, section 4); S7-R15 to R19 are its repairs. Loaded at the end of gallery.mjs (Q7), on the same throwaway server (--library,
// about 70 prompts), real build. It only reads, except line 4.14: one Tag, put back. Faked answers of the server are made in the browser with route(); nothing leaves the computer.
import { check, noisy, same } from "./setup.mjs";

export async function lifecycleChecks({ APP, open, ready, fake, real, text }) {
  const API = APP + "api/", ORIGIN = new URL(APP).origin;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const slide = async (options = {}, edit) => {
    const p = await open("#/gallery/lifecycle", options); await ready(p);
    if (edit) { await fake(p, (g) => { edit(g.snapshot); return g; }); await p.reload(); await ready(p); }
    await p.locator("[data-card=sankey]").waitFor(); await p.locator("[data-card=sankey] svg, [data-card=sankey] .hint").first().waitFor(); await wait(300);
    return p;
  };
  const show = async (p, card) => { await p.locator(`[data-card=${card}]`).scrollIntoViewIfNeeded(); await wait(300); };
  const tipText = (p) => text(p, "[data-chart-tip]");
  const chip = (p, what) => p.locator(`[data-clear=${what}]`);
  const none = (p, what) => p.waitForFunction((w) => !document.querySelector(`[data-clear=${w}]`), what);
  const plural = (n, w) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
  const day = (sec) => new Date(sec * 1000).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const words = (p, sel) => p.locator(sel).evaluateAll((t) => t.map((e) => e.textContent));
  const node = (p, id) => p.locator(`[data-card=sankey] [data-node=${id}]`);
  const bar = (p, id) => node(p, id).locator("rect");
  const opacity = (p, id) => bar(p, id).evaluate((e) => +e.style.opacity);
  const centre = async (el) => { const b = await el.boundingBox(); return { x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 3) }; };
  /** A hover on a mark, sent to it directly: flows cross, and a real pointer would reach the one on top. */
  const hover = (el) => el.evaluate((e) => { const b = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 })); });
  /** What the flow should hold for a snapshot's `life`. */
  const expected = (life) => {
    const g = [...life.lib_groups.map((x, i) => ({ id: "lg" + i, ...x, to: "L" })), ...life.stu_groups.map((x, i) => ({ id: "sg" + i, ...x, name: "Studio: " + x.name, to: "S" }))];
    const labels = { L: `Captured in Library · ${g.filter((x) => x.to === "L").reduce((a, x) => a + x.n, 0)}`, S: `Written in Studio · ${g.filter((x) => x.to === "S").reduce((a, x) => a + x.n, 0)}`,
      E: `Edited later · ${g.reduce((a, x) => a + x.edited, 0)}`, N: `Never edited · ${g.reduce((a, x) => a + x.n - x.edited, 0)}` };
    for (const x of g) labels[x.id] = `${x.name} · ${x.n}`;
    const flows = g.flatMap((x) => [[x.to, x.id, x.n], [x.id, "E", x.edited], [x.id, "N", x.n - x.edited]]).filter((f) => f[2] > 0);
    return { labels, flows };
  };
  /** A colour as the browser computes it, from a CSS value such as var(--chart-1). */
  const colours = (p, list) => p.evaluate((v) => v.map((x) => { const d = document.createElement("i"); d.style.color = x; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }), list);
  const bigLife = (n, edited = 0) => ({ library: n, studio: 0, lib_groups: [{ name: "Kept as captured", n, edited }, { name: "Titled or tagged", n: 0, edited: 0 }, { name: "Starred", n: 0, edited: 0 }], stu_groups: [] });
  const versions = (n, title, msg) => ({ id: "ps-x", title, status: "draft", versions: Array.from({ length: n }, (_, i) => ({ id: "v" + i, msg: msg(i), ts: 1798046874 + i * 86400 })) });

  await check("4.1 the flow: two sources, the Library groups, one node for each Studio status, 'Edited later' and 'Never edited'; names, counts and flows come from the snapshot (S7-R15 12px)", async () => {
    const p = await slide(), s = (await real(p)).snapshot, { labels, flows } = expected(s.life), out = [];
    out.push(await words(p, "[data-card=sankey] [data-node] text").then((t) => same(t.slice().sort(), Object.values(labels).sort())));
    out.push(await p.locator("[data-card=sankey] [data-node]").count() === Object.keys(labels).length);
    out.push(await p.locator("[data-card=sankey] path[data-flow]").evaluateAll((l) => l.map((e) => e.dataset.flow).sort()).then((f) => same(f, flows.map((x) => x[0] + "-" + x[1]).sort())));
    out.push(await p.locator("[data-card=sankey] svg").getAttribute("height"), await p.locator("[data-card=sankey] svg text").evaluateAll((t) => [...new Set(t.map((e) => getComputedStyle(e).fontSize))]));
    out.push(await p.locator("[data-card=sankey] [data-node] rect").evaluateAll((r) => r.every((e) => +e.getAttribute("width") === 12)));
    return same(out, [true, true, true, "320", ["12px"], true]);
  });
  await check("4.2 a flow under 4px is drawn 4px thick; a group with nothing in it has no flow (its node is a 4px stub); the heights fit the card", async () => {
    const p = await slide({}, (s) => { s.life = { library: 1002, studio: 1, lib_groups: [{ name: "Kept as captured", n: 1000, edited: 1 }, { name: "Titled or tagged", n: 1, edited: 0 }, { name: "Starred", n: 0, edited: 0 }], stu_groups: [{ name: "Draft", n: 1, edited: 0 }] }; });
    const w = await p.locator("[data-card=sankey] path[data-flow]").evaluateAll((l) => Object.fromEntries(l.map((e) => [e.dataset.flow, Math.round(+e.getAttribute("stroke-width") * 10) / 10])));
    const h = await bar(p, "lg2").getAttribute("height"), big = await bar(p, "lg0").evaluate((e) => +e.getAttribute("height"));
    const svg = +(await p.locator("[data-card=sankey] svg").getAttribute("height")), bottom = await p.locator("[data-card=sankey] [data-node] rect").evaluateAll((r) => Math.max(...r.map((e) => e.getBoundingClientRect().bottom - e.ownerSVGElement.getBoundingClientRect().top)));
    return same([w["L-lg2"], w["lg0-E"], w["lg1-N"], w["S-sg0"], "lg2-E" in w || "lg2-N" in w, h, big > 100, bottom <= svg], [undefined, 4, 4, 4, false, "4", true, true]);
  });
  await check("4.3 S7-R16 the colours: the Library, Studio and the last column have colours no agent has, flows at 0.55; a change of theme recolours them without a reload", async () => {
    const p = await slide({ colorScheme: "light" }, (s) => { s.life = { library: 70, studio: 3, lib_groups: [{ name: "Kept as captured", n: 6, edited: 0 }, { name: "Titled or tagged", n: 59, edited: 7 }, { name: "Starred", n: 5, edited: 0 }], stu_groups: [{ name: "Draft", n: 3, edited: 1 }] }; }), out = [];
    const fills = () => p.evaluate(() => { const c = (e) => getComputedStyle(e).fill, s = (e) => getComputedStyle(e).stroke, q = (i) => document.querySelector(`[data-card=sankey] [data-node=${i}] rect`);
      return { L: c(q("L")), S: c(q("S")), lg0: c(q("lg0")), E: c(q("E")), N: c(q("N")), fl: s(document.querySelector("[data-flow='L-lg0']")), fs: s(document.querySelector("[data-flow='S-sg0']")), op: [...new Set([...document.querySelectorAll("[data-card=sankey] path[data-flow]")].map((e) => getComputedStyle(e).opacity))] }; });
    const day = await fills(), want = await colours(p, ["var(--chart-1)", "var(--chart-5)", "var(--placeholder)"]), agents = await colours(p, ["var(--chart-2)", "var(--chart-3)", "var(--chart-6)"]);
    out.push(same([day.L, day.lg0, day.fl, day.S, day.fs, day.E, day.N], [want[0], want[0], want[0], want[1], want[1], want[2], want[2]]), [day.L, day.S, day.E].some((c) => agents.includes(c)), day.op);
    await p.emulateMedia({ colorScheme: "dark" }); await p.waitForFunction((d) => getComputedStyle(document.querySelector("[data-card=sankey] [data-node=L] rect")).fill !== d, day.L);
    out.push((await fills()).L !== day.L);
    return same(out, [true, false, ["0.55"], true]);
  });
  await check("4.4 S7-R17 S7-R19 a flow says 'A → B' and its prompts, a node says 'name: N prompts'; one prompt is '1 prompt'", async () => {
    const p = await slide(), s = (await real(p)).snapshot, out = [];
    const g = s.life.lib_groups[1];
    await hover(p.locator("[data-flow='L-lg1']")); await p.locator("[data-chart-tip]").waitFor(); out.push(await tipText(p));
    await hover(bar(p, "lg0")); await p.waitForFunction((t) => document.querySelector("[data-chart-tip]")?.textContent === t, `${s.life.lib_groups[0].name}: ${plural(s.life.lib_groups[0].n, "prompt")}`); out.push(await tipText(p));
    await hover(bar(p, "E")); await p.waitForFunction(() => /^Edited later: /.test(document.querySelector("[data-chart-tip]")?.textContent ?? "")); out.push(await tipText(p));
    await p.unrouteAll(); await fake(p, (x) => { x.snapshot.life = { library: 1, studio: 1, lib_groups: [{ name: "Kept as captured", n: 1, edited: 0 }, { name: "Titled or tagged", n: 0, edited: 0 }, { name: "Starred", n: 0, edited: 0 }], stu_groups: [{ name: "Draft", n: 1, edited: 0 }] }; return x; });
    await p.reload(); await ready(p); await p.locator("[data-card=sankey] [data-node]").first().waitFor(); await wait(300);
    await hover(p.locator("[data-flow='L-lg0']")); await p.waitForFunction(() => /^Captured in Library → Kept as captured/.test(document.querySelector("[data-chart-tip]")?.textContent ?? "")); out.push(await tipText(p));
    await hover(bar(p, "sg0")); await p.waitForFunction(() => /^Studio: Draft: /.test(document.querySelector("[data-chart-tip]")?.textContent ?? "")); out.push(await tipText(p));
    return same(out, [`Captured in Library → Titled or tagged ${plural(g.n, "prompt")}`, `${s.life.lib_groups[0].name}: ${plural(s.life.lib_groups[0].n, "prompt")}`, `Edited later: ${plural(expected(s.life).labels.E.split("· ")[1] * 1, "prompt")}`, "Captured in Library → Kept as captured 1 prompt", "Studio: Draft: 1 prompt"]);
  });
  await check("4.5 click a Library group: the chip has its name, the panel its prompts (from the rows), the other two groups fade to 0.35; again clears; another group takes over; Studio nodes and the columns are not clickable", async () => {
    const p = await slide(), s = (await real(p)).snapshot, L = s.life.lib_groups, out = [];
    const picks = async (i) => { const b = await centre(bar(p, "lg" + i)); await p.mouse.click(b.x, b.y); };
    await picks(0); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await text(p, "[aria-label='Selected prompts'] h2"), await opacity(p, "lg0"), await opacity(p, "lg1"), await opacity(p, "lg2"));
    await picks(0); await none(p, "sel"); out.push(await opacity(p, "lg1"), await text(p, "[aria-label='Selected prompts'] h2"));
    await picks(1); await chip(p, "sel").waitFor(); const one = [await text(p, "[data-clear=sel]"), await text(p, "[aria-label='Selected prompts'] h2")];
    await picks(2); await p.waitForFunction((t) => document.querySelector("[data-clear=sel]")?.textContent === t, L[2].name); out.push(one, await text(p, "[data-clear=sel]"), await opacity(p, "lg1"));
    for (const id of ["L", "S", "sg0", "E", "N"]) { const b = await centre(bar(p, id)); await p.mouse.click(b.x, b.y); await wait(120); }
    out.push(await text(p, "[data-clear=sel]"), await chip(p, "sel").count());
    await p.getByRole("button", { name: "Clear all" }).click(); await none(p, "sel");
    const sel = (i) => s.rows.filter((r) => (i === 2 ? r.star : i === 1 ? (r.title || r.tags.length) && !r.star : !(r.title || r.tags.length || r.star))).length;
    out.push([L[0].n, L[1].n, L[2].n]);
    return same(out, [L[0].name, `${plural(L[0].n, "prompt")} match`, 1, 0.35, 0.35, 1, "Newest prompts", [L[1].name, `${plural(L[1].n, "prompt")} match`], L[2].name, 0.35, L[2].name, 1, [sel(0), sel(1), sel(2)]]);
  });
  await check("4.5 the selection is made from the snapshot's rows (the flow ignores the other filters), and a filter does not move the flow", async () => {
    const p = await slide(), s = (await real(p)).snapshot, out = [];
    const before = await words(p, "[data-card=sankey] [data-node] text");
    await p.getByRole("button", { name: s.agents[0], exact: true }).click(); await p.waitForFunction((n) => document.body.innerText.includes(n), `of ${s.n} prompts`); await wait(300);
    out.push(same(await words(p, "[data-card=sankey] [data-node] text"), before));
    const b = await centre(bar(p, "lg1")); await p.mouse.click(b.x, b.y); await chip(p, "sel").waitFor();
    out.push(await text(p, "[data-clear=sel]"), await p.getByRole("button", { name: s.agents[0], exact: true }).getAttribute("aria-pressed"));
    return same(out, [true, s.life.lib_groups[1].name, "true"]);
  });
  await check("4.6 S7-R15 a node's label is measured: the name is cut with '…', the count always stays, at 1600, 1180 and 400 wide; hostile text stays text", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await slide({ viewport: { width, height } }, (s) => { s.life.lib_groups[0].name = "<img src=x onerror=alert(1)> a Library group with a very long name indeed"; });
      const r = await p.evaluate(() => { const svg = document.querySelector("[data-card=sankey] svg"), W = svg.getBoundingClientRect(), t = [...svg.querySelectorAll("[data-node] text")];
        return { counts: t.every((e) => / · \d+$/.test(e.textContent)), inside: t.every((e) => e.getBoundingClientRect().right <= W.right + 0.5), cut: t.some((e) => e.textContent.includes("…")), imgs: document.querySelectorAll("[data-card=sankey] img").length, x: window.__x ?? 0 }; });
      out.push([width, r.counts, r.inside, width === 1600 ? true : r.cut, r.imgs, r.x]);
    }
    return same(out, [[1600, true, true, true, 0, 0], [1180, true, true, true, 0, 0], [400, true, true, true, 0, 0]]);
  });
  await check("4.7 nothing in the Library and nothing in Studio: 'Nothing to follow yet.'", async () => {
    const p = await slide({}, (s) => { s.life = { ...bigLife(0), library: 0 }; });
    return same([await text(p, "[data-card=sankey]"), await p.locator("[data-card=sankey] svg").count()], ["From capture to Studio Thin flows are drawn at a minimum width so they stay visible. Click a Library group to select it. Nothing to follow yet.", 0]);
  });

  await check("4.8 the treemap: a tile for each agent in its colour, 'agent · N' in its strip, a tile for each project or model; area is prompts; the names are the snapshot's", async () => {
    const p = await slide(), s = (await real(p)).snapshot, T = s.treemap.children, out = [];
    await show(p, "tree");
    out.push(await p.locator("[data-card=tree] [data-agent-tile]").evaluateAll((r) => r.map((e) => e.dataset.agentTile)).then((a) => same(a, T.map((x) => x.name))));
    out.push(await p.locator("[data-card=tree] [data-leaf]").count() === T.reduce((a, x) => a + x.children.length, 0));
    const strips = await words(p, "[data-card=tree] svg > g:has([data-agent-tile]) > text"), want = T.map((x) => `${x.name} · ${x.children.reduce((a, c) => a + c.value, 0)}`);
    out.push(same(strips, want));
    const area = await p.locator("[data-card=tree] [data-leaf]").evaluateAll((r) => r.map((e) => [e.dataset.leaf, +e.getAttribute("width") * +e.getAttribute("height")]));
    const big = Math.max(...T.flatMap((x) => x.children.map((c) => c.value))), small = Math.min(...T.flatMap((x) => x.children.map((c) => c.value)));
    out.push(Math.max(...area.map((a) => a[1])) > Math.min(...area.map((a) => a[1])) || big === small);
    out.push(await p.locator("[data-card=tree] svg").getAttribute("height"), await p.locator("[data-card=tree] svg text").evaluateAll((t) => [...new Set(t.map((e) => getComputedStyle(e).fontSize))]));
    const css = await colours(p, T.map((x) => ({ claude: "var(--chart-2)", codex: "var(--chart-3)", ollama: "var(--chart-6)" })[x.name] ?? "var(--chart-4)"));
    out.push(same(await p.locator("[data-card=tree] [data-agent-tile]").evaluateAll((r) => r.map((e) => getComputedStyle(e).stroke)), css));
    return same(out, [true, true, true, true, "320", ["12px"], true]);
  });
  await check("4.8 S7-R15 names are measured: cut with '…' where they fit, left out where 12px text does not; a very long project name is cut; markup stays text", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
      const p = await slide({ viewport: { width, height } }, (s) => { s.treemap.children[0].children[0].name = "<b>very</b> long-project-name-that-goes-on-and-on-past-any-tile"; });
      await show(p, "tree");
      const r = await p.evaluate(() => { const leaves = [...document.querySelectorAll("[data-card=tree] [data-leaf]")], texts = [...document.querySelectorAll("[data-card=tree] [data-leaf] + text")];
        const wide = texts.every((t, i) => { const rect = t.previousElementSibling.getBoundingClientRect(); return t.getBoundingClientRect().right <= rect.right - 3 && rect.height >= 20; });
        const all = [...document.querySelectorAll("[data-card=tree] [data-leaf]")].filter((e) => e.nextElementSibling?.tagName === "text").length;
        return { wide, named: all, cut: texts.some((t) => t.textContent.endsWith("…")), tags: document.querySelectorAll("[data-card=tree] b").length, leaves: leaves.length, small: leaves.some((l) => l.getBoundingClientRect().height < 20 && l.nextElementSibling) }; });
      out.push([width, r.wide, r.named > 0, r.tags, r.small]);
    }
    return same(out, [[1600, true, true, 0, false], [1180, true, true, 0, false], [400, true, true, 0, false]]);
  });
  await check("4.8 faked: nine projects ('others'), one agent with one tile, none", async () => {
    const out = [];
    let p = await slide({}, (s) => { s.treemap = { name: "prompts", children: [{ name: "claude", children: [...Array.from({ length: 8 }, (_, i) => ({ name: "project-" + i, value: 10 - i })), { name: "others", value: 6 }] }] }; }); await show(p, "tree");
    out.push(await words(p, "[data-card=tree] svg > g:first-child text"), await p.locator("[data-card=tree] [data-leaf]").count());
    p = await slide({}, (s) => { s.treemap = { name: "prompts", children: [{ name: "codex", children: [{ name: "other", value: 4 }] }] }; }); await show(p, "tree");
    out.push(await words(p, "[data-card=tree] svg > g:first-child text"), await p.locator("[data-card=tree] [data-leaf]").count());
    p = await slide({}, (s) => { s.treemap = { name: "prompts", children: [] }; }); out.push(await text(p, "[data-card=tree]"));
    return same(out, [["claude · 58"], 9, ["codex · 4"], 1, "Where prompts live Each tile is a project or model, grouped by agent. Click an agent to filter by it. No prompts yet."]);
  });
  await check("4.9 S7-R19 a click on an agent tile toggles the agent chip; the tiles of agents that are not chosen fade to 0.05; two agents; the tiles do not shrink; the tooltips say 'N prompts · click to filter' and 'agent · N prompts' ('1 prompt')", async () => {
    const p = await slide(), s = (await real(p)).snapshot, T = s.treemap.children, out = [], a = T[1].name, b = T[2].name;
    await show(p, "tree");
    const tiles = () => p.locator("[data-card=tree] [data-agent-tile]").evaluateAll((r) => r.map((e) => [e.dataset.agentTile, +e.getAttribute("width"), +e.getAttribute("height"), +getComputedStyle(e).fillOpacity]));
    const geo = (t) => t.map((x) => x.slice(0, 3)), pressed = (n) => p.getByRole("button", { name: n, exact: true }).getAttribute("aria-pressed");
    const click = async (n) => { const r = await p.locator(`[data-agent-tile=${n}]`).boundingBox(); await p.mouse.click(r.x + r.width - 6, r.y + 6); };
    const first = await tiles(); out.push(first.map((x) => x[3]));
    await click(a); await p.getByText(`${T[1].children.reduce((x, c) => x + c.value, 0)} of ${s.n} prompts`, { exact: true }).waitFor();
    let now = await tiles(); out.push(now.map((x) => x[3]), same(geo(now), geo(first)), await pressed(a));
    await click(b); await wait(300); now = await tiles(); out.push(now.map((x) => x[3]), await pressed(a), await pressed(b));
    await click(a); await click(b); await wait(300); now = await tiles(); out.push(now.map((x) => x[3]), await p.getByRole("button", { name: "Clear all" }).count());
    const tile = p.locator(`[data-agent-tile=${a}]`), total = T[1].children.reduce((x, c) => x + c.value, 0);
    const bx = await tile.boundingBox(); await p.mouse.move(bx.x + bx.width - 6, bx.y + 6); await p.locator("[data-chart-tip]").waitFor(); out.push(await tipText(p));
    await p.mouse.move(5, 5); await p.waitForFunction(() => !document.querySelector("[data-chart-tip]"));
    const leaf = p.locator(`[data-leaf=${a}]`).first(); await hover(leaf); await p.locator("[data-chart-tip]").waitFor(); out.push(await tipText(p).then((t) => t.endsWith(`${a} · ${plural(T[1].children[0].value, "prompt")}`)));
    return same(out, [[0.16, 0.16, 0.16], [0.05, 0.16, 0.05], true, "true", [0.05, 0.16, 0.16], "true", "true", [0.16, 0.16, 0.16], 0, `${a} ${plural(total, "prompt")} · click to filter`, true]);
  });
  await check("4.9 R18 a click on an agent tile keeps the slide where it was scrolled to (the page does not draw the slide again from the top)", async () => {
    const p = await slide(), where = () => p.locator("[data-slide=lifecycle]").evaluate((e) => [e.scrollTop, e.scrollHeight > e.clientHeight]);
    await show(p, "tree"); const s0 = await where();
    const r = await p.locator("[data-agent-tile]").first().boundingBox(); await p.mouse.click(r.x + r.width - 6, r.y + 6); await wait(500);
    const s1 = await where();
    return same([s0[1], s0[0] > 0, s1[0] === s0[0]], [true, true, true]);
  });
  await check("4.9 the treemap ignores the other filters and the free selection (it is a control)", async () => {
    const p = await slide(), out = [];
    const before = await p.locator("[data-card=tree] [data-leaf]").evaluateAll((r) => r.map((e) => e.getAttribute("width") + "x" + e.getAttribute("height")));
    const b = await centre(bar(p, "lg1")); await p.mouse.click(b.x, b.y); await chip(p, "sel").waitFor(); await wait(300);
    out.push(same(await p.locator("[data-card=tree] [data-leaf]").evaluateAll((r) => r.map((e) => e.getAttribute("width") + "x" + e.getAttribute("height"))), before));
    await p.getByRole("button", { name: "Clear all" }).click(); return same(out, [true]);
  });

  await check("4.11 S7-R15 version history: a row for each prompt with two or more versions, a dot for each version, the newest filled; hover says the message (else 'Version') and the date (the ts is in seconds); messages that would touch are left out", async () => {
    const msgs = ["Created", "First draft", "Tighter", "Second pass", "Third pass"];
    const p = await slide({}, (s) => { s.vtrees = [versions(13, "A very long Studio prompt title that keeps going well past the room it has on the left of the row", (i) => "Message " + i), { ...versions(5, "Code review checklist", (i) => msgs[i]), id: "ps-y" }, { ...versions(2, "Weekly report writer", (i) => (i ? "" : "Created")), id: "ps-z" }]; });
    await show(p, "versions");
    const out = [await p.locator("[data-card=versions] [data-vrow]").count(), await p.locator("[data-card=versions] circle").count(), await p.locator("[data-card=versions] circle[data-newest]").count(),
      await p.locator("[data-card=versions] svg").getAttribute("height"), await p.locator("[data-card=versions] svg text").evaluateAll((t) => [...new Set(t.map((e) => getComputedStyle(e).fontSize))])];
    const rows = p.locator("[data-card=versions] [data-vrow]");
    out.push(await rows.nth(0).locator("text").count(), await rows.nth(0).locator("text").first().evaluate((e) => e.textContent.endsWith("…")), await words(p, "[data-card=versions] [data-vrow]:nth-child(2) text").then((t) => t.length > 1));
    out.push(await rows.nth(1).locator("circle[data-newest]").evaluate((e) => getComputedStyle(e).fill !== getComputedStyle(e.closest("[data-vrow]").querySelector("circle:not([data-newest])")).fill));
    await hover(rows.nth(0).locator("circle").nth(3)); await p.locator("[data-chart-tip]").waitFor(); out.push(await tipText(p));
    await hover(rows.nth(2).locator("circle").nth(1)); await p.waitForFunction(() => /^Version/.test(document.querySelector("[data-chart-tip]")?.textContent ?? "")); out.push(await tipText(p));
    return same(out, [3, 20, 3, String(20 + 3 * 58), ["12px"], 1, true, true, true, `Message 3 ${day(1798046874 + 3 * 86400)}`, `Version ${day(1798046874 + 86400)}`]);
  });
  await check("4.11 hostile and extreme text: a title and messages with markup stay text; a long message is cut inside the card; at 400 wide nothing leaves the card", async () => {
    const out = [];
    for (const [width, height] of [[1600, 900], [400, 850]]) {
      const p = await slide({ viewport: { width, height } }, (s) => { s.vtrees = [versions(3, '<img src=x onerror="window.__x=1"> <b>title</b>', (i) => ['<b>bold</b> & "quoted"', "a message that is a great deal longer than any label could ever be", "last <i>one</i>"][i])]; });
      await show(p, "versions");
      const r = await p.evaluate(() => { const svg = document.querySelector("[data-card=versions] svg"), W = svg.getBoundingClientRect();
        return { inside: [...svg.querySelectorAll("text")].every((t) => t.getBoundingClientRect().right <= W.right + 0.5 && t.getBoundingClientRect().left >= W.left - 0.5), html: svg.querySelectorAll("img,b,i").length, x: window.__x ?? 0, has: svg.textContent.includes("<img") }; });
      out.push([width, r.inside, r.html, r.x, r.has]);
    }
    return same(out, [[1600, true, 0, 0, true], [400, true, 0, 0, true]]);
  });
  await check("4.12 no Studio prompt has two versions: the sentence (on this server and faked); the card's height is the sentence's", async () => {
    const p = await slide(), s = (await real(p)).snapshot, out = [];
    out.push(s.vtrees.length === 0 ? await text(p, "[data-card=versions] .hint") : "No Studio prompt has more than one saved version yet.");
    await p.unrouteAll(); await fake(p, (g) => { g.snapshot.vtrees = []; return g; }); await p.reload(); await ready(p); await p.locator("[data-card=versions]").waitFor(); await wait(300);
    out.push(await text(p, "[data-card=versions] .hint"), await p.locator("[data-card=versions] svg").count());
    return same(out, ["No Studio prompt has more than one saved version yet.", "No Studio prompt has more than one saved version yet.", 0]);
  });
  await check("4.1 4.8 4.11 the cards keep today's words, and no card of any slide says 'not rebuilt yet' any more", async () => {
    const p = await slide(), out = [await p.locator("[data-slide=lifecycle] [data-card] h3").allInnerTexts(), await p.locator("[data-card] .hint").allInnerTexts().then((t) => t.filter((x) => /not rebuilt yet/.test(x)).length)];
    return same(out, [["From capture to Studio", "Where prompts live", "Version history (Studio)"], 0]);
  });
  for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`4.13 the look of Lifecycle at ${width} x ${height}, ${colorScheme}: chart text 12px, nothing under 12px, no sideways scroll, nothing outside its card, the tooltip inside the window`, async () => {
    const p = await slide({ viewport: { width, height }, colorScheme }, (s) => { s.vtrees = [versions(6, "A prompt with six versions", (i) => "Version number " + i)]; });
    await show(p, "versions");
    const r = await p.evaluate(() => { const main = document.querySelector("main"), cards = [...document.querySelectorAll("[data-slide=lifecycle] [data-card]")];
      const sizes = [...new Set(cards.flatMap((c) => [...c.querySelectorAll("svg text")]).map((t) => getComputedStyle(t).fontSize))];
      const small = [...main.querySelectorAll("*")].filter((e) => e.closest("[data-slide]:not([data-on=true])") == null && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      const out = cards.some((c) => { const b = c.getBoundingClientRect(); return [...c.querySelectorAll("svg *")].some((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 0.5 || r.left < b.left - 0.5); }); });
      return [sizes.sort(), small, main.scrollWidth <= main.clientWidth, !out]; });
    const b = await p.locator("[data-card=versions] circle").last().boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const t = await p.locator("[data-chart-tip]").boundingBox();
    return same([...r, t.x >= 0 && t.y >= 0 && t.x + t.width <= width && t.y + t.height <= height], [["12px"], 0, true, true, true]);
  });

  /** A prompt of the panel to work on, and its tags as the server has them. */
  const tagsOf = async (p, id) => (await (await p.context().request.get(API + "prompts/" + encodeURIComponent(id))).json()).meta.tags;
  await check("4.14 a Tag moves a prompt between 'Kept as captured' and 'Titled or tagged' (adding the first tag, or taking the last one away, whichever this server has), the nodes count it, the selection is dropped; the tags are put back", () => noisy(async () => {
    const p = await slide(), s0 = (await real(p)).snapshot, L = s0.life.lib_groups, out = [], byId = new Map(s0.rows.map((r) => [r.id, r]));
    const plain = (r) => !(r.title || r.tags.length || r.star), only = (r) => !r.title && r.tags.length && !r.star;
    const forward = s0.rows.some(plain), from = forward ? 0 : 1, to = forward ? 1 : 0;
    const b = await centre(bar(p, "lg" + from)); await p.mouse.click(b.x, b.y); await chip(p, "sel").waitFor();
    const ids = await p.locator("[aria-label=Prompts] li").evaluateAll((l) => l.map((e) => e.dataset.row)), id = ids.find((i) => (forward ? plain : only)(byId.get(i)));
    if (!id) return "the server has no prompt to tag or untag in the group";
    const was = await tagsOf(p, id);
    const settled = async (want) => { for (let i = 0; i < 60; i++) { const g = await (await p.context().request.get(API + "gallery")).json(); if (g.status.state === "ready" && !g.status.stale && g.snapshot.life.lib_groups[from].n === want) return g.snapshot.life; await wait(700); } throw new Error("the Gallery was not rebuilt"); };
    try {
      await p.locator(`[data-tag='${id}']`).click(); const d = p.getByRole("dialog", { name: "Tags" }); await d.getByRole("textbox").fill(forward ? "zz-life" : ""); await d.getByRole("button", { name: "Save tags" }).click(); await d.waitFor({ state: "hidden" });
      const life = await settled(L[from].n - 1);
      await none(p, "sel"); await p.waitForFunction((t) => document.querySelector(`[data-card=sankey] [data-node=lg${t[0]}] text`)?.textContent === t[1], [to, `${L[to].name} · ${L[to].n + 1}`]);
      out.push(life.lib_groups.map((g) => g.n), await text(p, "[aria-label='Selected prompts'] h2"), await opacity(p, "lg" + to));
    } finally {
      await p.context().request.fetch(API + "prompts/" + encodeURIComponent(id), { method: "PATCH", data: { tags: was }, headers: { Origin: ORIGIN } });
    }
    await settled(L[from].n);
    out.push((await tagsOf(p, id)).join(","));
    const now = L.map((g) => g.n); now[from]--; now[to]++;
    return same(out, [now, "Newest prompts", 1, was.join(",")]);
  }));
}
