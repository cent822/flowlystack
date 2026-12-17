// Starts what the browser checks need: a throwaway FlowlyStack with made-up data (scripts/test_server.py, port 8381), the built app
// in front of it (port 5181), and a headless browser.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

export const URL_ = "http://127.0.0.1:5181/";
export const BACKEND = "http://127.0.0.1:8381";
export const USER = "tester", PASSWORD = "koi-pond-test";
const children = [];
process.on("exit", () => children.forEach((c) => c.kill()));   // the test server deletes its data when it is stopped

/** One throwaway server and the built app in front of it. */
export async function serve(backendPort, webPort) {
  const backend = spawn("../.venv/bin/python", ["-u", "../scripts/test_server.py", "--port", String(backendPort)], { stdio: ["ignore", "pipe", "inherit"] });
  children.push(backend);
  await new Promise((ready, fail) => {
    let text = "";
    backend.stdout.on("data", (d) => { text += d; if (text.includes("Stop it with")) ready(); });
    backend.on("exit", () => fail(new Error("The throwaway test server did not start.")));
  });
  const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(webPort), "--mode", `test-${webPort}`], { stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, FLOWLYSTACK_TEST_PORT: String(backendPort) } });
  children.push(preview);
  for (let i = 0; !(await fetch(`http://127.0.0.1:${webPort}/`).then((r) => r.ok, () => false)); i++) {
    if (preview.exitCode !== null || i > 100) throw new Error(`The preview server did not start. Is port ${webPort} in use?`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
await serve(8381, 5181);

export const browser = await chromium.launch();
export const problems = [], outside = [];
export const count = { ok: 0, bad: 0 };

/** A new browser window (its own cookies), not signed in. */
export async function window_(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: "light", ...options });
  context.setDefaultTimeout(8000);
  context.on("page", (page) => {
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(String(e)));
    page.on("request", (r) => { if (!/^http:\/\/127\.0\.0\.1:518[1-3]\//.test(r.url()) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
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
/** The browser itself reports every refused or failed call. Runs `f` and takes those messages off the list; anything else stays a problem. */
export async function noisy(f) {
  const from = problems.length;
  try { return await f(); } finally { problems.push(...problems.splice(from).filter((m) => !/Failed to load resource|net::ERR_|EventSource/.test(m))); }
}
/** The browser itself reports every refused call. Takes exactly `n` of those 401 messages off the list; anything else stays a problem. */
export function expected401(n) {
  const is = (m) => m.includes("status of 401"), found = problems.filter(is).length;
  if (found !== n) throw new Error(`expected ${n} refused calls, the browser reported ${found}`);
  for (let i = problems.length - 1; i >= 0; i--) if (is(problems[i])) problems.splice(i, 1);
}
export async function stop() {
  await browser.close();
  await Promise.all(children.map((c) => new Promise((done) => { c.on("exit", done); c.kill(); })));
}
export async function check(name, run) {
  let result;
  try { result = await run(); } catch (e) { result = String(e).split("\n").slice(0, 2).join(" "); }
  for (const c of browser.contexts()) await c.close().catch(() => {});   // an open page keeps a live connection and goes on asking the server
  const pass = result === undefined || result === true;
  pass ? count.ok++ : count.bad++;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${pass ? "" : "  -> " + JSON.stringify(result)}`);
}
export const same = (got, want) => JSON.stringify(got) === JSON.stringify(want) || { got, want };
export const press = (p, name) => p.getByRole("button", { name, exact: true }).click();
