// The login page (stage 10, step 1). The numbers are the lines of the agreed list (react-stage10-step1-brief.md), L10-R1 its repair. What the pure rules do is checked in
// node by tests/login-pure.mjs. Two servers: the shared base one (login on, `tester`: only checks that end with a right password, since a lockout is shared by everyone on
// this computer) and its own first-visit one (`--empty`, no account): the sign-up checks come first and make the owner "koi"; the two-step checks and the lockout (last) use
// that account. All ports of 8380 to 8399 belong to other files, so it takes over 8393 with the app on 5194 from versions.mjs, which is finished by then. Real build.
import { execFile } from "node:child_process";
import { createHmac } from "node:crypto";
import { promisify } from "node:util";
import { BACKEND, PASSWORD, URL_, USER, check, direct, expected401, noisy, outside, same, release, serveApp, serveBackend, window_ } from "./setup.mjs";

await release(8393); await release(5194);
await serveBackend(8393, false, false, false, false, true);
await serveApp(8393, 5194);
const EMPTY = "http://127.0.0.1:5194/", TWO = EMPTY, OWNER = "koi", OWNER_PW = "long-enough";
const OWN = "http://127.0.0.1:8393/";   // the same first-visit server's own address: the backend serves the built app itself (stage 11 step 1, line 1.12)

const user = (p) => p.getByLabel("Username"), pw = (p) => p.getByLabel("Password", { exact: true }), logInButton = (p) => p.getByRole("button", { name: "Log in", exact: true });
const line = (p) => p.locator("[role=alert]"), heading = (p, name) => p.getByRole("heading", { level: 2, name });
const codeField = (p, name = "6-digit code") => p.getByLabel(name), verify = (p) => p.getByRole("button", { name: "Verify", exact: true });
const open = async (base, query = "", options = {}) => { const c = await window_(options), p = await c.newPage(); await p.goto(base + "login" + query); return p; };
const logIn = async (p, password = PASSWORD, name = USER) => { await user(p).fill(name); await pw(p).fill(password); await logInButton(p).click(); };
const inApp = (p) => p.getByRole("button", { name: "tester: account and settings" }).waitFor();
const active = (p) => p.evaluate(() => document.activeElement?.labels?.[0]?.textContent ?? document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName);
const fits = async (base, sizes, ready, steps = async () => {}) => {   // the page does not scroll up and down at these window sizes
  const out = [];
  for (const [width, height] of sizes) { const p = await open(base, "", { viewport: { width, height } }); await ready(p).waitFor(); await steps(p); out.push(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight)); await p.context().close(); }
  return out;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the rules, in node
await check("the pure rules (node only): web/tests/login-pure.mjs passes", async () => {
  const r = await promisify(execFile)(process.execPath, ["tests/login-pure.mjs"]).catch((e) => ({ stdout: String(e.stdout) + String(e.stderr) }));
  return r.stdout.trim().endsWith("all ok") || r.stdout.slice(-400);
});

