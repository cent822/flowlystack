// Settings, stage 2 step 4: MCP. The numbers are the lines of the agreed list (react-stage2-checklist.md). It has its own throwaway server
// (8387, the real build on 5189). An "agent" here is a plain request to that server's /mcp with a token made in the check. A refused token
// counts like a wrong password for this address, so only one check sends refused ones, two of them, and it is the last that needs the server.
import { readFileSync } from "node:fs";
import { check, noisy, outside, problems, same, serveApp, serveBackend, signedIn, window_ } from "./setup.mjs";

await serveBackend(8387);
await serveApp(8387, 5189, false);
const APP = "http://127.0.0.1:5189/", API = APP + "api/", MCP = "http://127.0.0.1:8387/mcp";
const first = problems.length;

const at = (p, name) => p.waitForFunction((n) => document.querySelector("#set-title")?.textContent === n, name);
const row = (p, id) => p.locator(`[data-row="${id}"]`);
const sw = (p, id) => row(p, id).getByRole("switch");
const beside = (p, id) => row(p, id).getByRole("status").first();
const says = (l, text) => l.getByText(text, { exact: true }).waitFor();
const gone = (l) => l.waitFor({ state: "detached" });
const toast = (p, text) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-title]").getByText(text, { exact: true }).waitFor();
const toastUndo = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-action]").click();
const dialog = (p) => p.getByRole("dialog"), question = (p) => p.getByRole("alertdialog");
const words = (p) => question(p).locator("[data-slot=dialog-description]").innerText();
const red = (p) => question(p).locator("[data-slot=dialog-footer] button").last().evaluate((e) => e.classList.contains("bg-destructive"));
const answer = async (p, name) => { await question(p).getByRole("button", { name, exact: true }).click(); await gone(question(p)); };
const card = (p, name) => p.locator("[data-token]").filter({ has: p.locator("strong").getByText(name, { exact: true }) });
const entry = (p, title) => p.locator("[data-act]").filter({ hasText: `“${title}”` });
const press = (l, name) => l.getByRole("button", { name, exact: true }).click();
const setup = (p) => row(p, "connect").locator("pre");
const pickClient = (p, name) => press(row(p, "connect"), name);
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "nothing" : e.id === "set-title" ? "title" : e.textContent || e.tagName; });
const focused = (p, what) => p.waitForFunction((w) => { const e = document.activeElement; return (e.id === "set-title" ? "title" : e.textContent) === w; }, what, { timeout: 3000 }).then(() => true, async () => `wanted ${what}, got ${await active(p)}`);
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (p, method, path, data) => { const r = await p.context().request.fetch(API + path, { method, data, headers: { Origin: APP.slice(0, -1) } }); if (!r.ok()) throw new Error(`${path}: ${r.status()} ${await r.text()}`); return r.json(); };
const tokens = async (p) => (await call(p, "GET", "auth/mcp-tokens")).tokens;
const make = (p, name, scope = "read") => call(p, "POST", "auth/mcp-tokens", { name, scope });
const count = (p) => p.locator("[data-count]").textContent({ timeout: 300 }).catch(() => "");
const counted = (p, n) => p.waitForFunction((w) => (document.querySelector("[data-count]")?.textContent ?? "") === w, n);

/** What an agent does: the status, and the answer of the tool. */
async function agent(token, name, args = {}) {
  const r = await fetch(MCP, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: name ? "tools/call" : "tools/list", params: name ? { name, arguments: args } : {} }) });
  const b = await r.json().catch(() => ({}));
  if (!name) return { status: r.status, tools: b.result?.tools.length };
  const text = b.result?.content[0].text;
  if (!b.result || b.result.isError) throw new Error(`${name}: ${r.status} ${text ?? JSON.stringify(b)}`);
  return JSON.parse(text);
}
/** The section, with MCP on, no tokens and no activity, unless the check says otherwise. `before` runs when the server is ready and the section is not open yet. */
async function open({ on = true, hidden = false, options, before, query = "" } = {}) {
  const p = await signedIn(`${query}#/settings/about`, options, APP);
  await call(p, "PUT", "settings/mcp", { enabled: on, share_hidden: hidden });
  for (const t of await tokens(p)) await call(p, "DELETE", "auth/mcp-tokens/" + t.id);
  await call(p, "DELETE", "mcp/activity"); await call(p, "DELETE", "trash");
  p.extra = await before?.(p);
  await to(p, "mcp");
  return p;
}
async function to(p, section) { await p.evaluate((h) => { location.hash = h; }, `#/settings/${section}`); await at(p, section === "mcp" ? "MCP" : section[0].toUpperCase() + section.slice(1)); await p.locator("[data-row]").first().waitFor(); if (section === "mcp") await p.waitForFunction(() => !document.querySelector("main").textContent.includes("Looking…")); }
/** Presses New token, checks nothing, and closes the dialog. */
async function fresh(p) { await press(p, "New token"); await dialog(p).waitFor(); const t = await dialog(p).locator("code").innerText(); await press(dialog(p), "I saved it"); await gone(dialog(p)); return t; }

