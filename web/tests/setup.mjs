// Starts what the browser checks need: a throwaway FlowlyStack with made-up data (scripts/test_server.py, port 8381), two builds of the app
// in front of it, and a headless browser. The real build (dist, port 5181) is what users get. The test build (dist-test, port 5184) is the same
// app with the test parts of tests/app/ on its pages, for the checks that need something to press, type or leave.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

export const URL_ = "http://127.0.0.1:5181/", TEST_URL = "http://127.0.0.1:5184/";
export const BACKEND = "http://127.0.0.1:8381";
export const USER = "tester", PASSWORD = "koi-pond-test";
const children = [], byPort = new Map();
process.on("exit", () => children.forEach((c) => c.kill()));   // the test server deletes its data when it is stopped

/** One throwaway server. `rich`: more usage, for the Dashboard (test_server.py --rich). `library`: many more prompts (--library). `documents`: about 30 made-up documents in three collections and two saved chats (--documents). `oldApp`: the backend serves the old app (frontend/) at its own address, for a check that compares a React page with the released one. `openSettings`: Settings may change what the environment locks otherwise (test_server.py --open-settings). */
export async function serveBackend(backendPort, openSettings = false, rich = false, library = false, documents = false, empty = false, oldApp = false) {
  const backend = spawn("../.venv/bin/python", ["-u", "../scripts/test_server.py", "--port", String(backendPort), ...(openSettings ? ["--open-settings"] : []), ...(rich ? ["--rich"] : []), ...(library ? ["--library"] : []), ...(documents ? ["--documents"] : []), ...(empty ? ["--empty"] : []), ...(oldApp ? ["--old-frontend"] : [])], { stdio: ["ignore", "pipe", "inherit"] });
  children.push(backend); byPort.set(backendPort, backend);
  await new Promise((ready, fail) => {
    let text = "";
    backend.stdout.on("data", (d) => { text += d; if (text.includes("Stop it with")) ready(); });
    backend.on("exit", () => fail(new Error("The throwaway test server did not start.")));
  });
}
/** One of the two builds, in front of a throwaway server. */
export async function serveApp(backendPort, webPort, testBuild) {
  const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", ...(testBuild ? ["--config", "tests/app/vite.config.ts"] : []), "--port", String(webPort), "--mode", `test-${webPort}`], { stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, FLOWLYSTACK_TEST_PORT: String(backendPort) } });
  children.push(preview); byPort.set(webPort, preview);
  for (let i = 0; !(await fetch(`http://127.0.0.1:${webPort}/`).then((r) => r.ok, () => false)); i++) {
    if (preview.exitCode !== null || i > 100) throw new Error(`The preview server did not start. Is port ${webPort} in use?`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
await serveBackend(8381);
await serveApp(8381, 5181, false);
await serveApp(8381, 5184, true);

/** Stops the server on `port` (a backend or a build) and waits for it, for a file that needs a port which an earlier file is finished with: all of 8380 to 8399 are taken. */
export async function release(port) {
  const c = byPort.get(port);
  byPort.delete(port);
  if (c && c.exitCode === null) await new Promise((done) => { c.on("exit", done); c.kill(); });
}
export const browser = await chromium.launch();
export const problems = [], outside = [];
/** Addresses (like "http://127.0.0.1:8381") a check opens on purpose, the backend itself and not a build in front of it (stage 11: the backend serves the app). A check adds its address, and takes it away when it is finished, so a stray request to a backend stays an outside request. */
export const direct = new Set();
export const count = { ok: 0, bad: 0 };

/** A new browser window (its own cookies), not signed in. */
export async function window_(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: "light", ...options });
  context.setDefaultTimeout(8000);
  context.on("page", (page) => {
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text() + (m.location().url ? ` (${m.location().url})` : "")); });
    page.on("pageerror", (e) => problems.push(String(e)));
    page.on("request", (r) => { if (!/^http:\/\/127\.0\.0\.1:(518[1-9]|519[0-9]|520[01])\//.test(r.url()) && !/^(data|blob):/.test(r.url()) && !direct.has(new URL(r.url()).origin)) outside.push(r.url()); });
  });
  return context;
}
/** The app, signed in without going through the login page (tests/session.mjs tests that page). */
export async function signedIn(query = "", options = {}, base = URL_) {
  const context = await window_(options);
  const r = await context.request.post(base + "api/auth/login", { data: { username: USER, password: PASSWORD } });
  if (!r.ok()) throw new Error("sign in failed: " + r.status());
  await context.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });   // not on the blank first page
  const page = await context.newPage();
  await page.goto(base + query);
  await page.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  return page;
}
/** A Library prompt of the shared server, for checks that need something real to leave unsaved: its address, and its text field (by its
 *  label: behind a question it has no role). */
