// Node-only checks of the plain screen a refresh shows: the page colour written in the head of index.html and login.html is the --page of day and of night in
// theme02.css, only the app's root waits for the first page (data-boot), and the CSS rule and its 3-second safety are there.
//   node tests/boot-pure.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8"), step = (m) => console.log("ok  ", m);
const theme = read("../src/theme/theme02.css"), pages = [...theme.matchAll(/--page:(#[0-9A-Fa-f]{6})/g)].map((m) => m[1].toUpperCase());
assert.equal(pages.length, 2, "theme02.css should name --page twice: day, then night");
const [day, night] = pages;
step(`the theme's page colours: day ${day}, night ${night}`);

for (const file of ["../index.html", "../login.html"]) {
  const html = read(file);
  assert.match(html, new RegExp(`html\\s*\\{\\s*background:\\s*${day}\\s*;?\\s*\\}`, "i"), file + ": the day page colour is not the theme's");
  assert.match(html, new RegExp(`html\\.dark\\s*\\{\\s*background:\\s*${night}\\s*;?\\s*\\}`, "i"), file + ": the night page colour is not the theme's");
  assert.ok(html.indexOf("<style>") < html.indexOf("</head>"), file + ": the colour must be in the head");
}
step("index.html and login.html paint the theme's page colour before anything else");

assert.match(read("../index.html"), /<div id="root" data-boot><\/div>/, "the app's root must carry data-boot");
assert.doesNotMatch(read("../login.html"), /data-boot/, "the login page must not wait for a first page");
step("only the app's root waits (data-boot), not the login page's");

const css = read("../src/index.css");
assert.match(css, /html:not\(\[data-shown\]\) #root\[data-boot\]\s*\{[^}]*opacity:\s*0[^}]*visibility:\s*hidden[^}]*animation:\s*boot-reveal 0\.01s 3s forwards/, "the hiding rule (opacity and visibility) and its 3-second safety");
assert.match(css, /html:not\(\[data-shown\]\):has\(#root\[data-boot\]\)\s*\{\s*overflow:\s*hidden/, "the page does not scroll, and shows no scroll bar, until the app is shown");
assert.match(css, /@keyframes boot-reveal\s*\{\s*to\s*\{\s*opacity:\s*1;\s*visibility:\s*visible/, "the safety animation shows the app");
step("the CSS hides the app until data-shown, and shows it after 3 seconds anyway");

const app = read("../src/App.tsx");
assert.match(app, /dataset\.shown = "1"/, "App.tsx must set data-shown");
for (const where of ["whenQuiet(client, markReady)", "useLayoutEffect(() => { if (session.isError) markReady(); }", "if (!loadsItself) markReady()", "componentDidUpdate() { if (this.state.broken) markReady(); }"])
  assert.ok(app.includes(where), "App.tsx lost: " + where);
step("App.tsx reveals the app when the first page is drawn and has its data, when the server is unreachable, for a page that is not loaded on demand and for a broken page");
console.log("all ok");