/** The released app's explanations and setup texts (tests/mcp-0.2.3.json, made once from tag v0.2.3). The setup texts are templates: @URL@, @TOKEN@, @PYTHON@ and @BRIDGE@ are filled in here, as JSON text inside the JSON clients. */
const FROZEN = JSON.parse(readFileSync("tests/mcp-0.2.3.json", "utf8")).clients;
const todayNotes = Object.fromEntries(Object.entries(FROZEN).map(([k, v]) => [k, v.note]));
const todaySetup = (client, token, info = {}) => {
  const json = client !== "code", put = (v) => (json ? JSON.stringify(v).slice(1, -1) : v), c = FROZEN[client];
  return (token ? c.setup : c.withoutToken).replaceAll("@URL@", put(APP + "mcp")).replaceAll("@TOKEN@", put(token ?? "")).replaceAll("@PYTHON@", put(info?.python || "python3")).replaceAll("@BRIDGE@", put(info?.bridge || "backend/mcp_stdio.py"));
};
const CLIENTS = [["code", "Claude Code"], ["desktop", "Claude Desktop"], ["other", "Other apps"]];

// ---- 4.1 the switches
await check("4.1 Let agents use FlowlyStack works at once: its text, the messages, /mcp answers 404 while it is off; no Save bar", async () => {
  const p = await open({ on: false }), out = [await sw(p, "switch").getAttribute("aria-checked"), await beside(p, "switch").innerText(), (await agent("none")).status];
  await sw(p, "switch").click(); await toast(p, "MCP is on. Make a token next."); out.push(await beside(p, "switch").innerText(), (await call(p, "GET", "settings")).sections.mcp.enabled);
  const t = await make(p, "Koi", "write"); out.push((await agent(t.token)).status); await to(p, "about"); await to(p, "mcp"); out.push(await beside(p, "switch").innerText());
  await sw(p, "switch").click(); await toast(p, "MCP is off. Agents are turned away."); out.push(await beside(p, "switch").innerText(), (await agent(t.token)).status);
  await sw(p, "switch").click(); await toast(p, "MCP is on."); out.push(await p.getByRole("button", { name: "Save", exact: true }).count());
  return same(out, ["false", "Off", 404, "On · 27 read tools + 5 write (no token may write yet)", true, 200, "On · 27 read tools + 5 write", "Off", 404, 0]);
});
await check("4.1 Share hidden Lattice runs works at once, and leaves the other switch alone", async () => {
  const p = await open(), out = [await beside(p, "hidden").innerText()], stored = async () => { const { enabled, share_hidden } = (await call(p, "GET", "settings")).sections.mcp; return { enabled, share_hidden }; }; await sw(p, "hidden").click(); await toast(p, "Agents can now read hidden Lattice runs."); out.push(await beside(p, "hidden").innerText(), await stored());
  await sw(p, "hidden").click(); await toast(p, "Hidden Lattice runs are kept from agents."); out.push(await beside(p, "hidden").innerText(), await stored());
  return same(out, ["Kept from agents", "Shared with agents", { enabled: true, share_hidden: true }, "Kept from agents", { enabled: true, share_hidden: false }]);
});
await check("4.1 a refused change goes back and says why; a second press waits for the first", () => noisy(async () => {
  const p = await open({ on: false }), out = []; let release, n = 0;
  await p.route("**/api/settings/mcp", async (r) => { n++; await new Promise((ok) => { release = ok; }); return r.fulfill({ status: 500, json: { detail: "The disk is full." } }); });
  await sw(p, "switch").click(); await p.waitForFunction(() => document.querySelector("[role=switch]").getAttribute("aria-checked") === "true"); await sw(p, "switch").click(); await wait(200); out.push(n, await sw(p, "switch").getAttribute("aria-checked")); release();
  await toast(p, "Could not change it: The disk is full."); out.push(await sw(p, "switch").getAttribute("aria-checked"), await beside(p, "switch").innerText()); await p.unroute("**/api/settings/mcp");
  await p.route("**/api/settings/mcp", (r) => r.abort()); await sw(p, "hidden").click(); await toast(p, "Could not change it: Couldn't reach FlowlyStack. Check that it is running."); out.push(await sw(p, "hidden").getAttribute("aria-checked"));
  return same(out, [1, "true", "false", "Off", "false"]);
}));
for (const width of [1600, 1000, 400]) await check(`4.1 the switch does not move when its text changes (${width} wide)`, async () => {
  const p = await open({ on: false, options: { viewport: { width, height: 900 } } }), box = async () => { const b = await sw(p, "switch").boundingBox(); return [b.x, b.y]; }, before = await box();
  await sw(p, "switch").click(); await p.getByText(/^On · /).waitFor(); await settled(p); return same(await box(), before);
});