export const aPrompt = async (p) => "#/prompts/" + (await (await p.context().request.get(new URL("api/prompts?page_size=1", p.url()).href)).json()).items[0].id;
/** The same for a Studio prompt: its address. */
export const aStudioPrompt = async (p) => "#/studio/" + (await (await p.context().request.get(new URL("api/studio?page_size=1", p.url()).href)).json()).items[0].id;
/** A real collection of the shared server with two documents, for the checks that need a deeper page: "Pond notes" with "Water plants.pdf"
 *  and one with a very long name. noShelf() takes it away again, out of the Trash too, so the other checks find the server as it was. */
export const LONG_DOC = "A very long made-up name about a paper boat that sails around the koi pond and comes back before evening.pdf";
export async function aShelf(p) {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin };
  const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
  const request = p.context().request, id = (await json(request.post(api + "collections", { data: { name: "Pond notes" }, headers }))).id;
  const add = async (name) => (await json(request.put(api + `collections/${id}/documents?name=${encodeURIComponent(name)}`, { data: Buffer.from("made up " + name), headers }))).document.id;
  return { id, doc: await add("Water plants.pdf"), long: await add(LONG_DOC) };
}
export async function noShelf(p, shelf) {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin };
  for (const path of ["collections/" + shelf.id, "trash/" + shelf.id]) { const r = await p.context().request.delete(api + path, { headers }); if (!r.ok()) throw new Error(path + " " + r.status()); }
}
/** A Studio prompt made through the API, for a check that needs one with certain words (a long name, accented letters, `<b>`); noMade() takes it away again, out of the Trash too. */
export async function aMade(p, body) {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin }, r = await p.context().request.post(api + "studio", { data: body, headers });
  if (!r.ok()) throw new Error("studio " + r.status());
  return (await r.json()).id;
}
export async function noMade(p, id) {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin };
  for (const path of ["studio/" + id, "trash/" + id]) { const r = await p.context().request.delete(api + path, { headers }); if (!r.ok()) throw new Error(path + " " + r.status()); }
}
/** A Linkshell project made through the API (a check that needs a real project address); noProject() removes it, out of the Trash too. */
export async function aProject(p, name = "Made-up plan") {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin }, r = await p.context().request.post(api + "linkshell", { data: { name }, headers });
  if (!r.ok()) throw new Error("linkshell " + r.status());
  return (await r.json()).project.id;
}
export async function noProject(p, id) {
  const api = new URL("api/", p.url()).href, headers = { Origin: new URL(p.url()).origin };
  for (const path of ["linkshell/" + id, "trash/" + id]) { const r = await p.context().request.delete(api + path, { headers }); if (!r.ok()) throw new Error(path + " " + r.status()); }
}
export const promptText = (p) => p.locator('textarea[aria-label="Prompt text"]');
/** Opens that prompt and types into it; says where that was and what the text had been. */
export async function edited(p, words = "words to keep") {
  const at = await aPrompt(p);
  await p.evaluate((h) => { location.hash = h; }, at);
  const was = await promptText(p).inputValue();
  await promptText(p).fill(words);
  return { at, was };
}
/** The same on the test build. */
export const signedInTest = (query, options) => signedIn(query, options, TEST_URL);
/** The browser itself reports every refused or failed call. Runs `f` and takes those messages off the list; anything else stays a problem. */
export async function noisy(f) {
  const from = problems.length;
  try { return await f(); } finally { problems.push(...problems.splice(from).filter((m) => !/Failed to load resource|net::ERR_|EventSource|Failed to fetch dynamically imported module/.test(m))); }
}
/** The browser itself reports every refused call. Takes exactly `n` of those 401 messages off the list; anything else stays a problem. */
export function expected401(n) {
  for (let i = problems.length - 1; i >= 0; i--) if (/status of 401.*\/api\/trash\/count/.test(problems[i])) problems.splice(i, 1);   // the sidebar asks at every change of page, so sometimes just as the session ends
  const is = (m) => m.includes("status of 401"), found = problems.filter(is).length;
  if (found !== n) throw new Error(`expected ${n} refused calls, the browser reported ${found}: ${problems.filter(is).map((m) => m.slice(-50))}`);
  for (let i = problems.length - 1; i >= 0; i--) if (is(problems[i])) problems.splice(i, 1);
}
export async function stop() {
  await browser.close();
  await Promise.all(children.map((c) => new Promise((done) => { if (c.exitCode !== null || c.signalCode !== null) return done(); c.on("exit", done); c.kill(); })));
}
export async function check(name, run) {
  let result;
  try { result = await run(); } catch (e) { result = String(e).split("\n").slice(0, 6).join(" "); }
  // An open page keeps a live connection and goes on asking the server. Faked answers are let go of first: one that is still being
  // made when its window closes would throw with nobody listening, and end the whole run.
  for (const c of browser.contexts()) {
    for (const p of c.pages()) await p.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
    await c.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
    await c.close().catch(() => {});
  }
  const pass = result === undefined || result === true;
  pass ? count.ok++ : count.bad++;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${pass ? "" : "  -> " + JSON.stringify(result)}`);
}
export const same = (got, want) => JSON.stringify(got) === JSON.stringify(want) || { got, want };
export const press = (p, name) => p.getByRole("button", { name, exact: true }).click();
