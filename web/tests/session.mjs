// Login through the new app, with the login switched on (the login page itself is tried in login.mjs).
import { createHmac } from "node:crypto";
import { BACKEND, PASSWORD, URL_, USER, check, expected401, press, problems, same, window_ } from "./setup.mjs";

const signedInAs = (p) => p.getByRole("button", { name: "tester: account and settings" }).waitFor();
const atLogin = (p) => p.waitForURL((u) => u.pathname === "/login");
async function logIn(p, password = PASSWORD) {
  await p.getByLabel("Username").fill(USER);
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.getByRole("button", { name: "Log in", exact: true }).click();
}

await check("not signed in: the login page, and nothing of the app before it", async () => {
  const c = await window_(), p = await c.newPage();
  await p.addInitScript(() => new MutationObserver(() => { if (document.querySelector('nav[aria-label="Breadcrumb"]')) sessionStorage.setItem("seen", "1"); }).observe(document, { childList: true, subtree: true }));
  await p.goto(URL_);
  await atLogin(p);
  return same(await p.evaluate(() => sessionStorage.getItem("seen")), null);
});
await check("wrong password is refused, the right one opens the app at the address you wanted, with real answers", async () => {
  const c = await window_(), p = await c.newPage();
  await p.goto(URL_ + "?x=1#/studio/new");
  await atLogin(p);
  await logIn(p, "not-the-password");
  await p.getByRole("alert").filter({ hasText: /\S/ }).waitFor();
  expected401(1);
  await logIn(p);
  await signedInAs(p);
  const cookie = (await c.cookies())[0], back = p.url();
  await p.goto(URL_ + "?x=1#/trash");
  await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor();   // real answers
  return same([back, cookie.httpOnly, cookie.sameSite], [URL_ + "?x=1#/studio/new", true, "Lax"]);
});
await check("a reload stays signed in, a new tab asks again", async () => {
  const c = await window_(), p = await c.newPage();
  await p.goto(URL_); await atLogin(p); await logIn(p); await signedInAs(p);
  await p.reload(); await signedInAs(p);
  const other = await c.newPage();
  await other.goto(URL_); await atLogin(other);
});
await check("session ended elsewhere: the next call goes to the login page and comes back", async () => {
  const c = await window_(), p = await c.newPage();
  await p.goto(URL_ + "?static#/studio"); await atLogin(p); await logIn(p); await signedInAs(p);   // without the live stream, which notices it by itself (live.mjs)
  const find = p.getByRole("searchbox", { name: "Search Studio prompts" }); await find.waitFor();   // the page has loaded, so the next call is the search
  await c.request.post(URL_ + "api/auth/logout");
  await find.fill("boat");   // the next call
  await atLogin(p);
  expected401(1);   // the Studio call
  await logIn(p); await signedInAs(p);
  return same(p.url(), URL_ + "?static#/studio?q=boat");   // the search is in the address, so it comes back to it
});
await check("sign out asks first; Cancel stays; Sign out ends the session on the server", async () => {
  const c = await window_(), p = await c.newPage(), d = p.getByRole("alertdialog");
  await p.goto(URL_); await atLogin(p); await logIn(p); await signedInAs(p);
  const old = (await c.cookies())[0];
  await press(p, "Sign out"); await d.waitFor();
  await d.getByRole("button", { name: "Cancel" }).click(); await d.waitFor({ state: "hidden" });
  await signedInAs(p);
  await press(p, "Sign out");
  await d.getByRole("button", { name: "Sign out" }).click();
  await atLogin(p);
  const again = await fetch(BACKEND + "/api/prompts", { headers: { Cookie: `${old.name}=${old.value}` } });
  return same(again.status, 401);
});
await check("sign out while the server is away: says so and stays", async () => {
  const c = await window_(), p = await c.newPage();
  await p.goto(URL_); await atLogin(p); await logIn(p); await signedInAs(p);
  const before = problems.length;
  await p.route("**/api/auth/logout", (r) => r.abort());
  await press(p, "Sign out");
  await p.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await p.getByText("you are still signed in").waitFor();
  problems.splice(before);   // the browser reports the failed call itself
  return same(new URL(p.url()).pathname, "/");
});
await check("server away at the start: a clear message, and Try again works", async () => {
  const c = await window_(), p = await c.newPage(), before = problems.length;
  await p.route("**/api/auth/state", (r) => r.abort());
  await p.goto(URL_);
  await p.getByRole("heading", { name: "Couldn't reach FlowlyStack" }).waitFor();
  problems.splice(before);
  await p.unroute("**/api/auth/state");
  await press(p, "Try again");
  await atLogin(p);
});
await check("login turned off: straight in, no Sign out", async () => {
  const c = await window_(), p = await c.newPage();
  await p.route("**/api/auth/state", (r) => r.fulfill({ json: { enabled: false, needs_setup: false, signed_in: true, username: "" } }));
  await p.route("**/api/about", (r) => r.fulfill({ json: { name: "FlowlyStack", version: "0.0.0" } }));
  await p.route("**/api/settings", (r) => r.fulfill({ json: { sections: { hotkeys: {} } } }));   // the real server behind this fake still wants a login, so no live stream either
  await p.route("**/api/update", (r) => r.fulfill({ json: { enabled: false, current: "0.0.0", latest: "", newer: false, url: "", in_docker: false, dismissed: false } }));   // the notices ask at the start
  await p.route("**/api/about/whatsnew", (r) => r.fulfill({ json: { enabled: false, version: "0.0.0", releases: [] } }));
  await p.route("**/api/trash/count", (r) => r.fulfill({ json: { count: 0 } }));
  await p.route("**/api/sources", (r) => r.fulfill({ json: [] }));
  await p.route("**/api/samples", (r) => r.fulfill({ json: { state: "offered", can_offer: false, will_add: { studio: 4, linkshell: 1, collections: 1, documents: 3 }, present: { studio: 0, linkshell: 0, collections: 0 }, kept: 0, tag: "Sample" } }));
  await p.route("**/api/linkshell/ls-1", (r) => r.fulfill({ json: { project: { id: "ls-1", name: "Faked plan" }, graph: { rev: 1, blocks: [{ id: "b-1", type: "start", title: "Brief", x: 0, y: 0, w: 160, h: 70, frame: "", status: "todo" }], frames: [], links: [], viewport: null }, texts: {} } }));   // the real server behind this fake still wants a login
  await p.goto(URL_ + "?static#/linkshell/ls-1");   // a page whose only data is that one answer
  await press(p, "Account and settings");
  await p.getByRole("menu").waitFor();
  return same([await p.getByText("Sign out").count(), await p.getByRole("button", { name: "Sign out" }).count(), await p.getByText("Signed in as").count(), await p.getByRole("menuitem").count()], [0, 0, 0, 4]);   // Settings, What's new, day / night, version
});
await check("the Origin rule holds through the pass-through: ours is accepted, every other one gets 403", async () => {
  const c = await window_(), got = [];
  const post = (path, origin, data = {}) => c.request.post(URL_ + path, { data, headers: origin ? { Origin: origin } : {} }).then((r) => r.status());
  const me = { username: USER, password: PASSWORD };
  for (const o of ["http://evil.example", "http://127.0.0.1:9999", BACKEND, "http://localhost:5181", "null"]) got.push(await post("api/auth/login", o, me));
  got.push(await post("api/auth/login", URL_.slice(0, -1), me));
  const signedIn = [await post("api/studio", "http://evil.example", { text: "must not be saved" }), (await (await c.request.get(URL_ + "api/studio")).json()).items.length];
  return same([got, signedIn], [[403, 403, 403, 403, 403, 200], [403, 3]]);
});
await check("only the API is passed on; everything else, /login excepted, is the app itself", async () => {
  const got = [];
  for (const path of ["js/main.js", "js/settings.js", "css/../js/main.js", "loginx", "mcp"]) got.push(((await (await fetch(URL_ + path)).text()).includes('id="root"')));
  return same(got, [true, true, true, true, true]);   // each one is answered by the new app itself
});
await check("two-step: the password alone is not enough, a code from the app is", async () => {   // last: it changes the account
  const c = await window_(), p = await c.newPage();
  const post = async (path, data) => { const r = await c.request.post(URL_ + "api/auth/" + path, { data }); if (!r.ok()) throw new Error(path + " " + r.status()); return r.json(); };
  await post("login", { username: USER, password: PASSWORD });
  const setup = await post("twostep/start", { password: PASSWORD });
  const key = new URL(setup.uri).searchParams.get("secret");
  const code = (ahead = 0) => {
    const bits = [...key.replace(/=+$/, "")].map((x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(x).toString(2).padStart(5, "0")).join("");
    const secret = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), t = Buffer.alloc(8);
    t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + ahead));
    const h = createHmac("sha1", secret).update(t).digest(), o = h[19] & 15;
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
  };
  await post("twostep/confirm", { code: code() });
  await post("logout", {});
  await p.goto(URL_ + "#/studio"); await atLogin(p); await logIn(p);
  await p.getByLabel("6-digit code").waitFor();
  const before = (await c.request.get(URL_ + "api/prompts")).status();
  await p.getByLabel("6-digit code").fill(code(1));   // a code works once, so the next one
  await p.getByRole("button", { name: "Verify", exact: true }).click();
  await signedInAs(p);
  return same([before, p.url()], [401, URL_ + "#/studio"]);
});