// ---- 4.2 the address
await check("4.2 the address follows the page, on two addresses, and Copy copies it", async () => {
  const out = [];
  for (const base of [APP, APP.replace("127.0.0.1", "localhost")]) {
    const p = await signedIn("?static#/settings/mcp", { permissions: ["clipboard-read", "clipboard-write"] }, base); await at(p, "MCP"); await row(p, "endpoint").waitFor();
    await press(row(p, "endpoint"), "Copy"); out.push(await row(p, "endpoint").locator("code").innerText() === base + "mcp", await p.evaluate(() => navigator.clipboard.readText()) === base + "mcp", (await setup(p).innerText()).includes(` ${base}mcp `));
  }
  for (let i = outside.length - 1; i >= 0; i--) if (outside[i].startsWith("http://localhost:5189/")) outside.splice(i, 1);   // this computer too, under its other name
  return same(out, Array(6).fill(true));
});

// ---- 4.3 a new token
await check("4.3 New token: shown once, Esc and a click outside do nothing, Copy; afterwards it is in no storage, address or answer, only in the setup text", async () => {
  const p = await open({ options: { permissions: ["clipboard-read", "clipboard-write"] } }), out = [], answers = []; p.on("response", async (r) => { if (r.url().includes("/api/") && !r.url().endsWith("/stream") && r.request().method() === "GET") answers.push(await r.text().catch(() => "")); });
  out.push(await row(p, "tokens").getByText(/^No tokens yet\. Press New token\./).count()); await press(p, "New token"); await dialog(p).waitFor(); await settled(p);
  const token = await dialog(p).locator("code").innerText(); out.push(/^fls_[\w-]{43}$/.test(token), await dialog(p).getByRole("heading").innerText(), await dialog(p).getByRole("button").allInnerTexts(), await dialog(p).getByText("Token 1 · read only", { exact: true }).count(), (await active(p)).startsWith("Copy"));
  await p.keyboard.press("Escape"); await p.mouse.click(5, 5); await wait(300); out.push(await dialog(p).count()); await press(dialog(p), "Copy"); out.push(await p.evaluate(() => navigator.clipboard.readText()) === token);
  await press(dialog(p), "I saved it"); await gone(dialog(p)); await toast(p, "The setup text below now contains the token."); out.push(await focused(p, "New token"));
  out.push((await setup(p).innerText()).includes(token), await p.getByText("This text contains the token “Token 1” you just made. It is forgotten when you leave this page.").count(), (await agent(token)).status, (await agent(token)).tools);
  await press(row(p, "activity"), "Refresh"); await wait(300); const rest = await p.evaluate(() => { const c = document.documentElement.cloneNode(true); c.querySelector("[data-row=connect]").remove(); return c.outerHTML + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + location.href; });
  out.push(rest.includes(token), answers.length > 0 && answers.some((a) => a.includes(token)), await card(p, "Token 1").locator("code").innerText() === `fls_…${token.slice(-4)}`);
  return same(out, [1, true, "Your new token", ["Copy", "I saved it"], 1, true, 1, true, true, true, 1, 200, 27, false, false, true]);
});
await check("4.3 the 21st token is refused in the server's words, and no dialog opens", () => noisy(async () => {
  const p = await open({ before: async (p) => { for (let i = 1; i <= 20; i++) await make(p); } }); const out = [await p.locator("[data-token]").count()];
  await press(p, "New token"); await toast(p, "Could not make a token: Up to 20 tokens. Revoke one you no longer use."); out.push(await dialog(p).count(), await p.locator("[data-token]").count());
  return same(out, [20, 0, 20]);
}));

