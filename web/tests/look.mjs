// The look: day and night, fonts, sizes, window sizes. Signed in, so the page itself is on screen.
import { URL_, aMade, aStudioPrompt, browser, check, noMade, press, same, signedIn } from "./setup.mjs";

const open = (query = "", options) => signedIn(query + "#/settings", options);
const pageColour = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DAY = "rgb(249, 250, 251)", NIGHT = "rgb(18, 20, 31)";

await check("day and night follow the computer, also while open", async () => {
  const p = await open();
  const a = await pageColour(p);
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForFunction(() => document.documentElement.classList.contains("dark"), null, { timeout: 2000 });   // the browser reports the change on its next frame
  return same([a, await pageColour(p)], [DAY, NIGHT]);
});
await check("a choice wins over the computer, survives a reload, and System forgets it", async () => {
  const p = await open(), stored = () => p.evaluate(() => localStorage.getItem("flowlystack-theme"));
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
  const p = await signedIn("#/studio"), id = await aMade(p, { title: "Łukasz, Zoë, Đorđe, Çağla", text: "Accented names: Łukasz, Zoë, Đorđe, Çağla.", tags: [] });
  try {
    await p.reload(); await p.getByText("Łukasz, Zoë").first().waitFor(); await p.goto(URL_ + "#/settings/mcp"); await p.locator("code").first().waitFor();   // the setup lines are in the code font
    await p.evaluate(() => document.fonts.ready);
    const loaded = await p.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replaceAll('"', "")} ${f.unicodeRange.startsWith("U+0-") || f.unicodeRange.startsWith("U+0000-") ? "basic" : "accented"}`).sort());
    return same(loaded, ["Figtree accented", "Figtree basic", "JetBrains Mono basic"]);
  } finally { await noMade(p, id); }
});
await check("sizes: button 32px, field 38px with 15px text, chip 22px; no text under 12px; normal smoothing", async () => {
  const p = await signedIn("#/studio"), h = (l) => l.evaluate((e) => e.getBoundingClientRect().height);
  await p.locator("[data-slot=badge]").first().waitFor();
  const small = await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
  const smoothing = await p.evaluate(() => getComputedStyle(document.body).webkitFontSmoothing);
  const button = await h(p.getByRole("button", { name: "Starred", exact: true })), chip = await h(p.locator("[data-slot=badge]").first());
  await p.goto(URL_ + await aStudioPrompt(p)); await p.getByRole("button", { name: /^Notes & pictures/ }).click();   // the notes dialog holds form fields (size lg); the field is measured by offsetHeight: the dialog opens with a scale that getBoundingClientRect would still include
  const field = p.locator("#notes-link"); await field.waitFor(); await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  return same([button, await field.locator("xpath=ancestor::*[@data-slot='input-control'][1]").evaluate((e) => e.offsetHeight), await field.evaluate((e) => getComputedStyle(e).fontSize), chip, small, smoothing], [32, 38, "15px", 22, 0, "auto"]);
});
await check("keyboard: Tab moves to the next choice with a visible ring, Space picks it", async () => {
  const p = await open();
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