// ---- the page on the shared server
await check("1.1 1.2 1.22 nothing shows before the server answers; then Log in with its words, a named form and the username has the focus", async () => {
  const c = await window_(), q = await c.newPage(); let release; const gate = new Promise((r) => { release = r; });
  await q.route("**/api/auth/state", async (r) => { await gate; await r.continue(); });
  await q.goto(URL_ + "login"); await wait(300);
  const before = [await q.locator("main").count(), await q.getByRole("heading").count()];
  release(); await heading(q, "Log in").waitFor();
  return same([before, await q.title(), await q.getByRole("heading", { level: 1 }).innerText(), await q.getByRole("form", { name: "Log in" }).count(), await active(q),
    await q.getByText("Enter your username and password.").count(), await q.getByText("FlowlyStack runs on your own machine.").count(), await user(q).getAttribute("autocomplete"), await pw(q).getAttribute("autocomplete"), await pw(q).getAttribute("type")],
  [[0, 0], "FlowlyStack: log in", "Welcome back", 1, "Username", 1, 1, "username", "current-password", "password"]);
});
await check("1.5 1.6 1.8 the page's own checks come first and send nothing; Enter submits; the fields turn bad", async () => {
  const p = await open(URL_), sent = []; p.on("request", (r) => { if (r.url().includes("/api/auth/login")) sent.push(r.url()); });
  await heading(p, "Log in").waitFor(); await logInButton(p).click();
  const empty = await line(p).innerText(), bad = await user(p).getAttribute("aria-invalid");
  await user(p).fill("tester"); await pw(p).fill(""); await pw(p).press("Enter");
  const still = await line(p).innerText();
  return same([empty, bad, still, sent.length], ["Enter your username and password.", "true", "Enter your username and password.", 0]);
});
await check("1.5 1.22 the eye shows and hides the password, with its name, and the focus stays in the field", async () => {
  const p = await open(URL_); await heading(p, "Log in").waitFor(); await pw(p).fill("secret-words");
  const out = [], eye = (n) => p.getByRole("button", { name: n, exact: true });
  await eye("Show password").click(); out.push(await pw(p).getAttribute("type"), await eye("Hide password").count(), await active(p));
  await eye("Hide password").click(); out.push(await pw(p).getAttribute("type"));
  return same(out, ["text", 1, "Password", "password"]);
});
await check("1.16 Forgot your password? opens the words and both commands (Docker and source) and shuts again; L10-R2", async () => {
  const p = await open(URL_); await heading(p, "Log in").waitFor();
  const b = p.getByRole("button", { name: "Forgot your password?" }), out = [await b.getAttribute("aria-expanded"), await p.getByText("There is no email reset.").isVisible()];
  await b.click(); await p.getByText("There is no email reset.").waitFor();
  out.push(await b.getAttribute("aria-expanded"), await p.locator("code").allInnerTexts());
  await b.click(); out.push(await p.getByText("There is no email reset.").isVisible());
  return same(out, ["false", false, "true", ["docker exec -it flowlystack-app /usr/local/bin/entrypoint.sh python -m backend.auth reset-password", "python3 -m backend.auth reset-password"], false]);
});
await check("1.9 1.10 1.23 a right password goes to next with its hash, the tab is marked, the cookie is the server's; nothing is kept but the mark; only auth calls", async () => {
  const p = await open(URL_, "?next=" + encodeURIComponent("/?x=1#/studio")), calls = []; p.on("request", (r) => { if (r.url().includes("/api/")) calls.push(new URL(r.url()).pathname); });
  await logIn(p); await p.waitForURL(URL_ + "?x=1#/studio"); await inApp(p);
  const keep = await p.evaluate(() => [JSON.stringify({ ...sessionStorage }), JSON.stringify({ ...localStorage }), location.href.includes("koi-pond")]);
  const cookie = (await p.context().cookies())[0];
  return same([calls.slice(0, 2), keep[0].includes("flowlystack-tab"), keep[0].includes("koi-pond-test"), keep[1].includes("koi-pond-test"), keep[2], cookie.httpOnly], [["/api/auth/state", "/api/auth/login"], true, false, false, false, true]);
});
await check("1.10 next that leaves this site, or loops, goes to the app's own start instead", async () => {
  const out = [];
  for (const next of ["//evil.example/x", "/\\evil.example", "http://evil.example/", "/login"]) {
    const p = await open(URL_, "?next=" + encodeURIComponent(next)); await logIn(p); await p.waitForURL((u) => u.origin === new URL(URL_).origin && u.pathname !== "/login"); await inApp(p);
    out.push(new URL(p.url()).origin + new URL(p.url()).pathname); await p.context().close();
  }
  return same(out, Array(4).fill(URL_.slice(0, -1) + "/"));
});
await check("1.3 1.4 login off or already signed in on this tab goes straight on; a new tab asks again", async () => {
  const c = await window_(), p = await c.newPage(); await p.goto(URL_ + "login"); await logIn(p); await inApp(p);
  await p.goto(URL_ + "login?next=%2F%23%2Fstudio"); await p.waitForURL(URL_ + "#/studio"); await inApp(p);   // this tab has its mark
  const other = await c.newPage(); await other.goto(URL_ + "login?next=%2F%23%2Fstudio"); await heading(other, "Log in").waitFor();   // the cookie is valid but this tab has no mark
  const off = await window_(), q = await off.newPage();
  await q.route("**/api/**", (r) => (r.request().url().endsWith("/api/auth/state") ? r.fulfill({ json: { enabled: false, needs_setup: false, signed_in: false } }) : r.abort()));   // the app behind it is not what is tried here
  await noisy(async () => { await q.goto(URL_ + "login?next=%2F%3Fx%3D2"); await q.waitForURL((u) => u.search === "?x=2" && u.pathname === "/"); await wait(1500); });
  return same(new URL(q.url()).pathname + new URL(q.url()).search, "/?x=2");
});
await check("1.17 1.24 day and night: the button names what a press switches to, keeps the choice under the old key; ?theme= and the first paint", async () => {
  const c = await window_({ colorScheme: "light" }), p = await c.newPage(), out = [];
  let release; const gate = new Promise((r) => { release = r; });
  await p.route("**/api/auth/state", async (r) => { await gate; await r.continue(); });
  await p.goto(URL_ + "login?theme=dark"); await wait(200);
  out.push(await p.evaluate(() => [document.documentElement.classList.contains("dark"), getComputedStyle(document.body).backgroundColor]));   // dark before anything else is shown
  release(); await heading(p, "Log in").waitFor();
  const night = p.getByRole("button", { name: "Switch to night mode" }), day = p.getByRole("button", { name: "Switch to day mode" });
  out.push(await day.count()); await day.click(); out.push(await night.count(), await p.evaluate(() => [document.documentElement.classList.contains("dark"), localStorage.getItem("flowlystack-theme")]));
  await p.goto(URL_ + "login"); await heading(p, "Log in").waitFor(); out.push(await p.evaluate(() => document.documentElement.classList.contains("dark")));
  await night.click(); out.push(await p.evaluate(() => [document.documentElement.classList.contains("dark"), localStorage.getItem("flowlystack-theme")]));
  return same(out, [[true, "rgb(25, 27, 28)"], 1, 1, [false, "light"], false, [true, "dark"]]);
});
await check("1.18 narrow and short windows: the card fits at 400 wide and 1180 x 560, the page never scrolls sideways, the points show only on a wide window", async () => {
  const out = [];
  for (const [width, height] of [[1600, 900], [400, 800], [1180, 560]]) {
    const p = await open(URL_, "", { viewport: { width, height } }); await heading(p, "Log in").waitFor();
    if (width === 1180) await p.getByRole("button", { name: "Forgot your password?" }).click();
    const box = await p.getByRole("form", { name: "Log in" }).boundingBox();
    out.push([await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), box.x >= 0 && box.x + box.width <= width, await p.getByText("Local first:").isVisible()]);
    if (width === 1180) { await logInButton(p).scrollIntoViewIfNeeded(); out.push(await logInButton(p).isVisible()); }
    await p.context().close();
  }
  return same(out, [[true, true, true], [true, true, false], [true, true, true], true]);
});
await check("1.18 Log in needs no scrolling at 1600 x 900, 1440 x 700 and 1180 x 560: the welcome text is beside the card, not above it", async () =>
  same(await fits(URL_, [[1600, 900], [1440, 700], [1180, 560]], (p) => heading(p, "Log in")), [true, true, true]));
