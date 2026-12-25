// Linkshell, stage 9 step 1: the project list (lines 1.1 to 1.22 of react-stage9-checklist.md, section C; L9-R1 to R4 are its repairs).
// Loaded by library.mjs, last, on that file's throwaway server: it adds the four --linkshell projects first (test_server.py add-linkshell), next to the Lattice's
// "Lantern plan". The real build. Faked answers are made in the browser with route(); nothing leaves the computer. Checks that change things clean up after themselves.
import { check, noisy, same, signedIn } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function linkshellListChecks({ APP, server }) {
  const API = APP + "api/", origin = { Origin: new URL(APP).origin };
  await server("add-linkshell", "--port", "8391");
  const open = (hash = "#/linkshell", options = {}) => signedIn("?static" + hash, options, APP);
  const list = async (p) => { await p.getByRole("heading", { level: 1, name: "Linkshell" }).waitFor(); await p.locator("[data-name]").first().waitFor(); return p; };
  const names = (p) => p.locator("[data-name]").allInnerTexts();
  const row = (p, name) => p.locator("li", { has: p.getByRole("link", { name, exact: true }) });
  const hash = (p) => p.evaluate(() => location.hash);
  const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
  const api = async (p, path, o = {}) => { const r = await p.context().request.fetch(API + path, { headers: origin, ...o }); return r.ok() ? r.json().catch(() => ({})) : Promise.reject(new Error(path + " " + r.status())); };
  const projects = async (p) => (await api(p, "linkshell?page_size=200")).items;
  const idOf = async (p, name) => (await projects(p)).find((i) => i.name === name)?.id;
  const pick = async (p, label, option) => { await p.getByRole("combobox", { name: label }).click(); await p.getByRole("option", { name: option }).click(); };
  const gone = async (p, id) => { await api(p, "linkshell/" + id, { method: "DELETE" }).catch(() => {}); await api(p, "trash/" + id, { method: "DELETE" }).catch(() => {}); };
  const ALL = ["Lantern plan", "Recipe app", "Garden calendar", "Personal website", "Blank plan"];

  await check("1.1 the page: the title, the sentence, no eyebrow, Import and New project with its key", async () => {
    const p = await list(await open());
    return same([await p.getByText("Plan a project as linked prompt blocks before you build, then follow it step by step.").count(), await p.getByText("// workspace", { exact: false }).count(),
      await p.getByRole("button", { name: "Import" }).count(), await p.getByRole("button", { name: /^New project/ }).innerText(), await p.title()].slice(0, 4), [1, 0, 1, "New project\n⌘⌥N"]);
  });
  await check("1.2 the list: five projects, the newest edit first, the count", async () => {
    const p = await list(await open());
    return same([await names(p), await p.getByRole("status").filter({ hasText: "projects" }).innerText(), await p.getByRole("navigation", { name: "Pagination" }).count()], [ALL, "5 projects", 0]);
  });
  await check("1.8 a row: the meta line, the bar and its words, the first line of the Brief, the tags, the done mark", async () => {
    const p = await list(await open()), cell = async (n) => { const r = row(p, n); return [await r.locator("[data-meta]").innerText(), await r.locator("[data-progress]").count() ? await r.locator("[data-progress]").innerText() : "", await r.locator("[data-brief]").innerText().catch(() => ""), await r.locator("[data-tags]").innerText().catch(() => ""), await r.getByText("done", { exact: true }).count()]; };
    return same([await cell("Recipe app"), await cell("Personal website"), await cell("Garden calendar"), await cell("Blank plan")], [
      ["8 blocks · 2 phases · claude, codex, ollama · edited 2 hours ago", "1 / 4 · next: Recipe list screen", "A small app to keep family recipes: a list, a page for each recipe and a shopping list.", "app\nfamily", 0],
      ["6 blocks · 2 phases · claude, codex · edited 5 days ago", "4 / 4", "A one-page portfolio in plain HTML and CSS.", "web\npersonal", 1],
      ["4 blocks · claude, codex · edited 1 day ago", "0 / 3 · next: List the months", "When to sow, water and pick, month by month.", "home", 0],
      ["1 block · no prompts yet · edited 9 days ago", "", "", "", 0]]);
  });
  await check("1.21 the thumbnails: solid frames, Done, Ready and To do told apart by colour variables", async () => {
    const p = await list(await open()), look = (n) => row(p, n).locator("svg").first().evaluate((s) => {
      const c = (e) => getComputedStyle(e), frames = [...s.querySelectorAll("rect")].filter((r) => c(r).fill === "none");
      return { frames: frames.length, dashed: frames.some((r) => c(r).strokeDasharray !== "none"), fills: [...s.querySelectorAll("rect")].filter((r) => c(r).fill !== "none").map((r) => c(r).fill) };
    });
    const a = await look("Personal website"), b = await look("Recipe app"), g = await look("Garden calendar"), e = await look("Blank plan");
    const ok = a.fills[0], plain = e.fills[0];
    return same([a.frames, b.frames, g.frames, e.frames, a.dashed || b.dashed, new Set(a.fills).size, a.fills.length, new Set(b.fills).size, new Set(g.fills).size, g.fills.length, ok !== plain], [2, 2, 0, 0, false, 2, 6, 3, 3, 4, true]);
  });
  await check("1.3 search: live, in the address, found in a block's text, no column pressed, nothing found", async () => {
    const p = await list(await open()), box = p.getByRole("searchbox", { name: "Search projects and blocks" }), out = [];
    await box.fill("recipe"); await p.waitForFunction(() => location.hash === "#/linkshell?q=recipe"); await wait(300); out.push(await names(p));
    await box.fill("tables"); await p.waitForFunction(() => location.hash === "#/linkshell?q=tables"); await p.locator("li mark", { hasText: "tables" }).waitFor(); out.push(await names(p), await p.locator("li mark").first().innerText(), await p.getByRole("group", { name: "Sort by" }).locator("[aria-pressed=true]").count());
    await box.fill("zzzz"); await p.getByText("Nothing matches these filters.").waitFor(); out.push(await p.getByRole("status").filter({ hasText: "project" }).innerText());
    await box.fill("pond"); await p.waitForFunction(() => location.hash === "#/linkshell?q=pond"); await p.getByRole("button", { name: "Name", exact: true }).click(); out.push(await hash(p));
    return same(out, [["Recipe app"], ["Recipe app"], "tables", 0, "0 projects", "#/linkshell?q=pond&sort=name&dir=asc"]);
  });
  await check("1.4 Show: the five values, from the select and from the address; an unknown one is All", async () => {
    const p = await list(await open()), out = [];
    for (const [label, key] of [["In progress", "progress"], ["Not started", "todo"], ["Done", "done"], ["Starred", "starred"]]) { await pick(p, "Show", label); await p.waitForFunction((k) => location.hash === "#/linkshell?show=" + k, key); await wait(300); out.push(await names(p)); }
    await pick(p, "Show", "All"); await p.waitForFunction(() => location.hash === "#/linkshell"); await p.goto(APP + "?static#/linkshell?show=bogus&sort=weird&dir=asc"); await list(p);
    out.push((await names(p)).length, await hash(p));
    return same(out, [["Recipe app"], ["Lantern plan", "Garden calendar", "Blank plan"], ["Personal website"], ["Recipe app"], 5, "#/linkshell?show=bogus&sort=weird&dir=asc"]);
  });
  await check("1.5 Tags: counts, pick several, find, chips with ×, the address", async () => {
    const p = await list(await open()), out = [], tags = p.getByRole("button", { name: /^Tags/ });
    out.push(await tags.innerText());
    await tags.click(); const panel = p.getByRole("dialog", { name: "Tags" }); out.push(await panel.getByRole("button").allInnerTexts());
    await panel.getByRole("button", { name: "web 1" }).click(); await p.waitForFunction(() => location.hash === "#/linkshell?tag=web"); await wait(300);
    out.push(await names(p), await tags.innerText(), await panel.getByRole("button", { name: /^personal/ }).innerText());
    await panel.getByRole("searchbox", { name: "Find a tag" }).fill("zz"); out.push(await panel.getByText("No tag matches.").count()); await panel.getByRole("searchbox", { name: "Find a tag" }).fill("");
    await p.keyboard.press("Escape"); await p.getByRole("group", { name: "Selected tags" }).getByRole("button").first().click(); await p.waitForFunction(() => location.hash === "#/linkshell"); await wait(300);
    out.push((await names(p)).length);
    return same(out, ["Tags (5)\n⌘⌥T", ["app\n1", "family\n1", "home\n1", "personal\n1", "web\n1"], ["Personal website"], "Tags · 1\n⌘⌥T", "personal\n1", 1, 5]);
  });
  await check("1.7 sort: Name, Progress, Edited, a second press turns it, the address", async () => {
    const p = await list(await open()), out = [], sort = (n) => p.getByRole("group", { name: "Sort by" }).getByRole("button", { name: n });
    await sort("Name").click(); await p.waitForFunction(() => location.hash === "#/linkshell?sort=name&dir=asc"); await wait(300); out.push(await names(p));
    await sort("Name").click(); await p.waitForFunction(() => location.hash === "#/linkshell?sort=name&dir=desc"); await wait(300); out.push(await names(p));
    await sort("Progress").click(); await p.waitForFunction(() => location.hash === "#/linkshell?sort=progress&dir=desc"); await wait(300); out.push((await names(p)).slice(0, 2));
    await sort("Edited").click(); await sort("Edited").click(); await p.waitForFunction(() => location.hash === "#/linkshell?sort=edited&dir=asc"); await wait(300); out.push((await names(p)).at(-1));
    return same(out, [["Blank plan", "Garden calendar", "Lantern plan", "Personal website", "Recipe app"], ["Recipe app", "Personal website", "Lantern plan", "Garden calendar", "Blank plan"], ["Personal website", "Recipe app"], "Lantern plan"]);
  });
  await check("1.9 a row opens the project's canvas; the header's Back comes to the same list", async () => {
    const p = await list(await open("#/linkshell?show=progress")), out = [];
    await p.getByRole("link", { name: "Recipe app", exact: true }).click(); await p.locator("[data-linkshell-project]").waitFor(); out.push((await hash(p)).startsWith("#/linkshell/ls-"));
    await p.getByRole("link", { name: "Back", exact: true }).click(); await list(p); out.push(await hash(p), await names(p));
    const href = await p.getByRole("link", { name: "Recipe app", exact: true }).getAttribute("href"); out.push(/^#\/linkshell\/ls-[0-9a-f]{12}$/.test(href));
    return same(out, [true, "#/linkshell?show=progress", ["Recipe app"], true]);
  });
  await check("1.11 the ⋯ menu: Duplicate, three exports, Delete last; Esc closes; the three downloads and their names", async () => {
    const p = await list(await open()), more = () => row(p, "Recipe app").getByRole("button", { name: "More" }), out = [];
    await more().click(); await p.getByRole("menuitem").nth(4).waitFor(); out.push(await p.getByRole("menuitem").allInnerTexts()); await wait(400); await p.keyboard.press("Escape"); await p.getByRole("menu").waitFor({ state: "detached" });
    for (const name of ["Export Markdown", "Export JSON", "Export to share (zip)"]) { await more().click(); const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("menuitem", { name }).click()]); out.push(d.suggestedFilename().replace(/ls-[0-9a-f]{12}/, "ls-ID")); }
    return same(out, [["Duplicate", "Export Markdown", "Export JSON", "Export to share (zip)", "Delete"], "ls-ID.md", "ls-ID.json", "recipe-app.zip"]);
  });
  await check("1.12 Duplicate: no question, the toast, the copy in the list", async () => {
    const p = await list(await open()), id = await idOf(p, "Garden calendar copy");
    if (id) await gone(p, id);
    await row(p, "Garden calendar").getByRole("button", { name: "More" }).click(); await p.getByRole("menuitem", { name: "Duplicate" }).click();
    await toast(p, "Duplicated as “Garden calendar copy”"); await row(p, "Garden calendar copy").waitFor(); const out = [await p.getByRole("alertdialog").count(), (await names(p)).length];
    await gone(p, await idOf(p, "Garden calendar copy"));
    return same(out, [0, 6]);
  });
  await check("1.10 star: at once, kept by the server, a refusal puts it back", async () => {
    const p = await list(await open("#/linkshell?sort=name&dir=asc")), out = [], star = (n) => row(p, n).getByRole("button", { name: /star$/i });
    await star("Blank plan").click(); await p.waitForFunction(() => document.querySelector('[aria-label="Remove star"]') && document.querySelectorAll('[aria-label="Remove star"]').length === 2); await wait(400);
    out.push((await projects(p)).find((i) => i.name === "Blank plan").star, await star("Blank plan").getAttribute("aria-label"));
    await star("Blank plan").click(); await wait(600); out.push((await projects(p)).find((i) => i.name === "Blank plan").star);
    await noisy(async () => { await p.route("**/api/linkshell/ls-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.continue())); await star("Blank plan").click(); await toast(p, "Could not save the star."); await wait(300); });
    out.push(await star("Blank plan").getAttribute("aria-label"));
    return same(out, [true, "Remove star", false, "Star"]);
  });
  await check("1.13 L9-R2 Delete asks first, Cancel keeps it, then the toast with Undo, the Trash and its count", async () => {
    const p = await list(await open("#/linkshell?sort=name&dir=asc")), out = [], before = (await api(p, "trash/count")).count, more = () => row(p, "Blank plan").getByRole("button", { name: "More" });
    await more().click(); await p.getByRole("menuitem", { name: "Delete" }).click(); const q = p.getByRole("alertdialog");
    out.push(await q.getByRole("heading").innerText(), await q.locator("[data-slot=dialog-description]").innerText(), await q.getByRole("button").allInnerTexts());
    await q.getByRole("button", { name: "Cancel" }).click(); await q.waitFor({ state: "detached" }); out.push((await names(p)).length);
    await more().click(); await p.getByRole("menuitem", { name: "Delete" }).click(); await q.getByRole("button", { name: "Move to trash" }).click();
    await toast(p, "Deleted “Blank plan”"); await row(p, "Blank plan").waitFor({ state: "detached" }); out.push((await api(p, "trash")).items.some((i) => i.title === "Blank plan" && i.store === "linkshell"), (await api(p, "trash/count")).count - before);
    await p.locator("[data-slot=toast-action]").click(); await row(p, "Blank plan").waitFor(); out.push((await names(p)).length, (await api(p, "trash/count")).count - before);
    return same(out, ["Move to trash", "Move this project to the trash? You can restore it from Trash.", ["Cancel", "Move to trash"], 5, true, 1, 5, 0]);
  });
  await check("1.15 New project: the words, an empty name, Create opens the new project with its Brief; the key opens it", async () => {
    const p = await list(await open()), out = [], dlg = p.getByRole("dialog");
    await p.keyboard.press("Meta+Alt+n"); await dlg.waitFor(); out.push(await dlg.getByRole("heading").innerText(), await dlg.getByLabel("Name").getAttribute("placeholder"), await dlg.getByLabel("What you are building (optional)").getAttribute("placeholder"), await p.evaluate(() => document.activeElement?.getAttribute("placeholder")));
    await dlg.getByRole("button", { name: "Create" }).click(); out.push(await dlg.getByRole("alert").innerText());
    await dlg.getByLabel("Name").fill("Trial plan"); await dlg.getByLabel("What you are building (optional)").fill("A short brief."); await dlg.getByRole("button", { name: "Create" }).click();
    await p.locator("[data-linkshell-project]").waitFor(); const id = (await hash(p)).split("/").pop(), got = await api(p, "linkshell/" + id);
    out.push(got.project.name, Object.values(got.texts)[0]); await gone(p, id);
    return same(out, ["New project", "Personal website", "A one-page portfolio in plain HTML and CSS", "Personal website", "Give the project a name.", "Trial plan", "A short brief."]);
  });
  await check("1.16 Import: not JSON, JSON of another kind, a real export (a NEW project, opened)", async () => {
    const p = await list(await open()), out = [], file = (name, text) => ({ name, mimeType: "application/json", buffer: Buffer.from(text) }), input = p.locator("input[type=file]");
    await noisy(async () => {
      await input.setInputFiles(file("a.json", "not json")); await toast(p, "That file is not a Linkshell export (not valid JSON).");
      await input.setInputFiles(file("b.json", '{"a":1}')); await toast(p, "Could not import: not a FlowlyStack Linkshell export");
    });
    const exported = await (await p.context().request.get(API + "linkshell/" + await idOf(p, "Recipe app") + "/export?format=json")).text();
    await input.setInputFiles(file("c.json", exported)); await toast(p, "Imported as “Recipe app”."); await p.locator("[data-linkshell-project]").waitFor();
    const all = (await projects(p)).filter((i) => i.name === "Recipe app"); out.push(all.length, (await hash(p)).endsWith(all.find((i) => i.steps && i.done === 0)?.id ?? "?"));
    for (const i of all.filter((i) => i.done === 0)) await gone(p, i.id);
    return same(out, [2, true]);
  });
  await check("1.17 states: empty, nothing matches, a failed load with Try again, loading", async () => {
    const p = await open(), out = [];
    await p.route(/\/api\/linkshell\?/, (r) => r.fulfill({ json: { items: [], total: 0, page: 1, page_size: 30, tags: {} } })); await p.reload(); await p.getByText("No projects yet. Press New project to plan your first one.").waitFor(); out.push(await p.getByRole("status").filter({ hasText: "project" }).innerText());
    await p.goto(APP + "?static#/linkshell?q=zz"); await p.getByText("Nothing matches these filters.").waitFor(); await p.unrouteAll(); await p.goto(APP + "?static#/linkshell");
    await noisy(async () => { await p.route(/\/api\/linkshell\?/, (r) => r.fulfill({ status: 500, json: { detail: "down" } })); await p.reload(); await p.getByText("Could not load the projects.").waitFor(); out.push(await p.getByRole("button", { name: "Try again" }).count()); await p.unrouteAll(); await p.getByRole("button", { name: "Try again" }).click(); await list(p); out.push((await names(p)).length); });
    return same(out, ["0 projects", 1, 5]);
  });
  await check("1.18 keys: ⌘⇧S the search, ⌘⌥T the Tags panel, arrows and Enter open a row", async () => {
    const p = await list(await open("#/linkshell?sort=name&dir=asc")), out = [];
    await p.keyboard.press("Meta+Shift+s"); out.push(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")));
    await p.keyboard.press("Meta+Alt+t"); await p.getByRole("dialog", { name: "Tags" }).waitFor(); out.push(true); await p.keyboard.press("Escape"); await p.getByRole("dialog", { name: "Tags" }).waitFor({ state: "detached" });
    await p.keyboard.press("Meta+Shift+s"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.locator("[data-linkshell-project]").waitFor();
    out.push((await hash(p)) === "#/linkshell/" + await idOf(p, "Garden calendar"));
    return same(out, ["Search projects and blocks", true, true]);
  });
  await check("1.19 ⌘K: New Linkshell project and the projects by name, from this list and from another page", async () => {
    const p = await list(await open()), out = [], dlg = p.getByRole("dialog", { name: "Command palette" });
    await p.keyboard.press("Meta+k"); await dlg.waitFor(); await p.keyboard.type("linkshell"); await wait(300); out.push((await dlg.getByRole("option").allInnerTexts()).map((t) => t.replace(/\s+/g, " ")).sort());
    await p.keyboard.press("Escape"); await p.goto(APP + "?static#/trash"); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
    await p.keyboard.press("Meta+k"); await p.keyboard.type("new linkshell"); await p.keyboard.press("Enter"); await p.getByRole("dialog", { name: "New project" }).waitFor(); out.push(await hash(p));
    return same(out, [["Blank plan Linkshell project Action", "Garden calendar Linkshell project Action", "Lantern plan Linkshell project Action", "Linkshell Workspace Page", "New Linkshell project Linkshell Action", "Personal website Linkshell project Action", "Recipe app Linkshell project Action"], "#/linkshell"]);
  });
  await check("1.20 the list does not change by itself: a project added through the API shows after a reload", async () => {
    const p = await list(await open()), out = [];
    const made = await api(p, "linkshell", { method: "POST", data: { name: "Added by an agent" } }); await wait(3000); out.push((await names(p)).length);
    await p.reload(); await list(p); out.push((await names(p)).length); await gone(p, made.project.id);
    return same(out, [5, 6]);
  });
  await check("L9-R1 the pager: 30 a page, shown only above one page, the page in the address, a filter goes to page 1, a missing page becomes the last", async () => {
    const p = await open(), ids = [], out = [];
    for (let i = 0; i < 31; i++) ids.push((await api(p, "linkshell", { method: "POST", data: { name: "Bulk " + String(i).padStart(2, "0") } })).project.id);
    await p.reload(); await list(p); const pager = p.getByRole("navigation", { name: "Pagination" });
    out.push((await names(p)).length, await p.getByRole("status").filter({ hasText: "project" }).innerText(), await pager.locator("[aria-current=page]").innerText());
    await pager.getByRole("button", { name: "2" }).click(); await p.waitForFunction(() => location.hash === "#/linkshell?page=2"); await wait(300); out.push((await names(p)).length);
    await p.getByRole("searchbox", { name: "Search projects and blocks" }).fill("bulk"); await p.waitForFunction(() => location.hash === "#/linkshell?q=bulk"); await wait(300); out.push((await names(p)).length, await pager.locator("[aria-current=page]").innerText());
    await p.goto(APP + "?static#/linkshell?page=9"); await p.waitForFunction(() => location.hash === "#/linkshell?page=2"); out.push(await hash(p));
    for (const id of ids) await gone(p, id);
    await p.goto(APP + "?static#/linkshell"); await list(p); await p.waitForFunction(() => !document.querySelector("nav[aria-label=Pagination]")); out.push(await pager.count());
    return same(out, [30, "36 projects", "1", 6, 30, "1", "#/linkshell?page=2", 0]);
  });
  await check("1.22 L9-R3 narrow and short windows: no sideways scroll, the bar and its words have the row's width", async () => {
    const out = [];
    for (const [width, height] of [[400, 850], [1180, 560]]) {
      const p = await list(await open("#/linkshell", { viewport: { width, height } })), m = await p.evaluate(() => { const r = document.querySelector("[data-progress]"), li = r.closest("li"); return [document.documentElement.scrollWidth <= innerWidth, r.getBoundingClientRect().width / li.getBoundingClientRect().width > 0.75, r.querySelector("span.hint").getBoundingClientRect().height < 24]; });
      out.push(m);
    }
    return same(out, [[true, true, true], [true, true, true]]);
  });
  await check("the real build has no test parts on the list or on a project's address", async () => {
    const p = await list(await open());
    const q = await open("#/linkshell/" + await idOf(p, "Recipe app")); await q.locator("[data-linkshell-project]").waitFor();
    return same([await p.getByRole("heading", { level: 2, name: /^For testing only/ }).count(), await q.getByRole("heading", { level: 2, name: /^For testing only/ }).count(), await q.getByText("This page is not rebuilt yet.").count()], [0, 0, 0]);
  });
  await check("day and night: the page draws in both, and the thumbnail colours follow the mode", async () => {
    const out = [];
    for (const colorScheme of ["light", "dark"]) { const p = await list(await open("#/linkshell", { colorScheme })); out.push(await row(p, "Personal website").locator("svg rect").last().evaluate((r) => getComputedStyle(r).fill)); }
    return same(out[0] !== out[1], true);
  });
}