// ---- 4.4 the cards
await check("4.4 a card: name, chip, last letters, when it was made and used; Allow writing asks, Make read-only does not; the agent's tools follow", async () => {
  const p = await open({ before: (p) => make(p, "<b>Koi</b> desk") }), c = card(p, "<b>Koi</b> desk"), out = [], chip = () => c.locator("[data-slot=badge]").allInnerTexts(), t = p.extra.token;
  out.push(await chip(), await c.locator("p").innerText(), await c.getByRole("button").allInnerTexts(), (await agent(t)).tools); await press(c, "Allow writing");
  out.push(await question(p).getByRole("heading").innerText(), (await words(p)).startsWith("An agent that uses this token will be able to save new prompts, new versions of your Studio prompts,"), await red(p)); await answer(p, "Cancel"); out.push(await chip(), await focused(p, "Allow writing"));
  await press(c, "Allow writing"); await answer(p, "Allow writing"); await toast(p, "This token can now save things."); out.push(await chip(), (await agent(t)).tools, await focused(p, "Make read-only"), await beside(p, "switch").innerText());
  await press(c, "Make read-only"); await toast(p, "This token is read-only again."); out.push(await question(p).count(), await chip(), (await agent(t)).tools, await beside(p, "switch").innerText());
  await to(p, "about"); await to(p, "mcp"); out.push(await c.locator("p").innerText());
  return same(out, [["Read only"], "Made just now · never used", ["Allow writing", "Rename", "Regen", "Revoke"], 27, "Allow <b>Koi</b> desk to write?", true, false, ["Read only"], true, ["Read and write"], 32, true, "On · 27 read tools + 5 write", 0, ["Read only"], 27, "On · 27 read tools + 5 write (no token may write yet)", "Made just now · last used just now"]);
});
await check("4.4 S6 Rename: the old name is selected; an empty and a refused one keep what was typed; saved, also in the line about the new token", () => noisy(async () => {
  const p = await open(), out = []; await fresh(p); const c = card(p, "Token 1"), f = dialog(p).getByLabel("Name"), selected = () => f.evaluate((e) => e === document.activeElement && e.value.slice(e.selectionStart, e.selectionEnd) === e.value);
  await press(c, "Rename"); await dialog(p).waitFor(); await settled(p); out.push(await f.inputValue(), await selected()); await f.fill("   "); await p.keyboard.press("Enter"); await says(dialog(p), "Give the token a name.");
  await p.route("**/api/auth/mcp-tokens/*", (r) => r.fulfill({ status: 400, json: { detail: "A token name is 1 to 60 characters." } })); await f.fill("Koi laptop"); await p.keyboard.press("Enter"); await says(dialog(p), "A token name is 1 to 60 characters."); out.push(await f.inputValue(), await selected());
  await p.unroute("**/api/auth/mcp-tokens/*"); await p.keyboard.press("Enter"); await gone(dialog(p)); await says(card(p, "Koi laptop"), "Koi laptop"); out.push(await focused(p, "Rename"), (await tokens(p)).map((t) => t.name), await p.getByText(/^This text contains the token “Koi laptop”/).count());
  await press(card(p, "Koi laptop"), "Rename"); await f.fill("Other"); await p.keyboard.press("Escape"); await gone(dialog(p)); out.push((await tokens(p))[0].name);
  return same(out, ["Token 1", true, "Koi laptop", true, true, ["Koi laptop"], 1, "Koi laptop"]);
}));
await check("4.4 a token that was revoked elsewhere: the reason, and the list is right again", () => noisy(async () => {
  const p = await open({ before: (p) => make(p, "Gone") }); await call(p, "DELETE", "auth/mcp-tokens/" + p.extra.id); await press(card(p, "Gone"), "Allow writing"); await answer(p, "Allow writing"); await toast(p, "Could not change it: unknown token"); await gone(card(p, "Gone"));
}));

