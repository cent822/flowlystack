// Settings, stage 2 step 3: Connections, Assistant and Knowledge. The numbers are the lines of the agreed list (react-stage2-checklist.md).
// It has its own throwaway server (8386, the real build on 5188) with --open-settings, and made-up model servers (fake-models.mjs).
// The Ollama address is never put back to its default, and a preset address is never saved: a real server of the user could answer there.
import { fakeOllama, fakeRuntime } from "./fake-models.mjs";
import { URL_, check, noisy, problems, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8386, true);
await serveApp(8386, 5188, false);
const APP = "http://127.0.0.1:5188/", API = APP + "api/", NOWHERE = "http://127.0.0.1:1", KEY = "koi-secret-key-123";
const ollama = await fakeOllama(), pond = await fakeRuntime(), lily = await fakeRuntime({ key: KEY, models: ["lily-7b"] });
const first = problems.length;

const title = (p) => p.locator("#set-title");
const at = (p, name) => p.waitForFunction((n) => document.querySelector("#set-title")?.textContent === n, name);
const row = (p, path) => p.locator(`[data-row="${path}"]`);
const field = (p, path) => row(p, path).locator("[data-field]");
const save = (p) => p.locator("section[aria-labelledby=set-title]").getByRole("button", { name: "Save", exact: true });
const status = (p) => save(p).locator("xpath=..").locator("[role=status]").innerText();
/** Presses Save and waits until it is done: the answer is here, the line beside the button is empty and Save is grey again. */
async function saved(p) {
  await Promise.all([p.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes("/api/settings/")), save(p).click()]);
  await toast(p, "Settings saved.");
  await p.waitForFunction(() => { const b = [...document.querySelectorAll("section[aria-labelledby=set-title] button")].at(-1); return b.disabled && !b.parentElement.querySelector("[role=status]").textContent; });
}
const reason = (p, path) => row(p, path).getByRole("alert").allInnerTexts().then((l) => l.join());
const dialog = (p) => p.getByRole("dialog");
const question = (p) => p.getByRole("alertdialog");
const gone = (l) => l.waitFor({ state: "detached" });
const toast = (p, text) => p.locator("[data-slot=toast-popup]:not([data-ending-style]) [data-slot=toast-title]").getByText(text, { exact: true }).waitFor();
const card = (p, name) => p.locator("[data-rt]").filter({ has: p.locator("strong").getByText(name, { exact: true }) });
const says = (l, text) => l.getByText(text, { exact: true }).waitFor();
const inDialog = (p, label) => dialog(p).getByLabel(label, { exact: true });
const choose = async (p, box, name) => { await box.click(); await p.getByRole("option", { name, exact: true }).click(); await gone(p.getByRole("listbox")); };
const active = (p) => p.evaluate(() => { const e = document.activeElement; return e.id === "set-title" ? "title" : e.matches("input, textarea") ? document.querySelector(`label[for="${e.id}"]`)?.textContent ?? e.closest("[data-row]")?.dataset.row ?? "field" : e.textContent || e.tagName; });
const focused = (p, what) => p.waitForFunction((w) => { const e = document.activeElement; return (e.id === "set-title" ? "title" : e.textContent) === w; }, what);
const settled = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const settings = async (p) => (await p.context().request.get(API + "settings")).json();
const call = async (p, method, path, data) => { const r = await p.context().request.fetch(API + path, { method, data, headers: { Origin: APP.slice(0, -1) } }); if (!r.ok()) throw new Error(`${path}: ${r.status()} ${await r.text()}`); return r.json(); };
const runtimes = async (p, ...list) => { for (const r of (await settings(p)).runtimes) await call(p, "DELETE", "settings/runtimes/" + r.id); const out = []; for (const r of list) out.push(await call(p, "POST", "settings/runtimes", r)); return out; };
const POND = { kind: "lmstudio", name: "Pond", url: pond.url }, LILY = { kind: "custom", name: "Lily", url: lily.url, key: KEY };

/** A page on one section, with the server's settings as the check needs them. */
async function open(section, { url = ollama.url, list = [], assistant = {}, knowledge = {}, options } = {}) {
  const p = await signedIn("#/settings/about", options, APP);
  await call(p, "PUT", "settings/connections", { ollama: { url } });
  await call(p, "PUT", "settings/assistant", { default: { provider: null, model: null }, instructions: null, context_turns: null, num_ctx: null, temperature: null, history: null, ...assistant });
  await call(p, "PUT", "settings/knowledge", { embedding_model: null, auto_index: null, history: null, top_k: null, min_relevance: null, num_ctx: null, instructions: null, gallery_ignore_words: null, ...knowledge });
  const made = await runtimes(p, ...list);
  p.made = made.map((r) => r.id);
  await to(p, section);
  return p;
}
async function to(p, section) { await p.evaluate((h) => { location.hash = h; }, `#/settings/${section}`); await at(p, section[0].toUpperCase() + section.slice(1)); await p.locator("[data-row]").first().waitFor(); }

