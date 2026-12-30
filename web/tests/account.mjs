// Settings, stage 2 step 2: Account. The numbers are the lines of the agreed list (react-stage2-checklist.md). It has its own throwaway
// server (8385, the real build on 5187), because it changes the name, the password, the picture and two-step login, and five wrong
// passwords lock the login for a minute: that check runs last.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { check, noisy, problems, same, serveApp, serveBackend, window_ } from "./setup.mjs";

await serveBackend(8385);
await serveApp(8385, 5187, false);
const APP = "http://127.0.0.1:5187/", API = APP + "api/";
const me = { user: "tester", password: "koi-pond-test" };   // they change on the way
const first = problems.length;

/** A new window, signed in with the name and password of now. */
async function open(to = "#/settings/account", options = {}, ready = "[data-row=signout]") {
  const c = await window_(options);
  const r = await c.request.post(API + "auth/login", { data: { username: me.user, password: me.password } });
  if (!r.ok()) throw new Error("sign in failed: " + r.status());
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });
  const p = await c.newPage();
  await p.goto(APP + to);
  await p.locator(ready).waitFor();
  return p;
}
const row = (p, id) => p.locator(`[data-row=${id}]`);
const dialog = (p) => p.getByRole("dialog");
const field = (p, label) => dialog(p).getByLabel(label, { exact: true });
const reason = (p) => dialog(p).getByRole("alert").innerText();
const press = (p, name) => p.getByRole("button", { name, exact: true }).click();
/** Presses a button that opens a dialog, and waits until the dialog has the focus, so the keys that follow go into it. */
async function opens(p, name) {
  await press(p, name);
  await p.waitForFunction(() => document.querySelector("[role=dialog]")?.contains(document.activeElement));
}
const gone = (p) => dialog(p).waitFor({ state: "detached" });
const toast = (p) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-title]").last().innerText();
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e.id === "set-title" ? "title" : e.tagName === "INPUT" ? `${document.querySelector(`label[for="${e.id}"]`)?.textContent}|${e.selectionStart}-${e.selectionEnd}` : e.getAttribute("aria-label") ?? e.textContent; });
const state = async (c) => (await c.request.get(API + "auth/state")).json();
const twostep = async (p) => (await p.context().request.get(API + "auth/twostep")).json();
const account = (p) => p.getByRole("button", { name: /: account and settings$/ }).getAttribute("aria-label");
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));

/** The 6-digit code an authenticator app shows for this setup key (RFC 6238). */
function totp(key, ahead = 0) {
  const bits = [...key.replace(/[\s=]+/g, "")].map((x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(x).toString(2).padStart(5, "0")).join("");
  const secret = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + ahead));
  const h = createHmac("sha1", secret).update(t).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** A picture made in the browser: red, with a green square in the middle, so a cut from the middle is all green. */
const picture = (p, w, h, type = "image/png") => p.evaluate(([w, h, type]) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"), s = Math.min(w, h); x.fillStyle = "#f00"; x.fillRect(0, 0, w, h); x.fillStyle = "#0f0"; x.fillRect((w - s) / 2, (h - s) / 2, s, s);
  return c.toDataURL(type, 1).split(",")[1];
}, [w, h, type]).then((b) => Buffer.from(b, "base64"));
async function choose(p, file) {
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), row(p, "picture").getByRole("button", { name: /picture$/ }).click()]);
  await chooser.setFiles(file);
}
/** The picture the server keeps: its size, and the colour of a corner and of the middle. */
const kept = (p) => p.evaluate(async () => {
  const r = await fetch("/api/profile/avatar?x=" + Math.random()); if (!r.ok) return r.status;
  const b = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(b.width, b.height), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0);
  const at = (u, v) => [...x.getImageData(u, v, 1, 1).data.slice(0, 3)].map((n) => (n > 128 ? 1 : 0)).join("");
  return [r.headers.get("content-type"), b.width, b.height, at(1, 1), at(128, 128), at(254, 254)];
});