// ---- 4.5 4.6 4.7 connecting a client
await check("4.5 the explanations and the three texts are today's, character for character, with and without a token; Copy copies them", async () => {
  const p = await open({ options: { permissions: ["clipboard-read", "clipboard-write"] } }), info = await call(p, "GET", "mcp/info"), bad = [];
  for (const token of [null, await fresh(p)]) {
    if (token === null) await to(p, "about").then(() => to(p, "mcp")); else if (!(await setup(p).innerText()).includes(token)) await fresh(p);
    const tok = token === null ? null : /fls_[\w-]+/.exec(await setup(p).textContent())[0];
    for (const [id, name] of CLIENTS) {
      await pickClient(p, name); const got = await setup(p).textContent(), want = todaySetup(id, tok, info), note = await row(p, "connect").locator("[data-note]").textContent(); await press(row(p, "connect"), "Copy");
      if (got !== want || await p.evaluate(() => navigator.clipboard.readText()) !== want) bad.push([id, got, want]); if (note !== todayNotes[id]) bad.push([id, note, todayNotes[id]]);
      if (got.includes("YOUR_TOKEN") !== (tok === null)) bad.push([id, "token"]);
    }
  }
  return same(bad, []);
});
await check("4.6 the token is forgotten: another section, another page, reload, Revoke; a regenerated one takes its place", async () => {
  const p = await open(), out = [], has = async () => [/Bearer fls_/.test(await setup(p).textContent()), await p.locator("[data-fresh]").count()];
  await fresh(p); out.push(await has()); await to(p, "about"); await to(p, "mcp"); out.push(await has());
  await fresh(p); await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await to(p, "mcp"); out.push(await has());
  await fresh(p); await p.reload(); await at(p, "MCP"); await setup(p).waitFor(); out.push(await has());
  await fresh(p); await press(card(p, "Token 1"), "Revoke"); await answer(p, "Revoke"); await toast(p, "Token revoked."); out.push(await has()); await press(card(p, "Token 4"), "Revoke"); await answer(p, "Revoke"); await gone(card(p, "Token 4")); out.push(await has());
  return same(out, [[true, 1], [false, 0], [false, 0], [false, 0], [true, 1], [false, 0]]);
});
await check("4.7 the warnings: MCP is off, another computer (only for Claude Desktop), an address that is not encrypted; amber, with an icon", async () => {
  const p = await open({ on: false }), strips = (q) => row(q, "connect").locator("p[role=status]"), out = [], off = "MCP is switched off above, so a client cannot connect yet.";
  out.push(await strips(p).allInnerTexts(), await strips(p).evaluate((e) => [getComputedStyle(e).color, e.querySelectorAll("svg").length])); await sw(p, "switch").click(); await toast(p, "MCP is on. Make a token next."); out.push(await strips(p).count());
  await p.route("**/api/mcp/info", async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), local: false } })); await to(p, "about"); await to(p, "mcp"); out.push(await strips(p).count()); await pickClient(p, "Claude Desktop"); out.push(await strips(p).allInnerTexts()); await pickClient(p, "Other apps"); out.push(await strips(p).count());
  // the same page under a made-up address on another computer: every request is answered from here
  const c = await window_(), far = "http://koi.example/", from = outside.length; const login = await c.request.post(APP + "api/auth/login", { data: { username: "tester", password: "koi-pond-test" } }); if (!login.ok()) throw new Error("sign in failed");
  const cookie = (await c.cookies(APP)).map((x) => `${x.name}=${x.value}`).join("; ");
  await c.route(far + "**", async (r) => { const a = await c.request.get(APP + r.request().url().slice(far.length), { headers: { Cookie: cookie } }); return r.fulfill({ status: a.status(), headers: a.headers(), body: await a.body() }); });
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); }); const q = await c.newPage(); await q.goto(far + "?static#/settings/mcp"); await at(q, "MCP"); await setup(q).waitFor();
  out.push(await strips(q).allInnerTexts(), await row(q, "endpoint").locator("code").innerText()); outside.splice(from, outside.length, ...outside.slice(from).filter((u) => !u.startsWith(far)));
  return same(out, [[off], ["rgb(138, 90, 0)", 1], 0, 0, ["You opened FlowlyStack from another computer. The paths below are on the computer that runs FlowlyStack, and Claude Desktop runs the bridge on its own computer. Copy backend/mcp_stdio.py there and change the two paths, or use Claude Code or another app that takes an address."], 0,
    ["This address is not encrypted. Before a token crosses a network, open FlowlyStack through your HTTPS proxy and copy the setup from there."], far + "mcp"]);
});

