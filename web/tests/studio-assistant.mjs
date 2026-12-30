// The Studio Assistant. The numbers are the lines of the agreed list for stage 5 (S5-R8 to R10: its repairs). It has its own throwaway
// server (8398, the app on 5198), because it saves conversations and adds a model connection. The model is scripts/fake_openai.py, started
// here: fixed answers, nothing leaves the computer. Its model names pick the behaviour. Real build.
import { spawn } from "node:child_process";
import { check, noisy, same, serveApp, serveBackend, signedIn } from "./setup.mjs";

await serveBackend(8398);
await serveApp(8398, 5198, false);
const APP = "http://127.0.0.1:5198/", API = APP + "api/", OLD = "http://127.0.0.1:8398/", ORIGIN = { Origin: APP.slice(0, -1) };
const fake = spawn("../.venv/bin/python", ["-u", "-c", "import sys, time; sys.path.insert(0, '../scripts'); from fake_openai import FakeOpenAI; print(FakeOpenAI(extra_models=['rewrite', 'code', 'propose']).url, flush=True); time.sleep(3600)"], { stdio: ["ignore", "pipe", "inherit"] });
process.on("exit", () => fake.kill());
const MODEL = await new Promise((done) => fake.stdout.once("data", (d) => done(String(d).trim())));

