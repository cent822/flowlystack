// The two builds: the real one holds nothing of the test parts, the test one has them.
import { readFileSync, readdirSync } from "node:fs";
import { TEST_URL, URL_, check, same, signedIn, signedInTest } from "./setup.mjs";

const PAGES = { dashboard: "Dashboard", prompts: "Prompt Library", studio: "Prompt Studio", linkshell: "Linkshell", trash: "Trash", collections: "Collections", gallery: "Gallery", lattice: "Lattice", settings: "Settings", whatsnew: "What's new" };
const all = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|css|html)$/.test(f.name)).map((f) => readFileSync(`${f.parentPath}/${f.name}`, "utf8")).join("\n");
/** Texts and names of tests/app/ that would show up in built files. */
const WORDS = ["For testing only", "Only in the test build", "Garden calendar", "paper boat", "Paper boat", "ps-slow", "A name that came late", "Load again", "Unsaved text", "Łukasz"];
const found = (text) => WORDS.filter((w) => text.includes(w));

await check("the real build holds no word of the test parts, the test build holds them all", () => same([found(all("dist")), found(all("dist-test"))], [[], WORDS]));
const BUILT = ["dashboard", "prompts", "studio", "trash", "whatsnew", "settings", "collections", "gallery", "lattice", "linkshell"];   // these have their own checks; each stage adds its pages
await check("the test build: a real project id has the real canvas and none of the test parts, Follow is the real view and Outline the stand-in under the real header; a made-up id has the test parts", async () => {
  const p = await signedInTest("#/linkshell/ls-1"), out = [], api = (path, o = {}) => p.context().request.fetch(TEST_URL + "api/" + path, { headers: { Origin: TEST_URL.slice(0, -1) }, ...o });
  const id = (await (await api("linkshell", { method: "POST", data: { name: "Test build plan" } })).json()).project.id;
  try {
    await p.getByRole("heading", { level: 2, name: /^For testing only/ }).first().waitFor(); out.push(await p.getByRole("heading", { level: 2, name: /^For testing only/ }).count());
    for (const tail of ["", "/follow", "/outline"]) {
      await p.goto(`${TEST_URL}#/linkshell/${id}${tail}`); await p.locator("[data-linkshell-project]").waitFor();
      out.push(await p.getByRole("heading", { level: 2, name: /^For testing only/ }).count(), await p.getByText("This page is not rebuilt yet. Use the released app for it.").count(), await p.locator("[data-stage]").count(), await p.getByRole("heading", { level: 1 }).innerText());
    }
  } finally { await api("linkshell/" + id, { method: "DELETE" }); await api("trash/" + id, { method: "DELETE" }); }
  return same(out, [6, 0, 0, 1, "Test build plan", 0, 0, 0, "Test build plan", 0, 1, 0, "Test build plan"]);
});
await check("the real build: every page that is not rebuilt shows its name, says so, and nothing else; a rebuilt one does not say it", async () => {
  const p = await signedIn(), out = [];
  for (const id of BUILT) { await p.goto(`${URL_}#/${id}`); await p.getByRole("heading", { level: 1, name: id === "dashboard" ? "Your Claude Code, at a glance" : PAGES[id], exact: true }).waitFor(); if (await p.getByText(/page is not rebuilt yet/).count()) out.push(id); }
  for (const [id, name] of Object.entries(PAGES)) for (const rest of ["", "/some-id?x=1"]) if (!BUILT.includes(id)) {
    await p.goto(`${URL_}#/${id}${rest}`); await p.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    const got = await p.locator("main").evaluate((e) => [e.innerText.split("\n").filter(Boolean), e.querySelectorAll("a, button, input, textarea, section").length]);
    if (same(got, [[name, "This page is not rebuilt yet. Use the released app for it."], 0]) !== true) out.push([id + rest, got]);
  }
  return same(out, []);
});
await check("the test build has its test parts on Linkshell", async () => {
  const p = await signedInTest("#/linkshell/ls-1");
  await p.getByRole("heading", { level: 2, name: /^For testing only/ }).first().waitFor();   // the page is loaded when it is first opened
  return same(await p.getByRole("heading", { level: 2, name: /^For testing only/ }).count(), 6);
});