// ---- 2.1 login turned off; S3
await check("2.1 with login turned off every row says so and has no buttons", async () => {
  const p = await open();   // signed in, so the other calls are answered; only the state says that login is off
  await p.route("**/api/auth/state", (r) => r.fulfill({ json: { enabled: false, needs_setup: false, signed_in: true, username: "" } }));
  await p.reload(); await row(p, "signout").waitFor(); await row(p, "signout").getByRole("button").waitFor({ state: "detached" });
  const out = await p.locator("[data-row]").evaluateAll((l) => l.map((r) => [r.dataset.row, r.querySelectorAll("button").length, r.querySelectorAll("p")[1]?.textContent]));
  const profile = "Login is turned off on this server (FLOWLYSTACK_AUTH=off), so there is no owner profile.", off = "Login is turned off on this server (FLOWLYSTACK_AUTH=off).";
  return same(out, [["picture", 0, profile], ["name", 0, profile], ["password", 0, off], ["twostep", 0, off], ["signout", 0, off]]);
});
await check("2.1 S3 the two-step status can't be read: it says so, with Try again; then it shows Set up", async () => {
  const p = await open("#/settings/general", {}, "[data-row=theme]"); let fail = true;
  await p.route("**/api/auth/twostep", (r) => (fail ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
  await noisy(async () => { await p.goto(APP + "#/settings/account"); await row(p, "twostep").getByRole("alert").waitFor(); });
  const out = [await row(p, "twostep").getByRole("alert").innerText(), await row(p, "twostep").getByRole("button").innerText()];
  fail = false; await press(p, "Try again"); await row(p, "twostep").getByRole("button", { name: "Set up" }).waitFor();
  out.push(await row(p, "twostep").getByRole("alert").count());
  return same(out, ["Could not read the two-step login status.", "Try again", 0]);
});

// ---- 2.2 picture
await check("2.2 a wide picture: a preview asks first; Cancel changes nothing; Use makes it a 256 px square cut from the middle; sidebar and menu follow", async () => {
  const p = await open(), out = [];
  await choose(p, { name: "wide.png", mimeType: "image/png", buffer: await picture(p, 600, 200) });
  out.push(await dialog(p).getByRole("heading").innerText(), await dialog(p).getByRole("img", { name: "Preview of your profile picture" }).isVisible());
  await press(p, "Cancel"); await gone(p); out.push(await kept(p), await active(p));
  await choose(p, { name: "wide.png", mimeType: "image/png", buffer: await picture(p, 600, 200) }); await press(p, "Use this picture"); await gone(p);
  out.push(await toast(p), await kept(p), await active(p));
  out.push(await p.locator("nav img, [aria-label$='account and settings'] img").count() > 0, await row(p, "picture").getByRole("button").allInnerTexts());
  await p.getByRole("button", { name: /account and settings$/ }).click(); await p.getByRole("menu").locator("img").waitFor(); out.push(await p.getByRole("menu").locator("img").count());
  return same(out, ["Profile picture", true, 404, "Choose picture", "Profile picture changed.", ["image/png", 256, 256, "010", "010", "010"], "Change picture", true, ["Change picture", "Remove"], 1]);
});
await check("2.2 a tall JPG and a WebP are cut from the middle too", async () => {
  const p = await open(), out = [];
  for (const [w, h, type, name] of [[200, 700, "image/jpeg", "tall.jpg"], [500, 300, "image/webp", "pic.webp"]]) {
    await choose(p, { name, mimeType: type, buffer: await picture(p, w, h, type) }); await press(p, "Use this picture"); await gone(p);
    out.push(await kept(p));
  }
  return same(out, [["image/png", 256, 256, "010", "010", "010"], ["image/png", 256, 256, "010", "010", "010"]]);
});
await check("2.2 not a picture, or over 20 MB: it says so and nothing changes", async () => {
  const p = await open(), before = await kept(p), out = [];
  await choose(p, { name: "notes.png", mimeType: "image/png", buffer: Buffer.from("just text, not a picture") }); out.push(await toast(p), await dialog(p).count());
  await choose(p, { name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(20_000_001) }); await p.getByText("That file is too large", { exact: false }).waitFor(); out.push(await toast(p), await dialog(p).count());
  out.push(same(await kept(p), before));
  return same(out, ["The browser could not read that file as a picture.", 0, "That file is too large. Pick a picture under 20 MB.", 0, true]);
});
await check("2.2 S2 Remove: the letter comes back, the sidebar follows, the focus goes to the section title", async () => {
  const p = await open(); await row(p, "picture").getByRole("button", { name: "Remove" }).click();
  await row(p, "picture").getByRole("button", { name: "Choose picture" }).waitFor();
  return same([await toast(p), await kept(p), await active(p), await row(p, "picture").locator("img").count(), await p.locator("[aria-label$='account and settings'] img").count()], ["Profile picture removed.", 404, "title", 0, 0]);
});

// ---- 2.3 name
await check("2.3 name: the rules; a wrong password keeps what was typed and selects it; unchanged does nothing; a new name: sidebar and menu follow, still signed in", async () => {
  const p = await open(), out = [], calls = [];
  p.on("request", (r) => { if (r.url().endsWith("/api/auth/username")) calls.push(1); });
  await opens(p, "Change name"); out.push(await field(p, "New name").inputValue(), await active(p));
  await field(p, "New name").fill("a!"); await field(p, "Current password").fill(me.password); await p.keyboard.press("Enter");
  out.push(await reason(p), await active(p), calls.length);
  await field(p, "New name").fill(me.user); await p.keyboard.press("Enter"); await gone(p); out.push(calls.length, await active(p));
  await opens(p, "Change name"); await field(p, "New name").fill("koi.keeper"); await field(p, "Current password").fill("wrong-password"); await field(p, "Current password").press("Enter");
  await dialog(p).getByRole("alert").filter({ hasText: /\w/ }).waitFor();
  out.push(await reason(p), await field(p, "New name").inputValue(), await active(p));
  await field(p, "Current password").fill(me.password); await p.keyboard.press("Meta+Enter"); await gone(p);
  me.user = "koi.keeper";
  out.push(await toast(p), await row(p, "name").locator("b").innerText(), await account(p), (await state(p.context())).signed_in);
  await p.reload(); await row(p, "name").locator("b").waitFor(); out.push(await row(p, "name").locator("b").innerText());
  return same(out, ["tester", "New name|0-6", "3 to 64 characters: letters, digits and . _ @ + - only, starting with a letter or digit.", "New name|0-2", 0, 0, "Change name",
    "The password is wrong.", "koi.keeper", "Current password|0-14", "Name changed. You log in with the new name now.", "koi.keeper", "koi.keeper: account and settings", true, "koi.keeper"]);
});

// ---- 2.4 password
await check("2.4 password: too short, different, a wrong old one keeps all three; the eye shows each; other browsers are signed out, this one stays", async () => {
  const other = await window_(); await other.request.post(API + "auth/login", { data: { username: me.user, password: me.password } });
  const p = await open(), out = [(await state(other)).signed_in];
  await opens(p, "Change password");
  await p.keyboard.press("Enter"); out.push(await reason(p));
  await field(p, "Current password").fill("wrong-password"); await field(p, "New password").fill("short"); await p.keyboard.press("Enter"); out.push(await reason(p), await active(p));
  await field(p, "New password").fill("new-koi-pond-1"); await field(p, "Repeat new password").fill("new-koi-pond-2"); await p.keyboard.press("Enter"); out.push(await reason(p), await active(p));
  await field(p, "Repeat new password").fill("new-koi-pond-1"); await p.keyboard.press("Enter");
  await dialog(p).getByRole("alert").filter({ hasText: "wrong" }).waitFor();
  out.push(await reason(p), await active(p), await Promise.all(["Current password", "New password", "Repeat new password"].map((l) => field(p, l).inputValue())));
  const eye = dialog(p).getByRole("button", { name: "Show password" }).nth(1); await eye.click();
  out.push(await field(p, "New password").getAttribute("type"), await dialog(p).getByRole("button", { name: "Hide password" }).count(), (await active(p)).split("|")[0]);
  await dialog(p).getByRole("button", { name: "Hide password" }).click(); out.push(await field(p, "New password").getAttribute("type"));
  await field(p, "Current password").fill(me.password); await press(p, "Change password"); await gone(p);
  me.password = "new-koi-pond-1";
  out.push(await toast(p), (await state(p.context())).signed_in, (await state(other)).signed_in, await active(p));
  const fresh = await window_(); out.push((await fresh.request.post(API + "auth/login", { data: { username: me.user, password: me.password } })).ok());
  return same(out, [true, "Type your current password.", "The new password must be at least 8 characters.", "New password|0-5", "The two new passwords differ.", "Repeat new password|0-14",
    "The current password is wrong.", "Current password|0-14", ["wrong-password", "new-koi-pond-1", "new-koi-pond-1"], "text", 1, "New password", "password",
    "Password changed. Other browsers are signed out.", true, false, "Change password", true]);
});
await check("2.4 the session ended while the dialog was open: Change password goes to the login page", async () => {
  const p = await open(); await opens(p, "Change password");
  await p.context().request.post(API + "auth/logout", { headers: { Origin: APP.slice(0, -1) } });
  await field(p, "Current password").fill(me.password); await field(p, "New password").fill("whatever-123"); await field(p, "Repeat new password").fill("whatever-123");
  await noisy(async () => { await p.keyboard.press("Enter"); await p.waitForURL(/\/login/); });
  return same(new URL(p.url()).pathname, "/login");
});

// ---- 2.5 to 2.7 two-step
const keyOf = async (p) => (await dialog(p).locator("code").innerText()).replace(/\s/g, "");
await check("2.5 closing before the first code changes nothing; without the QR library the setup key is shown as text", async () => {
  const p = await open(), out = [];
  await p.route(/\/assets\/qrcode[^/]*\.js$/, (r) => r.abort());
  await opens(p, "Set up"); out.push(await dialog(p).getByRole("heading").innerText(), await dialog(p).getByRole("paragraph").first().innerText());
  await field(p, "Password").fill(me.password); await p.keyboard.press("Enter");
  await noisy(() => dialog(p).getByText("1. Scan").waitFor());
  out.push(await dialog(p).getByText("The QR code could not be drawn. Use the setup key below.").isVisible(), (await keyOf(p)).length >= 16, await active(p));
  await press(p, "Cancel"); await gone(p);
  out.push((await twostep(p)).enabled, await row(p, "twostep").getByRole("button").innerText(), await active(p));
  return same(out, ["Set up two-step login", "Type your password to continue.", true, true, "2. Type the 6-digit code the app shows|0-0", false, "Set up", "Set up"]);
});
await check("2.5 setup took too long (410): it says so and closes", async () => {
  const p = await open(); await p.route("**/api/auth/twostep/confirm", (r) => r.fulfill({ status: 410, json: { detail: "Setup took too long. Start again." } }));
  await opens(p, "Set up"); await field(p, "Password").fill(me.password); await p.keyboard.press("Enter");
  await field(p, "2. Type the 6-digit code the app shows").fill("123456");
  await noisy(async () => { await p.keyboard.press("Enter"); await gone(p); });
  return same([await toast(p), (await twostep(p)).enabled], ["Setup took too long. Start again.", false]);
});
const codes = { list: [], key: "" };
await check("2.5 2.6 the whole way: a wrong password, the QR code, Copy (also without a clipboard), a wrong code, then 8 backup codes shown once", async () => {
  const other = await window_(); await other.request.post(API + "auth/login", { data: { username: me.user, password: me.password } });
  const p = await open("#/settings/account", { permissions: ["clipboard-read", "clipboard-write"] }), out = [];
  await opens(p, "Set up"); await field(p, "Password").fill("wrong-password"); await p.keyboard.press("Enter");
  await dialog(p).getByRole("alert").filter({ hasText: /\w/ }).waitFor(); out.push(await reason(p), await active(p));
  await field(p, "Password").fill(me.password); await p.keyboard.press("Enter"); await dialog(p).getByText("1. Scan").waitFor();
  codes.key = await keyOf(p);
  out.push(await dialog(p).getByRole("img", { name: "QR code to scan with your authenticator app" }).isVisible(), /^([A-Z2-7]{4} )+[A-Z2-7]{1,4}$/.test(await dialog(p).locator("code").innerText()));
  await dialog(p).getByRole("button", { name: "Copy" }).click(); await dialog(p).getByRole("status").filter({ hasText: "Copied" }).waitFor();
  out.push((await p.evaluate(() => navigator.clipboard.readText())) === codes.key);
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no clipboard")); });   // http on another address
  await p.waitForTimeout(1600); await dialog(p).getByRole("button", { name: "Copy" }).click();
  out.push(await dialog(p).getByRole("status").filter({ hasText: "Copied" }).count(), await p.evaluate(() => document.querySelectorAll("textarea").length));
  await field(p, "2. Type the 6-digit code the app shows").fill("000000"); await p.keyboard.press("Enter");
  await dialog(p).getByRole("alert").filter({ hasText: /\w/ }).waitFor(); out.push(await reason(p), await active(p));
  await field(p, "2. Type the 6-digit code the app shows").fill(totp(codes.key)); await p.keyboard.press("Enter");
  await dialog(p).getByRole("heading", { name: "Your backup codes" }).waitFor();
  codes.list = await dialog(p).getByRole("list", { name: "Backup codes" }).locator("li").allInnerTexts();
  out.push(codes.list.length, new Set(codes.list).size, await dialog(p).getByRole("button", { name: "Cancel" }).count());
  await p.keyboard.press("Escape"); await p.mouse.click(5, 5); await p.waitForTimeout(300); out.push(await dialog(p).count());   // 2.6
  const [file] = await Promise.all([p.waitForEvent("download"), press(p, "Download")]);
  const text = readFileSync(await file.path(), "utf8");
  out.push(file.suggestedFilename(), text.startsWith(`FlowlyStack backup codes for ${me.user}\n`), codes.list.every((c) => text.includes(c)));
  await press(p, "I saved them"); await gone(p);
  out.push(await toast(p), await row(p, "twostep").locator("p").filter({ hasText: /^On\./ }).innerText(), await row(p, "twostep").getByRole("button").allInnerTexts(), (await state(other)).signed_in, await active(p));
  const leaks = await p.evaluate((all) => { const s = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + location.href; return all.filter((x) => s.includes(x)).length; }, [codes.key, ...codes.list]);
  out.push(leaks);
  return same(out, ["The password is wrong.", "Password|0-14", true, true, true, 1, 0, "Wrong code. Check that the clock on your phone is right.", "2. Type the 6-digit code the app shows|0-6",
    8, 8, 0, 1, "flowlystack-backup-codes.txt", true, true, "Two-step login is on. Other browsers are signed out.", "On. 8 backup codes left.", ["New backup codes", "Turn off"], false, "title", 0]);
});
await check("2.7 New backup codes with an app code: the old ones stop working; Turn off with a backup code; other browsers are signed out", async () => {
  const c = await window_(), post = (path, data) => c.request.post(API + "auth/" + path, { data });
  const t = await (await post("login", { username: me.user, password: me.password })).json();
  await post("login/code", { ticket: t.ticket, code: codes.list[0] });   // a backup code, used up: 7 left
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });
  const p = await c.newPage(); await p.goto(APP + "#/settings/account"); await row(p, "twostep").getByRole("button", { name: "Turn off" }).waitFor();
  const out = [await row(p, "twostep").locator("p").filter({ hasText: /^On\./ }).innerText()];
  await opens(p, "New backup codes");
  out.push(await dialog(p).getByRole("paragraph").first().innerText());
  await field(p, "Password").fill(me.password); await p.keyboard.press("Enter"); out.push(await reason(p), await active(p));
  await field(p, "6-digit code or a backup code").fill(totp(codes.key, 1)); await p.keyboard.press("Enter");
  await dialog(p).getByRole("heading", { name: "Your backup codes" }).waitFor();
  const fresh = await dialog(p).getByRole("list", { name: "Backup codes" }).locator("li").allInnerTexts();
  await press(p, "I saved them"); await gone(p);
  out.push(fresh.some((x) => codes.list.includes(x)), await row(p, "twostep").locator("p").filter({ hasText: /^On\./ }).innerText());
  await opens(p, "Turn off"); await field(p, "Password").fill(me.password); await field(p, "6-digit code or a backup code").fill(codes.list[1]); await p.keyboard.press("Enter");
  await dialog(p).getByRole("alert").filter({ hasText: /\w/ }).waitFor(); out.push(await reason(p), await active(p));   // an old one
  await field(p, "6-digit code or a backup code").fill(fresh[0]); await p.keyboard.press("Enter"); await gone(p);
  out.push(await toast(p), await row(p, "twostep").getByRole("button").innerText(), (await twostep(p)).enabled, await active(p));
  return same(out, ["On. 7 backup codes left.", "The old backup codes stop working. This asks for your password and a current code; other browsers are signed out.", "Type a code.", "6-digit code or a backup code|0-0",
    false, "On. 8 backup codes left.", "Wrong code. Check that the clock on your phone is right.", "6-digit code or a backup code|0-11", "Two-step login is off.", "Set up", false, "title"]);
});