// ---- 4.8 the activity
/** One entry of each kind, the newest last: a prompt, a version of it, a project, a Lattice run. */
async function work(p) {
  const { token } = await make(p, "Pond agent", "write");
  const prompt = await agent(token, "studio_create", { text: "The carp Alba guards the north pond.", title: "Carp <b>notes</b>" });
  await agent(token, "studio_save_version", { id: prompt.id, text: "The carp Alba guards the south pond." });
  const project = await agent(token, "linkshell_create_project_from_plan", { plan: { name: "Pond plan", phases: [{ title: "Dig", prompts: [{ key: "a", title: "Dig", text: "Dig a pond." }] }] } });
  for (let i = 0; ; i++) {   // Lattice builds its base layer by itself, a moment after the start
    try { await agent(token, "graph_add", { entities: [{ name: "Alba", kind: "other" }], edges: [{ type: "mentions", to: "Alba", item: prompt.id, quote: "carp Alba guards" }] }); break; } catch (e) { if (i > 40) throw e; await wait(250); }
  }
  return { token, prompt, project };
}
const what = (p) => p.locator("[data-act] strong").allInnerTexts();
await check("4.8 one entry of each kind, newest first: what, title (as text), when, which token; Open goes to its page", async () => {
  const p = await open({ before: work }), out = [await what(p), await entry(p, "Pond plan").locator("p").innerText(), await entry(p, "Pond plan").locator("[data-slot=button]").allInnerTexts(), await p.locator("main b").count()];
  out.push(await p.locator("[data-act] a").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), await (async () => { await entry(p, "Pond plan").getByText("Open", { exact: true }).click(); await p.waitForFunction(() => location.hash.startsWith("#/linkshell/")); return true; })());
  const studio = "#/studio/" + p.extra.prompt.id;
  return same([out[0].slice(1), /^Added to Lattice \(entities and links\) “1 entit/.test(out[0][0]), ...out.slice(1)], [["Created Linkshell project “Pond plan”", "Saved a new version of Studio prompt “Carp <b>notes</b>”", "Created Studio prompt “Carp <b>notes</b>”"], true, "just now · token Pond agent", ["Open", "Undo", "Delete"], 0, ["#/lattice", "#/linkshell/" + p.extra.project.id, studio, studio], true]);
});
await check("4.8 S2 Undo: the server's words, the chip, the Trash count; Undo and Open are gone and the focus is on Delete; a second one elsewhere and an edited prompt are refused", () => noisy(async () => {
  const p = await open({ before: work }), out = [], version = entry(p, "Carp <b>notes</b>").first(), made = entry(p, "Carp <b>notes</b>").last(), project = entry(p, "Pond plan"), toTrash = "Moved to the Trash. Restore it there if you change your mind.";
  await call(p, "PUT", `studio/${p.extra.prompt.id}/text`, { text: "Edited by hand.", message: "mine" }); await press(version, "Undo"); await toast(p, "The prompt was edited after the agent's version, so nothing was changed. Use its version history to go back."); await wait(200); out.push(await active(p), await version.getByText("Undone").count(), await count(p));
  await press(project, "Undo"); await toast(p, toTrash); await counted(p, "1"); await project.getByText("Undone", { exact: true }).waitFor(); out.push(await focused(p, "Delete"), await project.locator("[data-slot=button]").allInnerTexts(), await project.locator("p").innerText());
  await press(p.locator("[data-act]").first(), "Undo"); await toast(p, "Hidden everywhere in Lattice. Nothing was deleted."); await counted(p, "1");
  const id = await made.getAttribute("data-act"); await call(p, "POST", `mcp/activity/${id}/undo`); await press(made, "Undo"); await toast(p, "That was already undone."); await made.getByText("Undone", { exact: true }).waitFor(); out.push(await focused(p, "Delete"));
  return same(out, ["Undo", 0, "", true, ["Delete"], `just now · token Pond agent · ${toTrash}`, true]);
}));
await check("4.8 S2 Delete takes a line off the list only; the message's Undo puts it back, also after the section was left", async () => {
  const p = await open({ before: work }), out = [], all = await what(p); await press(entry(p, "Pond plan"), "Delete"); await toast(p, "Removed from the list. The prompt or project stays."); await gone(entry(p, "Pond plan")); out.push(await focused(p, "title"), (await call(p, "GET", "trash/count")).count, (await call(p, "GET", "linkshell/" + p.extra.project.id)).project.name);
  await toastUndo(p); await entry(p, "Pond plan").waitFor(); out.push(same(await what(p), all)); await press(entry(p, "Pond plan"), "Delete"); await gone(entry(p, "Pond plan")); await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();
  await Promise.all([p.waitForResponse((r) => r.url().endsWith("/activity/restore") && r.ok()), toastUndo(p)]); await wait(200); out.push(await p.locator("[data-slot=toast-popup][data-type=error]").count()); await to(p, "mcp"); out.push(same(await what(p), all));
  return same(out, [true, 0, "Pond plan", true, 0, true]);
});
await check("4.8 S9 Delete all with 34 entries: 30 are shown, the question says the whole list, the message has the real number, and its Undo brings all back; Cancel keeps", async () => {
  const p = await open({ before: async (p) => { const { token } = await make(p, "Pond agent", "write"); for (let i = 1; i <= 34; i++) await agent(token, "studio_create", { text: `Made-up prompt ${i}`, title: `Fish ${i}` }); } }), all = async () => (await call(p, "GET", "mcp/activity?limit=100")).items.length, out = [await p.locator("[data-act]").count()];
  const clear = () => press(row(p, "activity"), "Delete all"); await clear(); out.push(await question(p).getByRole("heading").innerText(), await words(p), await red(p)); await answer(p, "Cancel"); out.push(await all(), await focused(p, "Delete all"));
  await clear(); await answer(p, "Delete all"); await toast(p, "Cleared 34 entries. The prompts and projects stay."); await row(p, "activity").getByText(/^Nothing yet\. When an agent/).waitFor(); out.push(await all(), await focused(p, "title"), await row(p, "activity").getByRole("button").allInnerTexts()); await toastUndo(p); await entry(p, "Fish 34").waitFor(); out.push(await all());
  return same(out, [30, "Delete all agent activity?", "This clears the whole list, also older entries that are not shown here, and their Undo buttons. The prompts and projects agents made are not touched (find them in Studio, Linkshell or the Trash). You can undo this right after.", true, 34, true, 0, true, ["Refresh"], 34]);
});
await check("4.8 Refresh shows what an agent did meanwhile; when it fails the list stays and a message says why", () => noisy(async () => {
  const p = await open({ before: (p) => make(p, "Pond agent", "write") }); await agent(p.extra.token, "studio_create", { text: "Late prompt", title: "Late" }); await press(row(p, "activity"), "Refresh"); await entry(p, "Late").waitFor();
  await p.route("**/api/mcp/activity", (r) => r.abort()); await press(row(p, "activity"), "Refresh"); await toast(p, "Could not load the activity: Couldn't reach FlowlyStack. Check that it is running."); return same(await entry(p, "Late").count(), 1);
}));