// ---- 3.1 3.2 Ollama
await check("3.1 a good address: saved, checked at once, the focus on the title; not a web address: the reason under the field, nothing saved", async () => {
  const p = await open("connections", { url: NOWHERE }), f = field(p, "connections.ollama.url"), out = [];
  await f.fill("my ollama"); out.push(await status(p)); await save(p).click(); await row(p, "connections.ollama.url").getByRole("alert").waitFor();
  await p.waitForFunction(() => document.activeElement.matches("[data-field]"));
  out.push(await reason(p, "connections.ollama.url"), await status(p), await f.inputValue(), (await settings(p)).sections.connections.ollama.url, await f.getAttribute("aria-invalid"));
  await f.fill(ollama.url + "/"); out.push(await reason(p, "connections.ollama.url")); await saved(p);
  await says(row(p, "check"), "Connected to Ollama 0.40.12 · 2 models"); out.push(await active(p), await f.inputValue() === ollama.url, await save(p).isDisabled());
  return same(out, ["1 unsaved change", "Ollama address: must be a web address like http://127.0.0.1:11434", "Could not save.", "my ollama", NOWHERE, "true", "", "title", true, true]);
});
await check("3.1 an address where nothing answers is saved, and the reason is beside the button", async () => {
  const p = await open("connections"); await field(p, "connections.ollama.url").fill(NOWHERE); await save(p).click();
  await row(p, "check").getByText(/^Cannot reach Ollama at http:\/\/127\.0\.0\.1:1 /).waitFor();
  return same((await settings(p)).sections.connections.ollama.url, NOWHERE);
});
await check("3.1 locked by the environment: the chip, the field can't be changed", async () => {
  const p = await signedIn("#/settings/connections", {}, URL_); await at(p, "Connections");
  return same([await row(p, "connections.ollama.url").locator("[data-slot=badge]").innerText(), await field(p, "connections.ollama.url").isDisabled(), await field(p, "connections.ollama.url").inputValue()], ["Environment", true, NOWHERE]);
});
await check("3.2 Check connection: nothing is said before; Checking…, the answer, then the reason once Ollama is gone; FlowlyStack itself gone", () => noisy(async () => {
  const p = await open("connections"), line = row(p, "check").getByRole("status"), button = p.getByRole("button", { name: "Check connection" }), out = [await line.innerText()];
  let release; await p.route("**/api/assistant/providers", async (r) => { await new Promise((ok) => { release = ok; }); return r.fallback(); });
  await button.click(); await says(row(p, "check"), "Checking…"); while (!release) await wait(20); release(); await says(row(p, "check"), "Connected to Ollama 0.40.12 · 2 models");
  out.push(await line.evaluate((e) => getComputedStyle(e).color)); await p.unroute("**/api/assistant/providers");
  await ollama.off(); try { await button.click(); await row(p, "check").getByText(/^Cannot reach Ollama at/).waitFor(); out.push(await line.evaluate((e) => getComputedStyle(e).color)); } finally { await ollama.on(); }
  await p.route("**/api/assistant/providers", (r) => r.abort()); await button.click(); await says(row(p, "check"), "Could not check the connection.");
  return same(out, ["", "rgb(31, 122, 77)", "rgb(191, 46, 33)"]);
}));

