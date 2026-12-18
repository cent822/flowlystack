// The look: day and night, fonts, sizes, window sizes. Signed in, so the page itself is on screen.
import { URL_, browser, check, press, same, signedIn, signedInTest } from "./setup.mjs";

const open = (query = "", options) => signedIn(query + "#/settings", options);
const openTest = () => signedInTest("#/linkshell");   // the samples of tests/app/samples.tsx are there
const pageColour = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DAY = "rgb(246, 247, 247)", NIGHT = "rgb(25, 27, 28)";

await check("day and night follow the computer, also while open", async () => {
  const p = await open();
  const a = await pageColour(p);
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForFunction(() => document.documentElement.classList.contains("dark"), null, { timeout: 2000 });   // the browser reports the change on its next frame
  return same([a, await pageColour(p)], [DAY, NIGHT]);
});
await check("a choice wins over the computer, survives a reload, and System forgets it", async () => {
  const p = await openTest(), stored = () => p.evaluate(() => localStorage.getItem("flowlystack-theme"));
  await press(p, "Night");
  const got = [await pageColour(p), await stored()];
  await p.reload();
  got.push(await pageColour(p), await p.getByRole("button", { name: "Night" }).getAttribute("aria-pressed"));
  await press(p, "Day"); got.push(await pageColour(p), await stored());
  await press(p, "System"); got.push(await stored());
  return same(got, [NIGHT, "dark", NIGHT, "true", DAY, "light", null]);
});
await check("?theme=dark applies without being saved", async () => {
  const p = await open("?theme=dark");
  return same([await pageColour(p), await p.evaluate(() => localStorage.length)], [NIGHT, 0]);
});
await check("night is set before the app's code runs (no flash)", async () => {
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 1600, height: 900 } }), p = await c.newPage();
  await p.route("**/*.js", (r) => r.abort());
  await p.goto(URL_);
  return same(await pageColour(p), NIGHT);
});
await check("our own fonts are used, accented letters included", async () => {
  const p = await openTest();
  await p.evaluate(() => document.fonts.ready);
  const loaded = await p.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replaceAll('"', "")} ${f.unicodeRange.startsWith("U+0-") || f.unicodeRange.startsWith("U+0000-") ? "basic" : "accented"}`).sort());
  return same(loaded, ["Figtree accented", "Figtree basic", "JetBrains Mono basic"]);
});
await check("sizes: button 32px, field 38px with 15px text, chip 22px; no text under 12px; normal smoothing", async () => {
  const p = await openTest(), h = (l) => l.evaluate((e) => e.getBoundingClientRect().height);
  const small = await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
  const smoothing = await p.evaluate(() => getComputedStyle(document.body).webkitFontSmoothing);
  return same([await h(p.getByRole("button", { name: "Main", exact: true })), await h(p.locator("[data-slot=input-control]").first()), await p.getByLabel("A field").evaluate((e) => getComputedStyle(e).fontSize), await h(p.locator("[data-slot=badge]").first()), small, smoothing], [32, 38, "15px", 22, 0, "auto"]);
});
await check("keyboard: Tab moves to the next choice with a visible ring, Space picks it", async () => {
  const p = await openTest();
  await p.getByRole("button", { name: "Day", exact: true }).focus();
  await p.keyboard.press("Tab");
  const ring = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2; });
  await p.keyboard.press("Space");
  return same([ring, await pageColour(p)], [true, NIGHT]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) {
  await check(`no sideways scroll at ${width} x ${height}`, async () => {
    const p = await open("", { viewport: { width, height } });
    if (process.env.SHOTS) for (const m of ["light", "dark"]) { await p.emulateMedia({ colorScheme: m }); await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.SHOTS}/web-${width}-${m}.png` }); }
    return same(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  });
}
