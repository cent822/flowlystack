// Runs before session.mjs, whose last check turns two-step on for `tester` (a password alone no longer signs in after it).
// The built app served by the BACKEND ITSELF, with the login on (stage 11, step 1: react-stage11-step1-brief.md, lines 1.1, 1.7, 1.8, 1.11). Every other file goes through
// `vite preview`, which proxies only /api, so the gate had never seen the React app. Here the requests go straight to the base server (BACKEND, port 8381, login on, account
// `tester`): anonymous request contexts, and one real sign-in as `tester` (right password only: a lockout is shared by everyone on this computer). No new port.
// The list of files the login page loads comes from tests/login-files.mjs (JavaScript, reading dist/), independent of the server's own Python answer.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BACKEND, PASSWORD, USER, check, direct, problems, same, window_ } from "./setup.mjs";
import { loginFiles } from "./login-files.mjs";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const OPEN = loginFiles(DIST);   // "/favicon.svg" and the "/assets/…" files the page loads
const ALL = readdirSync(DIST + "assets").map((f) => "/assets/" + f), CLOSED = ALL.filter((f) => !OPEN.includes(f));
const TYPES = { ".js": "javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const type = (f) => TYPES[f.slice(f.lastIndexOf("."))];
direct.add(BACKEND);

/** An anonymous (or signed-in) request context aimed at the backend: no redirect is followed, so a 302 is seen as a 302. */
const get = async (c, path) => { const r = await c.request.get(BACKEND + path, { maxRedirects: 0, failOnStatusCode: false }); return { status: r.status(), head: r.headers(), r }; };

await check("1.1 1.7 the build's own list is what it should be: the login page's files are 11 (script, 4 chunks, style, 4 fonts, icon), the app's other files are many", async () => {
  return same([OPEN.length, OPEN.filter((f) => f.endsWith(".woff2")).length, OPEN.some((f) => f.endsWith(".css")), CLOSED.length > 40, CLOSED.some((f) => /\/(main|dashboard)-/.test(f))], [11, 4, true, true, true]);
});
await check("1.7 login on, signed out: /login and /login.html open; every file the login page loads open with its type and no-cache; the app's page and every other file of assets/ are sent to /login", async () => {
  const c = await window_(), out = [], bad = [];
  for (const f of ["/login", "/login.html"]) { const a = await get(c, f); out.push(a.status, a.head["content-type"].startsWith("text/html")); }
  for (const f of OPEN) { const a = await get(c, f); if (a.status !== 200 || !a.head["content-type"].includes(type(f)) || a.head["cache-control"] !== "no-cache") bad.push([f, a.status, a.head["content-type"], a.head["cache-control"]]); }
  for (const f of ["/", "/index.html", ...CLOSED]) { const a = await get(c, f); if (a.status !== 302 || !a.head.location.startsWith("/login")) bad.push([f, a.status, a.head.location]); }
  return same([out, bad], [[200, true, 200, true], []]);
});
await check("1.7 login on, signed out: the old app's names and the favicon.ico are closed too, /api answers 401 (the live stream too), the auth calls answer", async () => {
  const c = await window_(), out = [];
  for (const f of ["/js/main.js", "/js/login.js", "/js/theme.js", "/css/tokens.css", "/favicon.ico", "/fonts/x.woff2"]) { const a = await get(c, f); out.push([f, a.status, a.head.location?.startsWith("/login")]); }
  for (const f of ["/api/overview", "/api/settings", "/api/prompts", "/api/stream"]) out.push([f, (await get(c, f)).status]);
  const state = await get(c, "/api/auth/state"); out.push(["state", state.status, (await state.r.json()).signed_in]);
  return same(out, [["/js/main.js", 302, true], ["/js/login.js", 302, true], ["/js/theme.js", 302, true], ["/css/tokens.css", 302, true], ["/favicon.ico", 302, true], ["/fonts/x.woff2", 302, true],
    ["/api/overview", 401], ["/api/settings", 401], ["/api/prompts", 401], ["/api/stream", 401], ["state", 200, false]]);
});
await check("1.8 login on, signed in: the app's page, index.html, every file of assets/ and the API are open, with the right types", async () => {
  const c = await window_(), login = await c.request.post(BACKEND + "/api/auth/login", { data: { username: USER, password: PASSWORD } });
  const bad = [], types = [];
  for (const f of ["/", "/index.html", "/login", ...ALL, "/favicon.svg"]) { const a = await get(c, f); if (a.status !== 200) bad.push([f, a.status]); if (f === "/" || f === "/index.html") types.push(a.head["content-type"].startsWith("text/html")); }
  for (const f of ["/api/overview", "/api/settings", "/api/auth/state"]) { const a = await get(c, f); if (a.status !== 200) bad.push([f, a.status]); }
  const css = ALL.find((f) => f.endsWith(".css")), js = ALL.find((f) => f.endsWith(".js"));
  return same([login.status(), bad, types, (await get(c, css)).head["content-type"].includes("text/css"), (await get(c, js)).head["content-type"].includes("javascript")], [200, [], [true, true], true, true]);
});
await check("1.9 login on: a write with a foreign Origin is still refused (403), a signed-out /mcp call is not sent to the login page (it checks its own token: here MCP is off, so 404)", async () => {
  const c = await window_();
  const w = await c.request.post(BACKEND + "/api/auth/login", { data: { username: USER, password: PASSWORD }, headers: { Origin: "https://evil.example" }, failOnStatusCode: false });
  const m = await c.request.post(BACKEND + "/mcp", { data: { jsonrpc: "2.0", id: 1, method: "ping" }, failOnStatusCode: false });
  return same([w.status(), m.status(), m.headers().location ?? null], [403, 404, null]);
});
await check("1.11 a real browser on the backend's own address: /login loads with no refused or redirected request and with its fonts; logging in with ?next= and a hash lands on that page and the app loads from the backend; a second window is sent to /login", async () => {
  const c = await window_(), p = await c.newPage(), seen = [];
  p.on("response", (r) => { if (r.url().startsWith(BACKEND) && !r.url().includes("/api/")) seen.push([new URL(r.url()).pathname, r.status(), r.request().redirectedFrom() !== null]); });
  await p.goto(BACKEND + "/login?next=%2F%23%2Fstudio");
  await p.getByRole("heading", { level: 2, name: "Log in" }).waitFor();
  await p.evaluate(() => document.fonts.ready);
  const fonts = await p.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")));
  const onLogin = seen.map((s) => s.join(" ")), paths = seen.map((s) => s[0]);
  await p.getByLabel("Username").fill(USER); await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByRole("button", { name: "Log in", exact: true }).click();
  await p.waitForURL(BACKEND + "/#/studio");
  await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  const mark = await p.evaluate(() => sessionStorage.getItem("flowlystack-tab"));
  const refused = seen.filter((s) => (s[1] >= 300 && s[1] !== 304) || s[2]);   // 304: the browser asked again (no-cache) and the file had not changed
  const other = await (await window_()).newPage(); await other.goto(BACKEND + "/#/studio"); await other.waitForURL((u) => u.pathname === "/login");
  await other.getByRole("heading", { level: 2, name: "Log in" }).waitFor();
  return same([onLogin.every((s) => / 200 false$/.test(s)), paths.includes("/login") && paths.some((f) => f.endsWith(".css")) && paths.some((f) => f.endsWith(".woff2")), paths.filter((f) => f !== "/login" && !OPEN.includes(f)), fonts.some((f) => f.includes("Figtree")), refused, mark, new URL(other.url()).pathname],
    [true, true, [], true, [], "1", "/login"]);   // the page asks only for files of the open list (a font is fetched only for the characters it shows, so not all four)
});

direct.delete(BACKEND);
