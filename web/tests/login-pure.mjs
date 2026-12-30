// Node-only checks of the login page's rules (src/login/login-rules.ts): the words, the page's own checks and their order, the return address, the
// sentences for refused calls (the repair L10-R1 for a backup code), and that the first-paint script of login.html is the one of index.html. After a
// build it also lists the files the page loads (its HTML files, the fonts its CSS names, the chunks they import: the stage 11 gate makes exactly these public, tests/login-files.mjs) and checks they exist. Plain asserts:
//   node tests/login-pure.mjs     (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loginFiles, sizeOf } from "./login-files.mjs";
import { BACKUP_FAILED, WORDS, badFields, checkCode, checkForm, codeRefused, refused, safeNext } from "../src/login/login-rules.ts";

const step = (m) => console.log("ok  ", m);

// ---- the words
assert.deepEqual(Object.values(WORDS).map((w) => w.title), ["FlowlyStack: create your account", "FlowlyStack: log in", "FlowlyStack: two-step verification"]);
assert.deepEqual(Object.values(WORDS).map((w) => w.heading), ["Create your account", "Log in", "Two-step verification"]);
assert.deepEqual(Object.values(WORDS).map((w) => w.button), ["Create account", "Log in", "Verify"]);
assert.deepEqual(Object.values(WORDS).map((w) => w.welcome), ["Let’s get you set up", "Welcome back", "One more step"]);
step("the three states have today's titles, headings, welcome texts and buttons");

// ---- the return address
const next = [
  [null, "/"], [undefined, "/"], ["", "/"], ["/", "/"], ["/#/studio/abc", "/#/studio/abc"], ["/?x=1#/linkshell/ls-1", "/?x=1#/linkshell/ls-1"], ["/mcp-setup", "/mcp-setup"],
  ["//evil.example/x", "/"], ["/\\evil", "/"], ["/login", "/"], ["/login?next=/", "/"], ["/login#x", "/"], ["/loginx", "/"], ["http://evil.example/", "/"], ["https://evil.example", "/"],
  ["evil", "/"], ["javascript:alert(1)", "/"], ["/\t/evil.example", "/"], ["/\n/evil.example", "/"], ["/\r/evil.example", "/"], ["/a\u0000b", "/"],
];
for (const [given, want] of next) assert.equal(safeNext(given), want, JSON.stringify(given));
step("next: a path on this site with its hash is kept; another site, //, a backslash, a tab or line break and /login become /");

// ---- the page's own checks, in order
assert.equal(checkForm("login", "", "", ""), "Enter your username and password.");
assert.equal(checkForm("login", "me", "", ""), "Enter your username and password.");
assert.equal(checkForm("login", "  ", "x", ""), "Enter your username and password.");
assert.equal(checkForm("login", "me", "short", ""), "", "a short password is the server's to refuse when logging in");
assert.equal(checkForm("signup", "", "", ""), "Choose a username and a password.");
assert.equal(checkForm("signup", "me", "1234567", "1234567"), "Password must be at least 8 characters.");
assert.equal(checkForm("signup", "me", "12345678", "12345679"), "The two passwords differ.");
assert.equal(checkForm("signup", "me", "1234567", "different"), "Password must be at least 8 characters.", "length first, then the repeat");
assert.equal(checkForm("signup", "me", "12345678", "12345678"), "");
assert.equal(checkCode(false, " "), "Enter the 6-digit code.");
assert.equal(checkCode(true, ""), "Enter a backup code.");
assert.equal(checkCode(false, " 123456 "), "");
step("the page's own checks and their order (empty, under 8 characters, the two differ; an empty code)");