await check("1.7 1.23 the server away: Could not reach the server, the form is still there, and a call that fails says so too", async () => {
  const c = await window_(), p = await c.newPage();
  const first = await noisy(async () => {
    await p.route("**/api/auth/state", (r) => r.abort()); await p.goto(URL_ + "login");
    await heading(p, "Log in").waitFor(); const text = await line(p).innerText();
    await p.unroute("**/api/auth/state"); await p.route("**/api/auth/login", (r) => r.abort());
    await logIn(p); await line(p).filter({ hasText: /Could not reach/ }).waitFor();
    return text;
  });
  return same([first, await logInButton(p).isEnabled()], ["Could not reach the server.", true]);
});
await check("1.7 1.20 a wrong password shows the server's sentence as text, the button is back, and the right one then works", async () => {
  const p = await open(URL_); await heading(p, "Log in").waitFor();
  await p.route("**/api/auth/login", async (r) => { if (r.request().postData()?.includes("not-it")) return r.fulfill({ status: 401, json: { detail: "<b>Wrong</b> username or password." } }); await r.continue(); });
  await user(p).fill("tester"); await pw(p).fill("not-it"); await logInButton(p).click();
  await line(p).filter({ hasText: "Wrong" }).waitFor();
  const out = [await line(p).innerText(), await line(p).locator("b").count(), await logInButton(p).isEnabled(), await user(p).getAttribute("aria-invalid")];
  expected401(1);
  await pw(p).fill(PASSWORD); await logInButton(p).click(); await inApp(p);
  return same(out, ["<b>Wrong</b> username or password.", 0, true, "true"]);
});

