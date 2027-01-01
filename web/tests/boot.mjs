// A refresh shows only the page colour until the first page is drawn (index.html, index.css, App.tsx; tests/boot-pure.mjs reads the files). The chunk of the Dashboard is held back for
// 1.5 seconds, so the screen between the first paint and the page can be looked at, by day and by night.
import { URL_, check, same, signedIn, window_, USER, PASSWORD } from "./setup.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = "rgb(249, 250, 251)", NIGHT = "rgb(18, 20, 31)";

async function refresh(colorScheme) {
  const c = await window_({ colorScheme }), r = await c.request.post(URL_ + "api/auth/login", { data: { username: USER, password: PASSWORD } });
  if (!r.ok()) throw new Error("sign in failed: " + r.status());
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });
  const p = await c.newPage();
  await p.route(/\/assets\/dashboard-[^/]*\.js$/, async (route) => { await wait(1500); await route.continue(); });
  await p.goto(URL_, { waitUntil: "commit" });
  const seen = [];
  for (const ms of [250, 600, 1000]) {   // while the chunk is held back
    await wait(ms === 250 ? 250 : ms === 600 ? 350 : 400);
    seen.push(await p.evaluate(() => ({ bg: getComputedStyle(document.documentElement).backgroundColor, root: getComputedStyle(document.getElementById("root")).opacity, hid: getComputedStyle(document.getElementById("root")).visibility + "/" + getComputedStyle(document.documentElement).overflow, ready: document.documentElement.dataset.shown ?? "" })));
  }
  await p.waitForFunction(() => document.documentElement.dataset.shown === "1");   // not the breadcrumb: Playwright counts an element at opacity 0 as visible
  await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  const after = await p.evaluate(() => ({ root: getComputedStyle(document.getElementById("root")).opacity, vis: getComputedStyle(document.getElementById("root")).visibility + "/" + getComputedStyle(document.documentElement).overflow, ready: document.documentElement.dataset.shown ?? "" }));
  await c.close();
  return { seen, after };
}

for (const [name, scheme, colour] of [["day", "light", DAY], ["night", "dark", NIGHT]])
  await check(`refresh in ${name} mode: only the page colour until the first page is drawn, then the app`, async () => {
    const { seen, after } = await refresh(scheme);
    return same([seen.map((s) => s.bg), seen.map((s) => s.root), seen.map((s) => s.ready), seen.map((s) => s.hid), after], [[colour, colour, colour], ["0", "0", "0"], ["", "", ""], ["hidden/hidden", "hidden/hidden", "hidden/hidden"], { root: "1", vis: "visible/visible", ready: "1" }]);
  });

// The page's own data is held back for 1.5 seconds (the Prompts list): the page is drawn at once but hidden, so no empty boxes show; the app appears when the data is in.
async function slowData() {
  const c = await window_({ colorScheme: "light" }), r = await c.request.post(URL_ + "api/auth/login", { data: { username: USER, password: PASSWORD } });
  if (!r.ok()) throw new Error("sign in failed: " + r.status());
  await c.addInitScript(() => { if (location.protocol === "http:") sessionStorage.setItem("flowlystack-tab", "1"); });
  const p = await c.newPage();
  await p.route(/\/api\/prompts(\?|$)/, async (route) => { await wait(1500); await route.continue(); });
  const t0 = Date.now();
  await p.goto(URL_ + "#/prompts", { waitUntil: "commit" });
  await wait(900);
  const early = await p.evaluate(() => ({ root: getComputedStyle(document.getElementById("root")).opacity, ready: document.documentElement.dataset.shown ?? "" }));
  await p.waitForFunction(() => document.documentElement.dataset.shown === "1");
  const took = Date.now() - t0;
  const after = await p.evaluate(() => ({ root: getComputedStyle(document.getElementById("root")).opacity, rows: document.querySelectorAll("main a, main tr, main li").length > 0 }));
  await c.close();
  return { early, took, after };
}
await check("refresh with slow data: the page stays hidden until its data is in, then appears finished", async () => {
  const { early, took, after } = await slowData();
  return same([early, took >= 1500 && took < 2900, after.root], [{ root: "0", ready: "" }, true, "1"]);
});