// ---- 3.3 to 3.6 other runtimes
await check("3.4 Add: six kinds fill in name, address and hint, but never over something typed", async () => {
  const p = await open("connections"), out = []; await p.getByRole("button", { name: "Add connection" }).click(); await dialog(p).waitFor();
  const kind = dialog(p).getByRole("combobox"), now = async () => [await kind.innerText(), await inDialog(p, "Name").inputValue(), await inDialog(p, "Address").inputValue(), (await dialog(p).locator("p.hint").first().innerText()).slice(0, 24)];
  await p.waitForFunction(() => document.activeElement.matches("[role=dialog] input")); out.push(await active(p), await now());
  for (const k of ["llama.cpp", "vLLM", "Jan", "LocalAI", "Your own OpenAI-compatible endpoint"]) { await choose(p, kind, k); out.push(await now()); }
  await inDialog(p, "Name").fill("Mine"); await choose(p, kind, "vLLM"); out.push((await now()).slice(0, 3));
  await inDialog(p, "Address").fill("http://127.0.0.1:9/v1"); await choose(p, kind, "Jan"); out.push((await now()).slice(0, 3));
  return same(out, ["Name", ["LM Studio", "LM Studio", "http://127.0.0.1:1234/v1", "Start the local server i"], ["llama.cpp", "llama.cpp", "http://127.0.0.1:8080/v1", "Start llama-server first"], ["vLLM", "vLLM", "http://127.0.0.1:8000/v1", "Start vllm serve first. "],
    ["Jan", "Jan", "http://127.0.0.1:1337/v1", "Turn on Jan's local API "], ["LocalAI", "LocalAI", "http://127.0.0.1:8080/v1", "Start LocalAI first."], ["Your own OpenAI-compatible endpoint", "", "", "Any server that answers "],
    ["vLLM", "Mine", "http://127.0.0.1:8000/v1"], ["Jan", "Mine", "http://127.0.0.1:9/v1"]]);
});
await check("3.3 3.5 Add works at once without Save; the card has name, kind, Local, Key set, address and status; the key is nowhere afterwards", async () => {
  const p = await open("connections"), out = [], sent = []; p.on("request", (r) => { if ((r.postData() ?? "").includes(KEY) || r.url().includes(KEY)) sent.push(`${r.method()} ${new URL(r.url()).pathname}`); });
  const answers = []; p.on("response", async (r) => { if (r.url().includes("/api/") && !r.url().endsWith("/stream")) answers.push(await r.text().catch(() => "")); });
  await p.getByRole("button", { name: "Add connection" }).click(); await choose(p, dialog(p).getByRole("combobox"), "Your own OpenAI-compatible endpoint");
  await inDialog(p, "Name").fill("Lily"); await inDialog(p, "Address").fill(lily.url); await inDialog(p, "Key (optional)").fill(KEY); out.push(await inDialog(p, "Key (optional)").getAttribute("type"));
  await p.keyboard.press("Enter"); await gone(dialog(p)); await toast(p, "Connection added."); await says(card(p, "Lily"), "Connected · 1 model"); await focused(p, "Add connection");
  out.push(await card(p, "Lily").locator("[data-slot=badge]").allInnerTexts(), await card(p, "Lily").locator("code").innerText() === lily.url, await card(p, "Lily").getByRole("button").allInnerTexts(), await save(p).isDisabled(), sent);
  await p.getByRole("button", { name: "Edit", exact: true }).click(); await dialog(p).waitFor(); out.push(await inDialog(p, "Key (optional)").inputValue(), await inDialog(p, "Key (optional)").getAttribute("placeholder"), await dialog(p).getByRole("combobox").count());
  const s = JSON.stringify(await settings(p)), page = await p.evaluate(() => document.documentElement.outerHTML + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + location.href);
  out.push(s.includes(KEY), page.includes(KEY), answers.some((a) => a.includes(KEY)));
  return same(out, ["password", ["Own endpoint", "Local", "Key set"], true, ["Check", "Edit", "Remove"], true, ["POST /api/settings/runtimes"], "", "A key is set. Type a new one to replace it.", 0, false, false, false]);
});
await check("3.4 S6 a refused name, address or key: the server's words, everything stays, the field is selected; also without a server", () => noisy(async () => {
  const p = await open("connections", { list: [POND] }), out = [], why = async () => { await dialog(p).getByRole("alert").filter({ hasText: /\w/ }).waitFor(); return dialog(p).getByRole("alert").innerText(); };
  await p.getByRole("button", { name: "Add connection" }).click(); await dialog(p).waitFor();
  const tryIt = async (name, address, key) => { await inDialog(p, "Name").fill(name); await inDialog(p, "Address").fill(address); await inDialog(p, "Key (optional)").fill(key); const answer = name && address ? p.waitForResponse((r) => r.request().method() === "POST") : null; await dialog(p).getByRole("button", { name: "Save" }).click(); await answer; await wait(100); out.push([await why(), await active(p), await inDialog(p, "Name").inputValue() === name && await inDialog(p, "Address").inputValue() === address && await inDialog(p, "Key (optional)").inputValue() === key]); };
  await tryIt("", lily.url, KEY); await tryIt("x", "", KEY); await tryIt("pond", lily.url, KEY); await tryIt("Ollama", lily.url, KEY); await tryIt("Lily", "lily", KEY); await tryIt("Lily", lily.url, "two words");
  await p.route("**/api/settings/runtimes", (r) => r.abort()); await inDialog(p, "Key (optional)").fill(KEY); await p.keyboard.press("Enter"); await dialog(p).getByText("Couldn't reach FlowlyStack. Check that it is running.").waitFor();
  out.push(await inDialog(p, "Key (optional)").inputValue() === KEY, (await settings(p)).runtimes.length);
  return same(out, [["Give the connection a name.", "Name", true], ["Type the address.", "Address", true], ["that name is already used (names are compared without capital letters)", "Name", true], ["that name is used by the Ollama connection", "Name", true],
    ["must be a web address like http://127.0.0.1:11434", "Address", true], ["a key is one line of text without spaces (at most 500 characters)", "Key (optional)", true], true, 1]);
}));
await check("3.5 the warning about an unencrypted key follows the address, the key and the box", async () => {
  const p = await open("connections", { list: [LILY] }), w = dialog(p).getByText(/^This address is not on this computer and starts with http/), out = [], url = () => inDialog(p, "Address"), key = () => inDialog(p, "Key (optional)");
  await p.getByRole("button", { name: "Add connection" }).click(); await url().fill("http://koi.example/v1"); out.push(await w.count()); await key().fill("x"); out.push(await w.count()); await url().fill("https://koi.example/v1"); out.push(await w.count());
  await url().fill("http://localhost:9/v1"); out.push(await w.count()); await url().fill("http://koi.example/v1"); out.push(await w.count()); await key().fill(""); out.push(await w.count()); await p.keyboard.press("Escape"); await gone(dialog(p));
  await p.getByRole("button", { name: "Edit", exact: true }).click(); await url().fill("http://koi.example/v1"); out.push(await w.count()); const box = dialog(p).getByRole("checkbox", { name: "Remove the saved key" }); await box.click(); out.push(await w.count()); await key().fill("new"); out.push(await w.count());
  return same(out, [0, 1, 0, 0, 1, 0, 1, 0, 1]);
});
await check("3.3 3.5 Edit: a new name keeps the key; the box removes it, then the server refuses; Check asks again", async () => {
  const p = await open("connections", { list: [LILY] }), out = [], edit = () => p.getByRole("button", { name: "Edit", exact: true }).click();
  await says(card(p, "Lily"), "Connected · 1 model"); await edit(); out.push(await dialog(p).getByRole("heading").innerText()); await inDialog(p, "Name").fill("Water lily"); await p.keyboard.press("Enter"); await gone(dialog(p)); await toast(p, "Connection saved."); await says(card(p, "Water lily"), "Connected · 1 model"); await focused(p, "Edit");
  out.push((await settings(p)).runtimes[0].key.set); await edit(); await dialog(p).getByRole("checkbox").click(); await dialog(p).getByRole("button", { name: "Save" }).click(); await gone(dialog(p)); await says(card(p, "Water lily"), "Water lily refused the key (or needs one)");
  out.push((await settings(p)).runtimes[0].key.set, await card(p, "Water lily").locator("[data-slot=badge]").allInnerTexts()); await edit(); await inDialog(p, "Key (optional)").fill(KEY); await p.keyboard.press("Enter"); await says(card(p, "Water lily"), "Connected · 1 model");
  await lily.off(); try { await card(p, "Water lily").getByRole("button", { name: "Check" }).click(); await card(p, "Water lily").getByText(/^Cannot reach Water lily at/).waitFor(); } finally { await lily.on(); }
  await card(p, "Water lily").getByRole("button", { name: "Check" }).click(); await says(card(p, "Water lily"), "Connected · 1 model");
  return same(out, ["Edit Lily", true, false, ["Own endpoint", "Local"]]);
});
await check("3.6 S2 S8 Remove asks, with its own words for the default model; Cancel keeps; the focus goes to the title and an unsaved Ollama address stays", async () => {
  const p = await open("connections", { list: [POND, LILY] }), out = [], remove = (n) => card(p, n).getByRole("button", { name: "Remove" }).click(), words = () => question(p).locator("[data-slot=dialog-description]").innerText(), answer = async (n) => { await question(p).getByRole("button", { name: n, exact: true }).click(); await gone(question(p)); };
  await call(p, "PUT", "settings/assistant", { default: { provider: p.made[0], model: "pond-large" } }); await to(p, "about"); await to(p, "connections");
  await field(p, "connections.ollama.url").fill("http://127.0.0.1:2");
  await remove("Lily"); out.push(await question(p).getByRole("heading").innerText(), await words()); await answer("Cancel"); out.push(await card(p, "Lily").count(), await active(p));
  await remove("Lily"); await answer("Remove"); await toast(p, "Connection removed."); await gone(card(p, "Lily")); out.push(await active(p), await field(p, "connections.ollama.url").inputValue(), await status(p));
  await remove("Pond"); out.push(await words()); await answer("Remove"); await gone(card(p, "Pond")); const s = await settings(p);
  out.push(s.sections.assistant.default, s.runtimes.length, await field(p, "connections.ollama.url").inputValue(), await status(p));
  return same(out, ["Remove Lily?", "Its saved key is deleted too. Conversations that used it stay as they are.", 1, "Remove", "title", "http://127.0.0.1:2", "1 unsaved change",
    "Its saved key is deleted too. The Assistant's default model uses this connection, so the default goes back to the built-in one (Ollama). Conversations that used it stay as they are.", { provider: "ollama", model: "gemma3:1b" }, 0, "http://127.0.0.1:2", "1 unsaved change"]);
});
await check("3.6 a Remove that fails says so and the card stays", () => noisy(async () => {
  const p = await open("connections", { list: [POND] }); await p.route("**/api/settings/runtimes/*", (r) => r.abort());
  await card(p, "Pond").getByRole("button", { name: "Remove" }).click(); await question(p).getByRole("button", { name: "Remove" }).click(); await toast(p, "Could not remove: Couldn't reach FlowlyStack. Check that it is running.");
  return same(await card(p, "Pond").count(), 1);
}));