// ---- refused calls
assert.equal(refused(429, "Too many attempts. Try again in a moment.", 17), "Too many attempts. Try again in 17 seconds.");
assert.equal(refused(429, "", 0), "Too many attempts. Try again in 60 seconds.");
assert.equal(refused(401, "Wrong username or password.", 0), "Wrong username or password.");
assert.equal(refused(403, "Sign-up is closed: an account already exists.", 0), "Sign-up is closed: an account already exists.");
assert.equal(refused(500, "", 0), "Something went wrong. Try again.");
const clock = "Wrong code. Check that the clock on your phone is right.";
assert.deepEqual(codeRefused(false, 401, clock, 0), { text: clock, expired: false });
assert.deepEqual(codeRefused(true, 401, clock, 0), { text: BACKUP_FAILED, expired: false });
assert.equal(BACKUP_FAILED, "That backup code did not work. Each one works only once.");
const gone = "That log-in expired. Enter your password again.";
assert.deepEqual(codeRefused(false, 401, gone, 0), { text: gone, expired: true });
assert.deepEqual(codeRefused(true, 401, gone, 0), { text: gone, expired: true }, "the server's other sentences stay as they are in backup mode");
assert.deepEqual(codeRefused(true, 429, "", 5), { text: "Too many attempts. Try again in 5 seconds.", expired: false });
step("refused calls: the server's sentence as it is, 429 with the seconds, the expired ticket, and the backup code's own sentence (L10-R1)");

assert.deepEqual(badFields("login", ""), []);
assert.deepEqual(badFields("login", "Wrong username or password."), ["user", "password"]);
assert.deepEqual(badFields("signup", "Choose a username and a password."), ["user", "password", "repeat"]);
assert.deepEqual(badFields("signup", "Username: 3 to 64 characters, letters, digits and . _ @ + - only."), ["user"]);
assert.deepEqual(badFields("signup", "Password must be at least 8 characters."), ["password"]);
assert.deepEqual(badFields("signup", "The two passwords differ."), ["repeat"]);
step("only the fields a message is about turn bad");

// ---- the first-paint script (three copies: index.html, login.html and src/lib/theme.ts's rule)
const script = (file) => {
  const m = readFileSync(new URL(file, import.meta.url), "utf8").match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, file + " has no first-paint script");
  return m[1];
};
assert.equal(script("../login.html"), script("../index.html"), "login.html and index.html must paint day or night the same way");
step("login.html has the same first-paint script as index.html");

// ---- the built page: the files it loads, worked out like a browser does (HTML, CSS url(), static imports; tests/login-files.mjs)
const dist = new URL("../dist/", import.meta.url);
if (existsSync(new URL("login.html", dist))) {
  const html = readFileSync(new URL("login.html", dist), "utf8"), root = fileURLToPath(dist);
  const files = loginFiles(root);
  assert.ok(!html.includes("https://") && !html.includes("http://"), "no outside address in the built page");
  for (const f of [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(data:|https?:)/.test(u))) assert.ok(files.includes(f), "the page asks for " + f);
  assert.ok(files.some((f) => f.endsWith(".css")) && files.filter((f) => f.endsWith(".woff2")).length >= 1 && files.some((f) => /^\/assets\/login-.*\.js$/.test(f)), "the closure holds the script, the style and the fonts the style names");
  assert.ok(!files.some((f) => f === "/index.html" || /\/assets\/(main|dashboard|library|studio)-/.test(f)), "no app page file is among them");
  for (const f of files) assert.ok(statSync(join(root, f)).isFile(), "dist has no " + f);
  const bytes = sizeOf(root, files);
  assert.ok(bytes < 650_000, `the login page loads ${bytes} bytes: it has pulled in more than it needs`);
  console.log("     the built login page loads:", files.join(", "), `(${Math.round(bytes / 1000)} KB)`);
  step("the built login page loads only files that exist (its HTML files, the fonts its CSS names, the chunks they import), no outside address, and stays small");
} else console.log("     (no dist/login.html yet: run npm run build to check the built page)");
// ---- the tab icon (stage 10 step 3): one static file, linked from both entries, nothing outside, no script
const icon = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
for (const f of ["../index.html", "../login.html"]) assert.ok(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg">/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f + " must link /favicon.svg");
assert.ok(icon.startsWith("<svg") && icon.includes('viewBox="0 0 64 64"') && !/<script|https?:|<image|href=/.test(icon.replace(' xmlns="http://www.w3.org/2000/svg"', "")), "favicon.svg: one plain 64 x 64 drawing, no script, no outside address");
assert.ok(icon.length < 2000, "favicon.svg stays tiny");
step("both pages link /favicon.svg, a small plain SVG");
if (existsSync(new URL("favicon.svg", new URL("../dist/", import.meta.url)))) step("the build holds favicon.svg at its root");
else console.log("     (no dist/favicon.svg yet: run npm run build)");
console.log("all ok");