// ---- 2.9 sign out; S2
await check("2.9 S2 Sign out asks first: Cancel stays (focus back on the button), Sign out goes to the login page", async () => {
  const p = await open(); await row(p, "signout").getByRole("button", { name: "Sign out" }).click();
  const q = p.getByRole("alertdialog"), out = [await q.getByRole("heading").innerText()];
  await q.getByRole("button", { name: "Cancel" }).click(); await q.waitFor({ state: "detached" }); out.push(await active(p), (await state(p.context())).signed_in);
  await row(p, "signout").getByRole("button", { name: "Sign out" }).click(); await q.getByRole("button", { name: "Sign out" }).click(); await p.waitForURL(/\/login/);
  out.push(new URL(p.url()).pathname, (await state(p.context())).signed_in);
  return same(out, ["Sign out?", "Sign out", true, "/login", false]);
});

// ---- look
for (const [width, height] of [[1180, 620], [960, 530], [720, 400]]) await check(`dialogs fit at ${width} x ${height}, by day and night: buttons inside the window, only the middle scrolls`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open("#/settings/account", { viewport: { width, height }, colorScheme });
    for (const open_ of [async () => press(p, "Change password"), async () => { await opens(p, "Set up"); await field(p, "Password").fill(me.password); await p.keyboard.press("Enter"); await dialog(p).getByText("1. Scan").waitFor(); }]) {
      await open_(); await settled(p);
      out.push(await dialog(p).evaluate((d) => {
        const r = d.getBoundingClientRect(), b = [...d.querySelectorAll("button[type=submit], button")].filter((x) => x.closest("[data-slot=dialog-footer]")).map((x) => x.getBoundingClientRect());
        return r.top >= 0 && r.bottom <= innerHeight && b.length > 0 && b.every((x) => x.top >= 0 && x.bottom <= innerHeight && x.left >= 0 && x.right <= innerWidth);
      }));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/account-dialog-${out.length}-${width}-${colorScheme}.png` });
      await press(p, "Cancel"); await gone(p);
    }
  }
  return same([...new Set(out)], [true]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) await check(`look at ${width} x ${height}: nothing scrolls sideways, no text under 12px`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open("#/settings/account", { viewport: { width, height }, colorScheme }); await row(p, "twostep").getByRole("button").first().waitFor(); await settled(p);
    out.push(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll("main *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length]));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/account-${width}-${colorScheme}.png` });
  }
  return same([...new Set(out.map((x) => JSON.stringify(x)))], [JSON.stringify([true, 0])]);
});

// ---- 2.8 last: it locks the login of this server for a minute
await check("2.8 too many wrong passwords: the server's own words, in the dialog", async () => {
  const p = await open(); await opens(p, "Change name"); await field(p, "New name").fill("someone.else");
  const seen = [];
  for (let i = 0; i < 7 && !seen.includes("Too many attempts. Try again in a moment."); i++) {
    await field(p, "Current password").fill("wrong-" + i);
    await Promise.all([p.waitForResponse((r) => r.url().endsWith("/api/auth/username")), p.keyboard.press("Enter")]);
    await p.waitForTimeout(150); seen.push(await reason(p));
  }
  return same([seen.at(-1), seen.includes("The password is wrong."), await dialog(p).count(), await field(p, "New name").inputValue()], ["Too many attempts. Try again in a moment.", true, 1, "someone.else"]);
});
problems.splice(first, problems.length, ...problems.slice(first).filter((m) => !/status of (400|401|403|404|410|429).*5187/.test(m)));   // the refusals these checks asked for