// ---- 3.7 the default model
await check("3.7 Default model: every reachable model with its connection; another connection counts as two changes; both are saved together", async () => {
  const p = await open("assistant", { list: [POND, LILY] }), box = row(p, "model").getByRole("combobox"), out = [], sent = []; p.on("request", (r) => { if (r.method() === "PUT") sent.push(r.postDataJSON()); });
  await box.waitFor(); out.push(await box.innerText()); await box.click(); await p.getByRole("option").first().waitFor(); out.push(await p.getByRole("option").allInnerTexts()); await p.getByRole("option", { name: "lily-7b · Lily" }).click(); out.push(await status(p));
  await choose(p, box, "qwen3:4b · Ollama"); out.push(await status(p)); await choose(p, box, "gemma3:1b · Ollama"); out.push(await status(p)); await choose(p, box, "qwen3:4b · Ollama");
  await saved(p); out.push(await box.innerText(), sent);
  return same(out, ["gemma3:1b · Ollama", ["gemma3:1b · Ollama", "qwen3:4b · Ollama", "pond-small · Pond", "pond-large · Pond", "lily-7b · Lily"], "2 unsaved changes", "1 unsaved change", "", "qwen3:4b · Ollama", [{ default: { model: "qwen3:4b", provider: "ollama" } }]]);
});
await check("3.7 a model with :: in its name is kept whole; one that is gone is still shown, as not installed", async () => {
  pond.models = ["koi::v2::q4", "pond-large"];
  try {
    const p = await open("assistant", { list: [POND] }), box = row(p, "model").getByRole("combobox"), out = []; await choose(p, box, "koi::v2::q4 · Pond"); await saved(p); out.push((await settings(p)).sections.assistant.default.model);
    pond.models = ["pond-large"]; await to(p, "about"); await to(p, "assistant"); await says(box, "koi::v2::q4 · not installed");
    return same(out, ["koi::v2::q4"]);
  } finally { pond.models = ["pond-small", "pond-large"]; }
});
await check("3.7 S3 nothing can be reached: a text field, with the server's reason; typing is never interrupted by a late answer", async () => {
  const p = await open("assistant", { url: NOWHERE }), f = field(p, "model"), out = []; await says(row(p, "model"), "No connection can be reached, so type the model name."); await row(p, "model").getByText(/^Cannot reach Ollama at/).waitFor();
  await f.fill("m".repeat(201)); await save(p).click(); await p.getByText(/^Could not save:/).waitFor(); out.push(await status(p));
  await f.fill("llama9:70b"); await saved(p); out.push((await settings(p)).sections.assistant.default);
  await call(p, "PUT", "settings/connections", { ollama: { url: ollama.url } }); let release; await p.route("**/api/assistant/providers", async (r) => { const a = await r.fetch(); await new Promise((ok) => { release = ok; }); return r.fulfill({ response: a }); });
  await p.reload(); await at(p, "Assistant"); await says(row(p, "model"), "Looking for installed models…"); await f.fill("koi"); while (!release) await wait(20); release(); await wait(500); await p.keyboard.type("-mine"); out.push(await f.inputValue(), await active(p));
  await title(p).focus(); await says(row(p, "model").getByRole("combobox"), "koi-mine · not installed"); out.push(await status(p));
  return same(out, ["Could not save: Default model: must be at most 200 characters", { provider: "ollama", model: "llama9:70b" }, "koi-mine", "model", "1 unsaved change"]);
});