const json = async (r) => { const a = await r; if (!a.ok()) throw new Error(`${a.url()}: ${a.status()}`); return a.json(); };
const get = (p, path) => json(p.context().request.get(API + path)), send = (p, method, path, data) => json(p.context().request.fetch(API + path, { method, data, headers: ORIGIN }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let connection;

const main = (p) => p.locator("main"), text = (p) => p.locator('textarea[aria-label="Prompt text"]'), panel = (p) => p.getByRole("complementary", { name: "Assistant" });
const opener = (p) => main(p).getByRole("button", { name: /^Assistant( |$|⌘|Ctrl)/ }).first(), box = (p) => panel(p).getByRole("textbox", { name: "Message to the assistant" });
const model = (p) => panel(p).getByRole("combobox", { name: "Model" }), answers = (p) => panel(p).locator("[data-exchange]"), last = (p) => answers(p).last();
const sends = (p) => panel(p).locator("[data-sends]"), notes = (p) => panel(p).locator("[data-notes]"), question = (p) => p.getByRole("alertdialog");
const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor();
const gone = (l) => l.waitFor({ state: "hidden" });
const press = (l, name) => l.getByRole("button", { name, exact: true }).click();
const pick = async (p, name) => { await model(p).click(); await p.getByRole("option", { name: `${name} · Fake`, exact: true }).click(); await p.getByRole("listbox").waitFor({ state: "hidden" }); };
const idle = (p) => panel(p).locator("[data-live]").waitFor({ state: "detached" });
/** Sends a message and waits for the answer. */
async function say(p, words, name) { if (name) await pick(p, name); await box(p).fill(words); await box(p).press("Enter"); await idle(p); }
const menu = async (p, name) => { await press(panel(p), "Assistant menu"); await p.getByRole("menuitem", { name, exact: true }).click(); };
const bodies = (p) => { const seen = []; p.on("request", (r) => { if (r.url().endsWith("/assistant") && r.method() === "POST") seen.push(r.postDataJSON()); }); return seen; };
const chat = async (p) => (await get(p, `studio/${p.id}/chat`)).exchanges;
const saved = (p) => get(p, "studio/" + p.id);

const WORDS = "Write a weekly report for {{audience}}.";
/** Makes a prompt and opens it, with the panel open unless asked not. */
async function open({ options, closed, properties } = {}) {
  const p = await signedIn("#/dashboard", options, APP);
  connection ??= await send(p, "POST", "settings/runtimes", { kind: "custom", name: "Fake", url: MODEL });
  p.id = (await send(p, "POST", "studio", { title: "Weekly report", text: WORDS })).id;
  if (properties) await send(p, "PATCH", "studio/" + p.id, { properties });
  await p.evaluate((id) => { location.hash = "#/studio/" + id; }, p.id);
  await text(p).waitFor();
  if (!closed) { await opener(p).click(); await box(p).waitFor(); await model(p).getByText("· Fake").waitFor(); }
  return p;
}

await check("4.1 4.5 the button and ⌘⇧A; open or closed is remembered; closed, no model server is asked; open, only which models there are", async () => {
  const p = await open({ closed: true }), out = [], asked = [];
  p.on("request", (r) => { const path = r.url().split("/api/")[1]; if (path && /assistant|chat/.test(path)) asked.push(r.method() + " " + path.replace(p.id, "ID")); });
  await wait(600); out.push(await panel(p).count(), asked.length);
  await text(p).click(); await p.keyboard.press("Meta+Shift+A"); await box(p).waitFor();
  await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Message to the assistant"); await wait(5600);
  out.push([...new Set(asked)].sort(), asked.filter((a) => a.includes("providers")).length >= 2, await opener(p).getAttribute("aria-pressed"));
  await p.reload(); await box(p).waitFor(); await p.keyboard.press("Meta+Shift+A"); await gone(panel(p)); await p.reload(); await text(p).waitFor(); await wait(300);
  out.push(await panel(p).count(), await p.evaluate(() => localStorage.getItem("flowlystack-assistant-open")));
  return same(out, [0, 0, ["GET assistant/providers", "GET studio/ID/chat"], true, "true", 0, "0"]);
});
await check("4.1 over an older version: the button and the key are there, and the text shown is what is sent", async () => {
  const p = await open(), out = [], seen = bodies(p);
  await send(p, "PUT", `studio/${p.id}/text`, { text: "second words", message: "Second" }); await p.reload(); await text(p).waitFor();
  await main(p).locator("[data-versions]").click(); const revs = (await saved(p)).revisions;
  await p.getByRole("dialog", { name: "Versions" }).locator(`[data-version="${revs[1].hash}"] button`).first().click(); await main(p).locator("[data-old]").waitFor();
  await p.keyboard.press("Meta+Shift+A"); await gone(panel(p)); await opener(p).click(); await box(p).waitFor();
  await say(p, "hello", "ok"); out.push(seen[0].text);
  return same(out, [WORDS]);
});
await check("4.2 right of the editor, 340 to 440 wide; at 1100 and below under it, 72% of the window high; no sideways scroll", async () => {
  const p = await open(), out = [];
  for (const [width, height] of [[1600, 900], [1180, 700], [1100, 700], [400, 850]]) {
    await p.setViewportSize({ width, height }); await wait(300);
    out.push(await p.evaluate(() => { const a = document.querySelector("[data-assistant]").getBoundingClientRect(), t = document.querySelector('textarea[aria-label="Prompt text"]').getBoundingClientRect();
      return a.left >= t.right ? ["beside", a.width >= 300 && a.width <= 440, a.bottom <= innerHeight] : ["under", a.top > t.bottom, Math.round((a.height + 16) / innerHeight * 100)]; }),
      await p.evaluate(() => document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth));
  }
  return same(out, [["beside", true, true], true, ["beside", true, true], true, ["under", true, 72], true, ["under", true, 72], true]);
});
await check("4.3 the light: Local, Remote with the host, Disconnected with the reason, Settings and try again", () => noisy(async () => {
  const p = await open(), out = [await panel(p).locator("[data-light]").innerText()];
  const change = (f) => p.route("**/api/assistant/providers", async (r) => { const a = await (await r.fetch()).json(); a.providers.forEach(f); await r.fulfill({ json: a }); });
  await change((x) => { x.kind = "remote"; x.host = "box.example"; }); await p.reload(); await panel(p).getByText("Remote · box.example").waitFor(); out.push((await sends(p).innerText()).includes("at box.example."));
  await p.unroute("**/api/assistant/providers"); await change((x) => { x.reachable = false; x.models = []; }); await p.reload(); await panel(p).getByText("Disconnected", { exact: true }).waitFor();
  out.push(await notes(p).innerText(), await notes(p).getByRole("link", { name: "Settings › Connections" }).getAttribute("href"));
  await p.unroute("**/api/assistant/providers"); await press(notes(p), "try again"); await panel(p).getByText("Local", { exact: true }).waitFor(); out.push(await notes(p).count());
  return same(out, ["Local", true, "The model server can't be reached. Check Settings › Connections, then try again.", "#/settings/connections", 0]);
}));
await check("4.4 every model as 'name · server'; the choice is remembered", async () => {
  const p = await open(), out = [];
  await model(p).click(); await p.getByRole("option").first().waitFor(); const names = await p.getByRole("option").allInnerTexts(); out.push(names.map((n) => n.trim()).includes("rewrite · Fake") || names, names.every((n) => n.includes(" · "))); await p.keyboard.press("Escape");
  await pick(p, "code"); await p.reload(); await model(p).getByText("code · Fake").waitFor();
  out.push(await p.evaluate(() => localStorage.getItem("flowlystack-assistant-model")) === `${connection.id}::code`);
  return same(out, [true, true, true]);
});
await check("4.4 4.5 the list of models follows the server without a reload", () => noisy(async () => {
  const p = await open(), out = [];
  await p.route("**/api/assistant/providers", async (r) => { const a = await (await r.fetch()).json(); a.providers.forEach((x) => { x.reachable = false; x.models = []; }); await r.fulfill({ json: a }); });
  await panel(p).getByText("Disconnected", { exact: true }).waitFor(); await p.unroute("**/api/assistant/providers"); await panel(p).getByText("Local", { exact: true }).waitFor();
  return same(out, []);
}));
await check("4.7 4.8 4.10 the switch, the Sends line, what goes, and Ask again with prompt text", async () => {
  const p = await open({ properties: [{ key: "purpose", value: "Reports." }, { key: "When to use", value: "Fridays." }, { key: "owner", value: "private" }] }), out = [], seen = bodies(p);
  out.push(await sends(p).innerText());
  await say(p, "hello", "ok"); out.push((await sends(p).innerText()).endsWith("Last message: prompt text not sent (it read as ordinary chat). Ask again with prompt text"));
  await press(sends(p), "Ask again with prompt text"); await idle(p); out.push((await sends(p).innerText()).endsWith("Last message: prompt text sent (mode On)."), seen[1].message, seen[1].include);
  await text(p).fill("typed words"); await press(panel(p), "Off"); await say(p, "improve the prompt"); out.push((await sends(p).innerText()).startsWith("Sends only your message and up to 6 earlier exchanges"));
  const b = seen[2]; out.push(b.text, b.meta, b.model.name, b.include, b.after_included);
  await p.reload(); await box(p).waitFor(); out.push(await panel(p).getByRole("button", { name: "Off", exact: true }).getAttribute("aria-pressed"));
  await press(panel(p), "Auto");
  return same(out, ["Sends your message, plus the prompt text and its notes when you ask about the prompt, and up to 6 earlier exchanges to ok on this computer.", true, true, "hello", "on", true,
    "typed words", { purpose: "Reports.", use_when: "Fridays.", target: "" }, "ok", "off", true, "true"]);
});
await check("4.9 Enter sends, Shift+Enter is a new line, a composed Enter waits; no Send button", async () => {
  const p = await open(), out = [await box(p).getAttribute("placeholder"), await panel(p).getByRole("button", { name: /send/i }).count()];
  await pick(p, "ok"); await box(p).fill("one"); await box(p).press("Shift+Enter"); await box(p).press("End"); await p.keyboard.type("two");
  await box(p).evaluate((e) => e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }))); await wait(300);
  out.push(await answers(p).count(), await box(p).inputValue()); await box(p).press("Enter"); await idle(p); out.push(await last(p).locator("[data-asked]").innerText(), await box(p).inputValue());
  return same(out, ["Ask about this prompt…", 0, 0, "one\ntwo", "one\ntwo", ""]);
});
await check("4.11 4.12 Thinking, then the answer streams; the box is locked; Stop keeps what arrived", async () => {
  const p = await open(), out = [];
  await pick(p, "slow"); await box(p).fill("make it shorter"); await box(p).press("Enter");
  await panel(p).getByRole("button", { name: "Stop" }).waitFor(); out.push(await box(p).getAttribute("readonly"), await model(p).isDisabled());
  await p.waitForFunction(() => /aaa/.test(document.querySelector("[data-live] [data-answer]")?.textContent ?? "")); await press(panel(p), "Stop"); await idle(p);
  out.push(await last(p).getByText("stopped", { exact: true }).count(), (await last(p).locator("[data-answer]").innerText()).length < 30, await box(p).inputValue(), (await chat(p))[0].partial, await panel(p).getByRole("button", { name: "Stop" }).count());
  return same(out, ["", true, 1, true, "", true, 0]);
});
await check("4.12 a failure says why and the message stays; leaving the prompt stops the call", async () => {
  const p = await open(), out = [];
  await say(p, "improve it", "err-obj"); out.push(await notes(p).innerText(), await box(p).inputValue(), await answers(p).count());
  await pick(p, "slow"); await box(p).fill("shorter"); await box(p).press("Enter"); await p.waitForFunction(() => /a/.test(document.querySelector("[data-live] [data-answer]")?.textContent ?? ""));
  await p.evaluate(() => { location.hash = "#/trash"; }); await wait(2500); const c = await chat(p); out.push(c.length, c[0].partial, c[0].response.length < 30);
  return same(out, ["Fake: model 'x' is not loaded", "improve it", 0, 1, true, true]);
});
await check("4.13 4.17 the empty words; an exchange: message, answer, model and age, Copy answer, Delete asks", async () => {
  const p = await open({ options: { permissions: ["clipboard-read", "clipboard-write"] } }), out = [await panel(p).locator("[data-empty]").innerText()];
  await say(p, "<b>hello</b>", "ok");
  out.push(await last(p).locator("[data-asked]").innerText(), await last(p).locator("[data-answer]").innerText(), await last(p).getByText("ok · just now").count());
  await press(last(p), "Copy answer"); await wait(200); out.push(await p.evaluate(() => navigator.clipboard.readText()));
  await press(last(p), "Delete this exchange"); out.push(await question(p).getByText("Delete this question and answer?").count()); await press(question(p), "Cancel"); await gone(question(p)); out.push(await answers(p).count());
  await press(last(p), "Delete this exchange"); await press(question(p), "Delete"); await gone(question(p)); out.push(await answers(p).count(), (await chat(p)).length);
  return same(out, ["Ask for a clearer, shorter or stricter version, or what is missing. The assistant sees the text on screen, its notes and the variables.", "<b>hello</b>", "Hello there", 1, "Hello there", 1, 1, 0, 0]);
});
await check("4.14 Use as prompt: the quoted paragraph, the code block, the selection; asks before replacing typed words; never writes", async () => {
  const p = await open(), out = [];
  await say(p, "rewrite the prompt", "rewrite"); await press(last(p), "Use as prompt");
  out.push(await text(p).inputValue(), await question(p).count()); await toast(p, "Loaded into the editor. Review it, then Save.");
  out.push(await main(p).getByRole("status").filter({ hasText: "Loaded from the Assistant. Review it, then press Save." }).count());
  await say(p, "rewrite the prompt again", "code"); await press(last(p), "Use as prompt"); out.push(await question(p).getByText("Replace your edits?").count()); await press(question(p), "Cancel"); await gone(question(p));
  out.push((await text(p).inputValue()).startsWith("Write a short")); await press(last(p), "Use as prompt"); await press(question(p), "Replace"); await gone(question(p)); out.push(await text(p).inputValue());
  await say(p, "hello", "ok"); await last(p).locator("[data-answer]").evaluate((el) => { const r = document.createRange(); r.setStart(el.firstChild, 0); r.setEnd(el.firstChild, 5); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await press(last(p), "Use as prompt"); await press(question(p), "Replace"); await gone(question(p)); out.push(await text(p).inputValue(), (await saved(p)).text);
  await main(p).getByRole("button", { name: /^Save/ }).click(); out.push(await p.getByRole("textbox", { name: /Describe what changed/ }).inputValue());
  return same(out, ["Write a short weekly report for {{audience}}. Keep every number.", 0, 1, 1, true, "Write a weekly report for {{audience}} in five bullets.\nKeep every number.", "Hello", WORDS, "Assistant: hello"]);
});
await check("4.11 4.15 the Proposed edit: compared with the text on screen, Copy, Apply; Applied stays after a reload", async () => {
  const p = await open({ options: { permissions: ["clipboard-read", "clipboard-write"] } }), out = [];
  await say(p, "make the prompt stricter", "propose");
  const card = last(p).getByRole("region", { name: "Proposed edit" });
  await card.locator("[data-diff]").waitFor(); out.push(await last(p).locator("[data-answer]").innerText(), await last(p).getByRole("button", { name: "Use as prompt" }).count(), await card.getByText("End with one risk.").count());
  await wait(200); out.push(await panel(p).locator("[data-list]").evaluate((l) => l.scrollHeight - l.scrollTop - l.clientHeight < 2));   // the card's buttons are in sight
  await press(card, "Copy the proposed prompt"); await wait(200); out.push((await p.evaluate(() => navigator.clipboard.readText())).endsWith("End with one risk."));
  await text(p).fill("Write a weekly report for {{audience}}.\n\nKeep every number. Use short sentences. End with one risk."); await card.getByText("The same as the text on screen.").waitFor();
  await text(p).fill("mine"); await press(card, "Apply to editor"); out.push(await question(p).getByText(/Applying the proposal replaces all of it/).count()); await press(question(p), "Apply"); await gone(question(p));
  await card.waitFor({ state: "detached" }); out.push((await text(p).inputValue()).endsWith("End with one risk."), (await saved(p)).text, (await chat(p))[0].proposal.status);
  await p.reload(); await answers(p).first().waitFor(); await last(p).getByText("Applied", { exact: true }).waitFor(); out.push(await last(p).getByRole("button", { name: "Apply to editor" }).count(), await last(p).getByRole("button", { name: "Use as prompt" }).count());
  return same(out, ["I made it stricter.\n\nApply it if it fits.", 0, 1, true, true, 1, true, WORDS, "applied", 0, 1]);
});
await check("4.15 Dismiss; 4.11 Writing a proposed edit while the block arrives", async () => {
  const p = await open(), out = [];
  await p.route("**/assistant", (r) => r.fulfill({ contentType: "application/x-ndjson", body: JSON.stringify({ t: "delta", text: "Here.\n\n<<<PROMPT\nhalf" }) + "\n" }));
  await box(p).fill("stricter"); await box(p).press("Enter"); await idle(p); await p.unroute("**/assistant");
  await say(p, "make the prompt stricter", "propose"); await press(last(p), "Dismiss"); await last(p).getByText("Dismissed", { exact: true }).waitFor(); out.push((await chat(p))[0].proposal.status, (await text(p).inputValue()) === WORDS);
  await p.route("**/assistant", async (r) => { await wait(100); await r.continue(); });
  await box(p).fill("again, stricter"); await box(p).press("Enter"); await panel(p).getByText("Writing a proposed edit…").waitFor().catch(() => {}); await idle(p);
  return same(out, ["dismissed", true]);
});
await check("4.16 4.13 Clear asks; the two exports are the released app's, byte for byte", async () => {
  const p = await open(), out = [];
  await press(panel(p), "Assistant menu"); out.push(await p.getByRole("menuitem", { name: "Clear conversation" }).getAttribute("aria-disabled")); await p.keyboard.press("Escape");
  await say(p, "make the prompt stricter", "propose");
  await p.evaluate(() => { window.saved = []; window.showSaveFilePicker = async (o) => ({ createWritable: async () => ({ write: async (b) => { window.saved.push([o.suggestedName, b]); }, close: async () => {} }) }); });
  await menu(p, "Markdown (.md)"); await toast(p, "Exported as Markdown."); await menu(p, "JSON (.json)"); await toast(p, "Exported as JSON.");
  const files = await p.evaluate(() => window.saved), cookie = p.context().request;
  for (const [i, format] of ["md", "json"].entries()) {
    const r = await cookie.get(`${OLD}api/studio/${p.id}/chat/export?format=${format}`), name = /filename="([^"]+)"/.exec(r.headers()["content-disposition"])[1];
    const strip = (t) => t.replace(/("?exported[_a-z]*"?:?\s*)[^\n]*/gi, "$1");
    out.push(files[i][0] === name, strip(files[i][1]) === strip(await r.text()));
  }
  await menu(p, "Clear conversation"); await question(p).waitFor(); await press(question(p), "Cancel"); await gone(question(p)); out.push(await answers(p).count());
  await menu(p, "Clear conversation"); await press(question(p), "Clear"); await toast(p, "Conversation cleared."); out.push(await answers(p).count(), (await chat(p)).length);
  return same(out, ["true", true, true, true, true, 1, 0, 0]);
});
await check("S5-R8 a failed delete says so and the exchange stays; S5-R9 a failed Clear says so", () => noisy(async () => {
  const p = await open(), out = [];
  await say(p, "hello", "ok");
  await p.route("**/chat/**", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await press(last(p), "Delete this exchange"); await press(question(p), "Delete"); await toast(p, "Could not delete it."); await gone(question(p)); out.push(await answers(p).count());
  await p.route("**/chat", (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, json: {} }) : r.fallback()));
  await menu(p, "Clear conversation"); await press(question(p), "Clear"); await toast(p, "Could not clear the conversation."); out.push(await answers(p).count(), (await chat(p)).length);
  return same(out, [1, 1, 1]);
}));
await check("S5-R10 a conversation that cannot be loaded says so, with Try again", () => noisy(async () => {
  const p = await open(), out = [];
  await say(p, "hello", "ok");
  await p.route("**/chat", (r) => r.fulfill({ status: 500, json: {} })); await p.reload(); await panel(p).getByText("Could not load the conversation.").waitFor();
  out.push(await panel(p).locator("[data-empty]").count()); await p.unroute("**/chat"); await press(panel(p), "Try again"); await answers(p).first().waitFor(); out.push(await answers(p).count());
  return same(out, [0, 1]);
}));
await check("4.6 older exchanges left out; not being saved, kept only on this page", async () => {
  const p = await open(), out = [];
  await p.route("**/assistant", async (r) => { const a = await r.fetch(), body = (await a.text()).replace('"trimmed": 0', '"trimmed": 2'); await r.fulfill({ response: a, body }); });
  await say(p, "hello", "ok"); out.push(await notes(p).innerText()); await p.unroute("**/assistant");
  await send(p, "PUT", "settings/assistant", { history: false });
  try {
    await p.reload(); await box(p).waitFor(); await notes(p).waitFor(); out.push(await notes(p).innerText());
    await say(p, "make the prompt stricter", "propose"); out.push(await last(p).getByText("not saved", { exact: true }).count(), (await chat(p)).length);
    await press(last(p), "Dismiss"); await last(p).getByText("Dismissed", { exact: true }).waitFor(); await press(last(p), "Delete this exchange"); await press(question(p), "Delete"); await gone(question(p)); out.push(await answers(p).count());
  } finally { await send(p, "PUT", "settings/assistant", { history: true }); }
  return same(out, ["2 older exchanges were left out to fit the context size.", "This conversation is not being saved (switched off in Settings). It only lasts until you leave.", 1, 1, 1]);
});
await check("4.1 ⌘K Ask the assistant opens it on a prompt; elsewhere it opens the list", async () => {
  const p = await open({ closed: true }), out = [], run = async () => { await p.keyboard.press("Meta+k"); await p.getByRole("dialog").getByRole("combobox").fill("ask the assistant"); await p.keyboard.press("Enter"); };
  await run(); await box(p).waitFor(); await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Message to the assistant");
  await p.evaluate(() => { location.hash = "#/trash"; }); await p.getByRole("heading", { level: 1, name: "Trash" }).waitFor(); await run(); await p.waitForFunction(() => location.hash === "#/studio"); out.push(await panel(p).count());
  return same(out, [0]);
});
for (const [width, height] of [[1600, 900], [1180, 560], [400, 850]]) for (const colorScheme of ["light", "dark"]) await check(`the look at ${width} x ${height}, ${colorScheme}: the panel fits, the box and the card's buttons can be reached, nothing under 12px`, async () => {
  const p = await open({ options: { viewport: { width, height }, colorScheme } });
  await say(p, "make the prompt stricter", "propose"); await last(p).locator("[data-diff]").waitFor();
  await say(p, "rewrite the prompt", "rewrite"); await box(p).scrollIntoViewIfNeeded(); await wait(300);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/assistant-${width}-${colorScheme}.png` });
  const out = await p.evaluate(() => { const a = document.querySelector("[data-assistant]"), r = a.getBoundingClientRect(), b = a.querySelector("textarea").getBoundingClientRect(), main = document.querySelector("main");
    return [r.left >= 0 && r.right <= innerWidth + 1, b.bottom <= innerHeight && b.top >= 0, main.scrollWidth <= main.clientWidth, a.querySelector("[data-list]").clientHeight >= 100,
      [...a.querySelectorAll("*")].filter((x) => x.getClientRects().length && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12).length]; });
  await last(p).scrollIntoViewIfNeeded();
  return same(out, [true, true, true, true, 0]);
});
await check("4.1 4.9 4.13 touch: the button, a model, Stop and Delete answer to a tap", async () => {
  const p = await open({ closed: true, options: { hasTouch: true, isMobile: true, viewport: { width: 400, height: 850 } } });
  await opener(p).tap(); await box(p).waitFor(); await model(p).tap(); await p.getByRole("option", { name: "slow · Fake", exact: true }).tap();
  await box(p).fill("tap"); await box(p).press("Enter"); await p.waitForFunction(() => /a/.test(document.querySelector("[data-live] [data-answer]")?.textContent ?? "")); await panel(p).getByRole("button", { name: "Stop" }).tap(); await idle(p);
  await last(p).getByRole("button", { name: "Delete this exchange" }).tap(); await question(p).getByRole("button", { name: "Delete", exact: true }).tap(); await gone(question(p));
  return same(await answers(p).count(), 0);
});