// ---- the first visit (its own server, no account)
await check("1.2 1.5 1.6 the first visit: Create your account, its words, hint, and the page's own checks (empty, under 8, the two differ)", async () => {
  const p = await open(EMPTY); await heading(p, "Create your account").waitFor();
  const out = [await p.title(), await p.getByRole("heading", { level: 1 }).innerText(), await p.getByText("This is the only account on this server: the owner.").count(), await p.getByText("At least 8 characters.").count()];
  const create = p.getByRole("button", { name: "Create account", exact: true }), password = p.getByLabel("Create password"), again = p.getByLabel("Repeat password");
  await create.click(); out.push(await line(p).innerText());
  await user(p).fill("koi"); await password.fill("short"); await again.fill("short"); await create.click(); out.push(await line(p).innerText());
  await password.fill("long-enough"); await again.fill("long-enough!"); await create.click(); out.push(await line(p).innerText(), await user(p).getAttribute("aria-invalid"), await again.getAttribute("aria-invalid"));
  out.push(await password.getAttribute("autocomplete"), await again.getAttribute("autocomplete"), await p.getByRole("button", { name: "Show password" }).count());
  return same(out, ["FlowlyStack: create your account", "Let’s get you set up", 1, 1, "Choose a username and a password.", "Password must be at least 8 characters.", "The two passwords differ.", null, "true", "new-password", "new-password", 2]);
});
await check("1.7 the server's own sentences on sign-up: a bad name, and a sign-up through a proxy header is refused", async () => {
  const p = await open(EMPTY); await heading(p, "Create your account").waitFor();
  const create = p.getByRole("button", { name: "Create account", exact: true });
  await user(p).fill("ab"); await p.getByLabel("Create password").fill("long-enough"); await p.getByLabel("Repeat password").fill("long-enough");
  await noisy(async () => { await create.click(); await line(p).filter({ hasText: "Username:" }).waitFor(); });
  const out = [await line(p).innerText()];
  await p.route("**/api/auth/signup", (r) => r.continue({ headers: { ...r.request().headers(), "x-forwarded-for": "203.0.113.9" } }));
  await user(p).fill("koi");
  await noisy(async () => { await create.click(); await line(p).filter({ hasText: "Create the account first" }).waitFor(); });
  out.push(await line(p).innerText());
  return same(out, ["Username: 3 to 64 characters, letters, digits and . _ @ + - only.", "Create the account first on the server itself (open the app at http://127.0.0.1 and its port there), then log in from anywhere."]);
});
await check("1.18 Create your account needs no scrolling at 1600 x 900 and 1440 x 700 (a 560 high window may scroll a little: three fields and a hint)", async () =>
  same(await fits(EMPTY, [[1600, 900], [1440, 700]], (p) => heading(p, "Create your account")), [true, true]));
direct.add(OWN.slice(0, -1));
await check("1.12 (stage 11) the first visit on the backend's own address: /login is Create your account with its fonts, and no request is refused or redirected", async () => {
  const c = await window_(), p = await c.newPage(), seen = [];
  p.on("response", (r) => { if (r.url().startsWith(OWN) && !r.url().includes("/api/")) seen.push([r.status(), r.request().redirectedFrom() !== null]); });
  await p.goto(OWN + "login"); await heading(p, "Create your account").waitFor(); await p.evaluate(() => document.fonts.ready);
  const fonts = await p.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family));
  const home = await c.request.get(OWN, { maxRedirects: 0, failOnStatusCode: false });   // no account yet: the app's page is closed, and the page of the gate says where to go
  return same([await p.title(), seen.length >= 8, seen.filter(([s, r]) => s >= 300 || r), fonts.some((f) => f.includes("Figtree")), home.status(), home.headers().location], ["FlowlyStack: create your account", true, [], true, 302, "/login"]);
});
await check("1.2 1.9 signing up signs in (on the backend's own address: the backend serves the app): the app opens, then Log in is what /login shows once the account exists and the tab has no mark", async () => {   // last on this server: it creates the account
  const c = await window_(), p = await c.newPage(); await p.goto(OWN + "login?next=%2F%23%2Fstudio"); await heading(p, "Create your account").waitFor();
  await user(p).fill("koi"); await p.getByLabel("Create password").fill("long-enough"); await p.getByLabel("Repeat password").fill("long-enough");
  await p.getByRole("button", { name: "Create account", exact: true }).click(); await p.waitForURL(OWN + "#/studio");
  await p.getByRole("button", { name: "koi: account and settings" }).waitFor();
  const mark = await p.evaluate(() => sessionStorage.getItem("flowlystack-tab"));
  const other = await c.newPage(); await other.goto(OWN + "login"); await heading(other, "Log in").waitFor();
  return same([mark, await other.getByText("This is the only account").count()], ["1", 0]);
});
direct.delete(OWN.slice(0, -1));