// ---- 3.8 instructions
for (const [section, shown] of [["assistant", /^You are a senior software engineer/], ["knowledge", /^The built-in instructions are used\.$/]]) await check(`3.8 S7 ${section}: Your instructions: the built-in text in grey, the line follows the field, only spaces are none, Reset, 4,000 characters fit and 4,001 don't`, async () => {
  const path = `${section}.instructions`, p = await open(section), f = field(p, path), line = row(p, path).getByRole("status"), out = [shown.test(await f.getAttribute("placeholder")), await line.innerText()];
  const stored = async () => (await settings(p)).sections[section].instructions, saves = () => saved(p);
  await f.fill("   "); out.push(await line.innerText(), await status(p)); await f.fill("Be brief.\n\n  Use lists. "); out.push(await line.innerText(), await status(p)); await saves(); out.push(await stored());
  await f.fill(" \n "); out.push(await line.innerText(), await status(p)); await saves(); out.push(await stored(), (await settings(p)).sources[path], await f.inputValue());
  await f.fill("x".repeat(4001)); await save(p).click(); await row(p, path).getByRole("alert").waitFor(); out.push(await reason(p, path), await stored()); await f.fill("x".repeat(4000)); await saves(); out.push((await stored()).length);
  await row(p, path).getByRole("button", { name: "Reset to default" }).click(); out.push(await f.inputValue(), await line.innerText()); await saves(); out.push(await stored());
  const b = "Using the built-in text.";
  return same(out, [true, b, b, "", "", "1 unsaved change", "Be brief.\n\n  Use lists. ", b, "1 unsaved change", "", "default", "", "Your instructions: must be at most 4000 characters", "", 4000, "", b, ""]);
});

// ---- 3.9 numbers
const NUMBERS = [["assistant.context_turns", 0, 50, 6, true, "0 and 50"], ["assistant.num_ctx", 512, 131072, 4096, true, "512 and 131,072"], ["assistant.temperature", 0, 2, 0.4, false, "0 and 2"],
  ["knowledge.top_k", 1, 30, 6, true, "1 and 30"], ["knowledge.min_relevance", 0, 1, 0, false, "0 and 1"], ["knowledge.num_ctx", 512, 131072, 8192, true, "512 and 131,072"]];
