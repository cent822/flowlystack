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
    seen.push(await p.evaluate(() => ({ bg: getComputedStyle(document.documentElement).backgroundColor, root: getComputedStyle(document.getElementById("root")).opacity, ready: document.documentElement.dataset.ready ?? "" })));
  }
  await p.waitForFunction(() => document.documentElement.dataset.ready === "1");   // not the breadcrumb: Playwright counts an element at opacity 0 as visible
  await p.getByRole("navigation", { name: "Breadcrumb" }).waitFor();
  const after = await p.evaluate(() => ({ root: getComputedStyle(document.getElementById("root")).opacity, ready: document.documentElement.dataset.ready ?? "" }));
  await c.close();
  return { seen, after };
}

for (const [name, scheme, colour] of [["day", "light", DAY], ["night", "dark", NIGHT]])
  await check(`refresh in ${name} mode: only the page colour until the first page is drawn, then the app`, async () => {
    const { seen, after } = await refresh(scheme);
    return same([seen.map((s) => s.bg), seen.map((s) => s.root), seen.map((s) => s.ready), after], [[colour, colour, colour], ["0", "0", "0"], ["", "", ""], { root: "1", ready: "1" }]);
  });