// ---- S3
for (const [name, path, text, section, good] of [["tokens", "**/api/auth/mcp-tokens", "Could not load the tokens.", "tokens", "Pond agent"], ["activity", "**/api/mcp/activity", "Could not load the agent activity.", "activity", "Created Studio prompt “Reed”"], ["setup text", "**/api/mcp/info", "Could not load the setup text.", "connect", ""]])
  await check(`S3 the ${name} can't be loaded: only that part says so; Try again fails, then helps, and the focus goes to the title`, () => noisy(async () => {
    const p = await open({ before: async (p) => { const t = await make(p, "Pond agent", "write"); await agent(t.token, "studio_create", { text: "Reed", title: "Reed" }); } }), out = []; let fail = true; await p.route(path, (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
    await to(p, "about"); await to(p, "mcp"); if (section === "connect") await pickClient(p, "Claude Desktop"); await says(row(p, section), text);
    out.push(await p.getByRole("button", { name: "Try again" }).count(), await card(p, "Pond agent").count(), await entry(p, "Reed").count(), await p.getByText(/^(No tokens yet|Nothing yet)/).count(), await beside(p, "switch").innerText(), await setup(p).count()); if (section === "connect") { await pickClient(p, "Claude Code"); out.push(await setup(p).textContent() === todaySetup("code")); await pickClient(p, "Claude Desktop"); }
    await press(p, "Try again"); await focused(p, "Try again").then((r) => out.push(r)); fail = false; await press(p, "Try again"); await says(row(p, section), good || "Claude Desktop").catch(() => {}); if (section === "connect") await setup(p).waitFor(); out.push(await focused(p, "title"), await p.getByRole("button", { name: "Try again" }).count());
    const on = "On · 27 read tools + 5 write"; return same(out, [1, section === "tokens" ? 0 : 1, section === "activity" ? 0 : 1, 0, section === "connect" ? "On" : on, section === "connect" ? 0 : 1, ...(section === "connect" ? [true] : []), true, true, 0]);
  }));

// ---- look
for (const [width, height] of [[1180, 620], [960, 530], [720, 400]]) await check(`dialogs fit at ${width} x ${height}, by day and night`, async () => {
  const out = [], fits = (l, n) => l.evaluate((d, n) => { const r = d.getBoundingClientRect(), b = [...d.querySelectorAll("[data-slot=dialog-footer] button")].map((x) => x.getBoundingClientRect()); return r.top >= 0 && r.bottom <= innerHeight && b.length === n && b.every((x) => x.top >= 0 && x.bottom <= innerHeight && x.left >= 0 && x.right <= innerWidth); }, n);
  for (const colorScheme of ["light", "dark"]) {
    const p = await open({ before: (p) => make(p, "Koi"), options: { viewport: { width, height }, colorScheme } });
    await press(p, "New token"); await dialog(p).waitFor(); await settled(p); out.push(await fits(dialog(p), 2)); await press(dialog(p), "I saved it"); await gone(dialog(p));
    await press(card(p, "Koi"), "Rename"); await dialog(p).waitFor(); await settled(p); out.push(await fits(dialog(p), 2)); await p.keyboard.press("Escape"); await gone(dialog(p));
    await press(card(p, "Koi"), "Allow writing"); await question(p).waitFor(); await settled(p); out.push(await fits(question(p), 2)); await answer(p, "Cancel");
  }
  return same([...new Set(out)], [true]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) await check(`look at ${width} x ${height}: the page never scrolls sideways, a long setup line scrolls in its box, no text under 12px`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open({ before: async (p) => { await make(p, "Claude Code"); await work(p); }, options: { viewport: { width, height }, colorScheme } });
    for (const [, name] of CLIENTS) {
      await pickClient(p, name); await settled(p);
      out.push(await p.evaluate(() => { const m = document.querySelector("main"); return [document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth, [...m.querySelectorAll("*")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length, [...m.querySelectorAll("[data-row] button, [data-row] pre, [data-row] a, [data-row] [role=group]")].filter((e) => { const b = e.getBoundingClientRect(), box = e.closest("[data-row]").getBoundingClientRect(); return b.right > box.right + 0.5 || b.left < box.left - 0.5; }).length]; }));
      if (process.env.SHOTS) { const h = await p.evaluate(() => document.querySelector("main").scrollHeight + 120); await p.setViewportSize({ width, height: h }); await settled(p); await p.screenshot({ path: `${process.env.SHOTS}/mcp-${name.split(" ")[1]}-${width}-${colorScheme}.png` }); await p.setViewportSize({ width, height }); }
    }
    if (width === 400) { await pickClient(p, "Claude Code"); out.push(await setup(p).evaluate((e) => [e.scrollWidth > e.clientWidth, 0, 0])); }
  }
  return same([...new Set(out.map((x) => JSON.stringify(x)))], [JSON.stringify([true, 0, 0])]);
});

// ---- 4.4 last: these two send refused tokens
await check("4.4 Regen asks, the old token stops at once, the new one is shown once and works, name and place stay; Revoke asks and cuts it off; the focus", async () => {
  const p = await open({ before: async (p) => [await make(p, "Koi", "write"), await make(p, "Carp")] }), out = [], old = p.extra[0].token, names = () => p.locator("[data-token] strong").allInnerTexts();
  await press(card(p, "Koi"), "Regen"); out.push(await question(p).getByRole("heading").innerText(), await words(p), await red(p)); await answer(p, "Cancel"); out.push((await agent(old)).status);
  await press(card(p, "Koi"), "Regen"); await press(question(p), "Regenerate"); await dialog(p).waitFor(); await settled(p); const token = await dialog(p).locator("code").innerText(); out.push(await dialog(p).getByRole("heading").innerText(), await dialog(p).getByText("Koi · read and write", { exact: true }).count(), (await active(p)).startsWith("Copy"));
  await p.keyboard.press("Escape"); await wait(200); out.push(await dialog(p).count()); await press(dialog(p), "I saved it"); await gone(dialog(p)); out.push(await focused(p, "Regen"), (await agent(old)).status, (await agent(token)).tools, await names(), (await setup(p).textContent()).includes(token));
  await press(card(p, "Koi"), "Revoke"); out.push(await question(p).getByRole("heading").innerText(), await words(p), await red(p)); await answer(p, "Revoke"); await toast(p, "Token revoked."); out.push(await focused(p, "title"), await names(), (await agent(token)).status);
  return same(out, ["Regenerate Koi?", "The current token stops working at once. You get a new one to put into the app that uses it. The name stays.", false, 200, "Koi: new token", 1, true, 1, true, 401, 32, ["Koi", "Carp"], true, "Revoke Koi?", "The app using this token stops working at once. You can make a new token any time.", true, true, ["Carp"], 401]);
});
problems.splice(first, problems.length, ...problems.slice(first).filter((m) => !/status of (400|404|409|500).*5189/.test(m)));   // the refusals these checks asked for