await check("3.9 S4 S5 every number: both edges are saved; outside, empty, 1e and (where it must be) not whole are refused on leaving the field, and Save saves nothing", async () => {
  const out = [], bad = [];
  for (const section of ["assistant", "knowledge"]) {
    const p = await open(section), value = async (path) => (await settings(p)).sections[section][path.split(".")[1]];
    for (const [path, min, max, def, whole, range] of NUMBERS.filter(([n]) => n.startsWith(section))) {
      const f = field(p, path), want = `Type a ${whole ? "whole " : ""}number between ${range}.`; out.push([path, await f.inputValue() === String(def)]);
      for (const v of [String(max), String(min), ...(whole ? [] : ["0.75"])]) { await f.fill(v); await title(p).focus(); await saved(p); if (await value(path) !== Number(v)) bad.push([path, v, await value(path)]); }
      const kept = await value(path);
      for (const v of [String(min - 1), String(max + 1), "", "1e", ...(whole ? [`${min + 1}.5`] : [])]) {
        await f.focus(); await f.fill(""); await p.keyboard.type(v); await wait(30); const early = await reason(p, path); await title(p).focus(); await row(p, path).getByRole("alert").waitFor({ timeout: 2000 }).catch(() => {});
        const late = await reason(p, path); await save(p).click(); await p.waitForFunction((x) => document.activeElement.closest("[data-row]")?.dataset.row === x, path, { timeout: 2000 }).catch(() => {});
        if (early || late !== want || await active(p) !== path || await value(path) !== kept) bad.push([path, v, early, late, await active(p), await value(path)]);
      }
      await f.fill(String(kept)); if (await reason(p, path) || await status(p)) bad.push([path, "back", await reason(p, path), await status(p)]);
    }
  }
  return same([out, bad], [NUMBERS.map(([n]) => [n, true]), []]);
});
await check("3.9 0.40 is no change; 5000 is taken although the arrows go by 512; two wrong fields: the first one gets the focus, and nothing is saved", async () => {
  const p = await open("assistant"), out = []; await field(p, "assistant.temperature").fill("0.40"); out.push(await status(p)); await field(p, "assistant.num_ctx").fill("5000"); await saved(p); out.push((await settings(p)).sections.assistant.num_ctx);
  await row(p, "assistant.history").getByRole("switch").click(); await field(p, "assistant.temperature").fill("3"); await field(p, "assistant.context_turns").fill("51"); await save(p).click(); await p.waitForFunction(() => document.activeElement.closest("[data-row]")?.dataset.row === "assistant.context_turns");
  out.push(await reason(p, "assistant.context_turns"), await reason(p, "assistant.temperature"), await status(p), (await settings(p)).sections.assistant.history);
  return same(out, ["", 5000, "Type a whole number between 0 and 50.", "Type a number between 0 and 2.", "3 unsaved changes", true]);
});
await check("3.9 pressing a switch right after a wrong number: the reason does not move it away under the mouse", async () => {
  const p = await open("assistant", { options: { viewport: { width: 400, height: 850 } } }); await field(p, "assistant.temperature").fill("9"); const sw = row(p, "assistant.history").getByRole("switch"); await sw.scrollIntoViewIfNeeded(); await sw.click({ delay: 120 });
  await row(p, "assistant.temperature").getByRole("alert").waitFor();
  return same([await sw.getAttribute("aria-checked"), await reason(p, "assistant.temperature")], ["false", "Type a number between 0 and 2."]);
});

// ---- 3.10 the longer explanation
await check("3.10 Relevance cutoff: the i opens its explanation by mouse, keyboard and touch; Esc, leaving and a tap elsewhere close it; no dotted line", async () => {
  const p = await open("knowledge"), i = p.getByRole("button", { name: "More about Relevance cutoff" }), tip = p.locator("[data-slot=tooltip-popup]"), out = [];
  await i.scrollIntoViewIfNeeded(); await i.hover(); await tip.waitFor(); out.push((await tip.innerText()).split(/\n+/).length); await p.mouse.move(5, 5); await gone(tip);
  await i.click(); await tip.waitFor(); await p.mouse.move(5, 5); await wait(500); out.push(await tip.count()); await title(p).click(); await gone(tip);
  await p.keyboard.press("Tab"); await i.evaluate((e) => e.blur()); await p.locator("[data-row='knowledge.top_k'] [data-field]").focus(); await p.keyboard.press("Tab"); await tip.waitFor(); out.push(await i.evaluate((e) => e === document.activeElement)); await p.keyboard.press("Escape"); await gone(tip);
  out.push(await row(p, "knowledge.min_relevance").evaluate((r) => [...r.querySelectorAll("*")].filter((e) => /dotted|dashed/.test(getComputedStyle(e).textDecorationStyle + getComputedStyle(e).borderBottomStyle)).length));
  const q = await open("knowledge", { options: { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } } }), j = q.getByRole("button", { name: "More about Relevance cutoff" }), t2 = q.locator("[data-slot=tooltip-popup]");
  await j.scrollIntoViewIfNeeded(); await j.tap(); await t2.waitFor(); await wait(500); const b = await t2.boundingBox(); out.push(await t2.count(), b.x >= 0 && b.x + b.width <= 400); await j.tap(); await gone(t2); await j.tap(); await t2.waitFor(); await row(q, "knowledge.top_k").locator("p").first().tap(); await gone(t2);
  return same(out, [3, 1, true, 0, 1, true]);
});