// ---- two-step and the lockout (the same server, now with its owner)
function totp(key, ahead = 0) {
  const bits = [...key.replace(/=+$/, "")].map((x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(x).toString(2).padStart(5, "0")).join("");
  const secret = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + ahead));
  const h = createHmac("sha1", secret).update(t).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const setup = {};   // the authenticator's key and the ten backup codes of the owner on the two-step part, made by the first check that needs them
async function twoStepOn() {
  if (setup.key) return setup;
  const c = await window_(), post = async (path, data) => { const r = await c.request.post(TWO + "api/auth/" + path, { data }); if (!r.ok()) throw new Error(path + " " + r.status()); return r.json(); };
  await post("login", { username: OWNER, password: OWNER_PW });
  const start = await post("twostep/start", { password: OWNER_PW });
  setup.key = new URL(start.uri).searchParams.get("secret");
  setup.backup = (await post("twostep/confirm", { code: totp(setup.key) })).backup_codes;
  await c.close();
  return setup;
}
const toCode = async (p) => { await logIn(p, OWNER_PW, OWNER); await heading(p, "Two-step verification").waitFor(); };

await check("1.11 1.14 the code step: its words and field, the password gone, Back to log in empties it all", async () => {
  await twoStepOn();
  const p = await open(TWO, "?next=%2F%23%2Fstudio"); await toCode(p);
  const out = [await p.title(), await p.getByRole("heading", { level: 1 }).innerText(), await p.getByText("Enter the 6-digit code from your authenticator app.").count(), await codeField(p).getAttribute("autocomplete"), await codeField(p).getAttribute("inputmode"),
    await codeField(p).getAttribute("maxlength"), await active(p), await p.getByLabel("Password").count(), await p.getByRole("button", { name: "Use a backup code instead" }).count()];
  await codeField(p).fill("123"); await p.getByRole("button", { name: "Back to log in" }).click(); await heading(p, "Log in").waitFor();
  out.push(await pw(p).inputValue(), await user(p).inputValue(), await line(p).innerText(), await p.getByText("Two-step verification").count());
  return same(out, ["FlowlyStack: two-step verification", "One more step", 1, "one-time-code", "numeric", "32", "6-digit code", 0, 1, "", "koi", "", 0]);
});
await check("1.7 a wrong password on a two-step account: the server's sentence, and the right one then asks for the code", async () => {
  await twoStepOn();
  const p = await open(TWO); await logIn(p, "not-it", OWNER); await line(p).filter({ hasText: "Wrong username or password." }).waitFor();
  const out = [await line(p).innerText()]; expected401(1);
  await pw(p).fill(OWNER_PW); await logInButton(p).click(); await heading(p, "Two-step verification").waitFor();
  return same([out[0], await codeField(p).count()], ["Wrong username or password.", 1]);
});
await check("1.13 a ticket that has expired goes back to the password with the server's own words", async () => {
  await twoStepOn();
  const p = await open(TWO); await toCode(p);
  await p.route("**/api/auth/login/code", (r) => r.fulfill({ status: 401, json: { detail: "That log-in expired. Enter your password again." } }));
  await codeField(p).fill("123456"); await verify(p).click(); await heading(p, "Log in").waitFor(); expected401(1);
  return same([await line(p).innerText(), await pw(p).inputValue(), await p.getByLabel("6-digit code").count()], ["That log-in expired. Enter your password again.", "", 0]);
});
await check("1.18 the code step needs no scrolling at 1180 x 560", async () => {
  await twoStepOn();
  const out = [], p = await open(TWO, "", { viewport: { width: 1180, height: 560 } }); await toCode(p);
  out.push(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  return same(out, [true]);
});
await check("1.12 1.15 a wrong code says to check the phone clock and selects the field; a right code goes to next with its hash; the same code again is refused", async () => {
  const { key, backup } = await twoStepOn(), p = await open(TWO, "?next=%2F%23%2Fstudio"); await toCode(p);
  await codeField(p).fill("000000"); await verify(p).click(); await line(p).filter({ hasText: "Wrong code" }).waitFor();
  const out = [await line(p).innerText(), await p.evaluate(() => { const i = document.activeElement; return i.selectionStart === 0 && i.selectionEnd === i.value.length; }), await verify(p).isEnabled()];
  await codeField(p).fill(totp(key, 1)); await verify(p).click(); await p.waitForURL(TWO + "#/studio"); await p.getByRole("button", { name: "koi: account and settings" }).waitFor();
  out.push(await p.evaluate(() => sessionStorage.getItem("flowlystack-tab")));
  const q = await open(TWO); await toCode(q);   // the code of this half minute was used: it does not work twice
  await codeField(q).fill(totp(key, 1)); await verify(q).click(); await line(q).filter({ hasText: "Wrong code" }).waitFor(); out.push(await line(q).innerText());
  await q.getByRole("button", { name: "Use a backup code instead" }).click(); await codeField(q, "Backup code").fill(backup[0]); await verify(q).click(); await q.getByRole("button", { name: "koi: account and settings" }).waitFor();
  expected401(2);
  return same(out, ["Wrong code. Check that the clock on your phone is right.", true, true, "1", "Wrong code. Check that the clock on your phone is right."]);
});
await check("1.12 L10-R1 backup code: its own label and sentence, a wrong or used one says so without the phone clock, each works once", async () => {
  const { backup } = await twoStepOn(), p = await open(TWO); await toCode(p);
  const b = p.getByRole("button", { name: "Use a backup code instead" }); await b.click();
  const out = [await codeField(p, "Backup code").count(), await p.getByText("Enter one of the backup codes you saved. Each one works only once.").count(), await codeField(p, "Backup code").getAttribute("inputmode"), await p.getByRole("button", { name: "Use the authenticator app instead" }).count(), await active(p)];
  await codeField(p, "Backup code").fill("zzzzzzzz"); await verify(p).click(); await line(p).filter({ hasText: "backup code did not work" }).waitFor(); out.push(await line(p).innerText());
  await codeField(p, "Backup code").fill(backup[1]); await verify(p).click(); await p.getByRole("button", { name: "koi: account and settings" }).waitFor();
  const q = await open(TWO); await toCode(q); await q.getByRole("button", { name: "Use a backup code instead" }).click();
  await codeField(q, "Backup code").fill(backup[1]); await verify(q).click(); await line(q).filter({ hasText: "backup code did not work" }).waitFor(); out.push(await line(q).innerText());
  await q.getByRole("button", { name: "Use the authenticator app instead" }).click(); out.push(await line(q).innerText(), await codeField(q).count());   // switching clears the sentence
  await q.getByRole("button", { name: "Use a backup code instead" }).click(); await codeField(q, "Backup code").fill(backup[2]); await verify(q).click(); await q.getByRole("button", { name: "koi: account and settings" }).waitFor();
  expected401(2);
  return same(out, [1, 1, "text", 1, "Backup code", "That backup code did not work. Each one works only once.", "That backup code did not work. Each one works only once.", "", 1]);
});
await check("1.7 1.20 five wrong passwords in a minute lock the client: Too many attempts with the seconds, and the button works again", async () => {   // last on this server
  await twoStepOn();
  const p = await open(TWO), out = [];
  await noisy(async () => {
    for (let i = 0; i < 6; i++) { await user(p).fill(OWNER); await pw(p).fill("not-it-" + i); await logInButton(p).click(); await line(p).filter({ hasText: /\S/ }).waitFor(); await p.waitForFunction(() => !document.querySelector("[data-slot=button][data-loading]")); if (i < 5) out.push(await line(p).innerText()); }
  });
  const last = await line(p).innerText();
  return same([out.slice(0, 3), out.length, /^Too many attempts\. Try again in (\d+) seconds\.$/.test(last) && +last.match(/\d+/)[0] > 0 && +last.match(/\d+/)[0] <= 60, await logInButton(p).isEnabled()], [Array(3).fill("Wrong username or password."), 5, true, true]);
});