// ---- 3.11 3.12 the embedding model
await check("3.11 Embedding model: the list, all models, not installed, none installed, the command with Copy, Refresh, and Ollama gone", async () => {
  const p = await open("knowledge", { options: { permissions: ["clipboard-read", "clipboard-write"] } }), r = row(p, "knowledge.embedding_model"), box = r.getByRole("combobox"), out = [], list = async () => { await box.click(); await p.getByRole("option").first().waitFor(); const l = await p.getByRole("option").allInnerTexts(); await p.keyboard.press("Escape"); await gone(p.getByRole("listbox")); return l; };
  const host = new URL(ollama.url).host, refresh = () => r.getByRole("button", { name: "Refresh" }).click(); await says(r, `Ollama · Local (${host})`); out.push(await box.innerText(), await list());
  await r.getByRole("button", { name: "Show all installed models" }).click(); await r.getByRole("button", { name: "Show embedding models only" }).waitFor(); await wait(300); out.push((await list()).length);
  await choose(p, box, "qwen3:4b"); await r.getByRole("button", { name: "Show embedding models only" }).click(); await wait(300); out.push(await box.innerText(), await status(p));
  await r.getByRole("button", { name: "Copy" }).click(); out.push(await p.evaluate(() => navigator.clipboard.readText()));
  await call(p, "PUT", "settings/knowledge", { embedding_model: "old-embed" }); await p.reload(); await at(p, "Knowledge"); await says(box, "old-embed · not installed");
  const models = ollama.models; ollama.models = ["gemma3:1b"]; try { await refresh(); await says(r, `No embedding model is installed on Local (${host}). Get one with the command below, then press Refresh.`); } finally { ollama.models = models; }
  await ollama.off(); try { await refresh(); await r.getByText(/^Cannot reach Ollama at .* Check the address in Connections\.$/).waitFor(); out.push(await box.innerText()); } finally { await ollama.on(); } await refresh(); await says(r, `Ollama · Local (${host})`);
  return same(out, ["None chosen yet", ["None chosen yet", "embeddinggemma:latest", "nomic-embed-text:latest"], 5, "qwen3:4b", "1 unsaved change", "ollama pull embeddinggemma", "old-embed"]);
});
await check("3.11 S3 the list can't be loaded: it says so, and Refresh helps", () => noisy(async () => {
  const p = await open("about"); let fail = true; await p.route("**/api/collections/setup", (r) => (fail ? r.abort() : r.fallback())); await to(p, "knowledge"); const r = row(p, "knowledge.embedding_model");
  await says(r, "Could not read the installed models. Press Refresh to try again."); fail = false; await r.getByRole("button", { name: "Refresh" }).click(); await r.getByText(/^Ollama · Local/).waitFor();
}));
await check("3.12 another embedding model: first nothing to ask; then Index everything again? No keeps the index and says what that means; Yes indexes again", async () => {
  const p = await open("knowledge"), box = row(p, "knowledge.embedding_model").getByRole("combobox"), index = () => call(p, "GET", "collections/index"), out = []; const saveIt = () => saved(p);
  const until = async (f) => { for (let i = 0; i < 100; i++) { const s = await index(); if (f(s)) return s; await wait(250); } throw new Error("the index did not get there: " + JSON.stringify(await index())); };
  await row(p, "knowledge.embedding_model").getByText(/^Ollama · Local/).waitFor(); await choose(p, box, "embeddinggemma:latest"); await saveIt(); await wait(500); out.push(await question(p).count()); const had = (await until((s) => s.vectors > 0 && !s.vector_pending)).vectors;
  await choose(p, box, "nomic-embed-text:latest"); await saveIt(); await question(p).waitFor(); out.push(await question(p).getByRole("heading").innerText(), await question(p).locator("[data-slot=dialog-description]").innerText(), await question(p).getByRole("button", { name: "Index again" }).evaluate((e) => e.classList.contains("bg-destructive")));
  const embeds = ollama.seen.filter((x) => x.path === "/api/embed").length; await p.keyboard.press("Escape"); await gone(question(p)); await toast(p, "Search stays keyword-only until you index again."); await wait(1500); const still = await index(); out.push(still.needs_rebuild, still.vectors === had, ollama.seen.filter((x) => x.path === "/api/embed").length === embeds);
  await choose(p, box, "embeddinggemma:latest"); await saveIt(); await wait(500); out.push(await question(p).count());   // back to the old model: nothing to do
  await choose(p, box, "nomic-embed-text:latest"); await saveIt(); await question(p).getByRole("button", { name: "Index again" }).click(); await gone(question(p)); await toast(p, "Indexing again with the new model."); const done = await until((s) => s.vectors === had && !s.vector_pending); out.push(done.needs_rebuild, done.model, await active(p));
  await field(p, "knowledge.top_k").fill("7"); const seen = []; p.on("request", (r) => { if (r.url().includes("/collections/index")) seen.push(r.url()); }); await saveIt(); await wait(500); out.push(seen.length);
  return same(out, [0, "Index everything again?", "Your documents and prompts were indexed with another model. Index them again with nomic-embed-text:latest? Going back to the old model later re-embeds nothing.", false, true, true, true, 0, false, "nomic-embed-text:latest", "title", 0]);
});

// ---- 3.13
await check("3.13 the switches and the words to ignore are saved", async () => {
  const p = await open("knowledge"), out = [];
  for (const path of ["knowledge.auto_index", "knowledge.history"]) await row(p, path).getByRole("switch").click();
  out.push(await field(p, "knowledge.gallery_ignore_words").getAttribute("placeholder")); await field(p, "knowledge.gallery_ignore_words").fill("buddy, orchard"); out.push(await status(p)); await saved(p); const k = (await settings(p)).sections.knowledge; out.push(k.auto_index, k.history, k.gallery_ignore_words);
  await to(p, "assistant"); await row(p, "assistant.history").getByRole("switch").click(); await saved(p); out.push((await settings(p)).sections.assistant.history);
  return same(out, ["buddy, projectname", "3 unsaved changes", false, false, "buddy, orchard", false]);
});

// ---- 3.14
await check("3.14 a connection is asked for its models only when Connections or Assistant opens, after a Save or a change there, and on Check; never with text", async () => {
  const p = await open("about", { list: [POND] }), out = []; let asked = 0; p.on("request", (r) => { if (r.url().endsWith("/api/assistant/providers")) asked++; });
  const step = async (name, f) => { const a = asked, b = pond.seen.length; await f(); await wait(700); out.push([name, asked - a, pond.seen.length - b]); };
  pond.seen.length = 0;
  await step("start", async () => { await p.reload(); await at(p, "About"); });
  await step("general", () => to(p, "general")); await step("knowledge", () => to(p, "knowledge")); await step("save knowledge", async () => { await field(p, "knowledge.top_k").fill("9"); await save(p).click(); }); await step("connections", () => to(p, "connections"));
  await step("check ollama", () => p.getByRole("button", { name: "Check connection" }).click()); await step("check card", () => card(p, "Pond").getByRole("button", { name: "Check" }).click());
  await step("save", async () => { await field(p, "connections.ollama.url").fill(ollama.url + "/x"); await save(p).click(); }); await step("edit", async () => { await card(p, "Pond").getByRole("button", { name: "Edit" }).click(); await inDialog(p, "Name").fill("Pond 2"); await p.keyboard.press("Enter"); });
  await step("assistant", () => to(p, "assistant")); await step("save assistant", async () => { await field(p, "assistant.num_ctx").fill("4097"); await save(p).click(); }); await step("back to about", () => to(p, "about"));
  const strange = pond.seen.filter((x) => x.method !== "GET" || x.path !== "/v1/models" || x.body || x.key).length;
  const one = [1, 2], none = [0, 0];   // the server asks a connection twice for one answer: is it there, and what does it have
  return same([out, strange], [[["start", ...none], ["general", ...none], ["knowledge", ...none], ["save knowledge", ...none], ["connections", ...one], ["check ollama", ...one], ["check card", ...one], ["save", ...one], ["edit", ...one], ["assistant", ...one], ["save assistant", ...one], ["back to about", ...none]], 0]);
});
await check("leaving with unsaved text asks first; Discard, and the next section starts clean", async () => {
  const p = await open("assistant"); await field(p, "assistant.num_ctx").fill("9"); await p.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Connections" }).click(); await question(p).getByRole("button", { name: "Discard" }).click(); await at(p, "Connections"); const s = await status(p); await to(p, "assistant");
  return same([s, await field(p, "assistant.num_ctx").inputValue(), await reason(p, "assistant.num_ctx")], ["", "4096", ""]);
});

// ---- look
for (const [width, height] of [[1180, 620], [960, 530], [720, 400]]) await check(`dialogs fit at ${width} x ${height}, by day and night: buttons inside the window, only the middle scrolls`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open("connections", { list: [LILY], options: { viewport: { width, height }, colorScheme } });
    for (const name of ["Add connection", "Edit"]) {
      await p.getByRole("button", { name, exact: true }).click(); await dialog(p).waitFor(); if (name === "Add connection") { await choose(p, dialog(p).getByRole("combobox"), "Your own OpenAI-compatible endpoint"); await inDialog(p, "Key (optional)").fill("x"); } await inDialog(p, "Address").fill("http://koi.example/v1"); await settled(p);
      out.push(await dialog(p).evaluate((d) => { const r = d.getBoundingClientRect(), b = [...d.querySelectorAll("[data-slot=dialog-footer] button")].map((x) => x.getBoundingClientRect()); return r.top >= 0 && r.bottom <= innerHeight && b.length === 2 && b.every((x) => x.top >= 0 && x.bottom <= innerHeight && x.left >= 0 && x.right <= innerWidth); }));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/models-${name.split(" ")[0]}-${width}-${colorScheme}.png` }); await p.keyboard.press("Escape"); await gone(dialog(p));
    }
  }
  return same([...new Set(out)], [true]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) await check(`look at ${width} x ${height}: nothing scrolls sideways, no text under 12px, fields 32px high and at most 360px wide`, async () => {
  const out = [];
  for (const colorScheme of ["light", "dark"]) {
    const p = await open("connections", { list: [POND, LILY], options: { viewport: { width, height }, colorScheme } }); await says(card(p, "Lily"), "Connected · 1 model");
    for (const section of ["connections", "assistant", "knowledge"]) {
      await to(p, section); if (section !== "connections") await p.locator("[data-row]").first().getByRole("combobox").waitFor(); await settled(p);
      out.push(await p.evaluate((narrow) => [document.documentElement.scrollWidth <= innerWidth && document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth, [...document.querySelectorAll("main *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length,
        [...document.querySelectorAll("[data-row] [data-slot=input-control], [data-row] [data-slot=select-trigger]")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 360.5 || (!narrow && Math.abs(b.height - 32) > 0.5); }).length], width < 640));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/models-${section}-${width}-${colorScheme}.png` });
    }
  }
  return same([...new Set(out.map((x) => JSON.stringify(x)))], [JSON.stringify([true, 0, 0])]);
});
problems.splice(first, problems.length, ...problems.slice(first).filter((m) => !/status of 400.*5188/.test(m)));   // the refusals these checks asked for
for (const s of [ollama, pond, lily]) await s.off();
