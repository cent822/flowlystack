// The chat of a collection (stage 6, step 4: lines 4.x and the repairs S6-R16 to R22). Loaded by collection-documents.mjs, whose server,
// ports and fake Ollama it uses: the test ports are used up. Nothing here reaches a real model.
import { check, noisy, same, signedIn } from "./setup.mjs";

export async function chatChecks({ APP, ollama, send, put, get, make, open, until, wait, said, hash, main }) {
  let garden = "", other = "", empty = "";
  const box = (p) => main(p).getByRole("textbox", { name: "Your question" }), turns = (p) => main(p).locator("[data-turn]"), last = (p) => turns(p).last();
  const answer = (p) => last(p).locator("[data-answer]"), status = (p) => main(p).locator("[data-status]"), note = (p) => main(p).locator("[data-note]");
  const side = (p) => main(p).getByRole("complementary", { name: "Conversations" }), rows = (p) => side(p).locator("li[data-chat]");
  const row = (p, title) => rows(p).filter({ has: p.getByRole("button", { name: title, exact: true }) });
  const stopButton = (p) => main(p).getByRole("button", { name: "Stop", exact: true }), ask = (p) => p.getByRole("alertdialog");
  const model = (p) => main(p).getByRole("combobox", { name: "Chat model" }), head = (p) => main(p).getByRole("region", { name: "Conversation", exact: true }).getByRole("heading", { level: 2 });
  const panel = (p) => p.getByRole("dialog", { name: "Search options" });
  const chats = async (p, id = garden) => (await get(p, `collections/${id}/chats`)).items;
  const asked = () => ollama.seen.filter((r) => r.path === "/api/chat").map((r) => JSON.parse(r.body));
  const listed = (p) => model(p).filter({ hasText: /Local|Remote/ }).waitFor();   // a question sent before the models are listed stays in the box
  const chat = async (col = garden, options) => { const p = await open(col, options, "chat"); await listed(p); return p; };
  const again = async (p) => { await p.reload(); await listed(p); };
  const say = async (p, words) => { await box(p).fill(words); await box(p).press("Enter"); };
  const answered = async (p, words) => { await say(p, words); await last(p).getByRole("button", { name: "Copy answer" }).waitFor(); };
  const options = async (p) => { await main(p).getByRole("button", { name: "Search options" }).click(); await panel(p).waitFor(); };
  const pick = async (p, row_, item) => { await row(p, row_).getByRole("button", { name: "Conversation options" }).click(); await p.getByRole("menuitem", { name: item }).click(); };
  const clear = async (p, id = garden) => { for (const c of await chats(p, id)) await send(p, "DELETE", `collections/${id}/chats/${c.id}`); };

  await check("4.1 4.2 a collection with documents and My prompts open on Chat, an empty one on Documents; the empty chat's words; asking nothing contacts no model", async () => {
    const p = await signedIn("#/dashboard", undefined, APP), out = [];
    ollama.models = ["embeddinggemma:latest", "gemma3:1b", "qwen3:4b"];
    await send(p, "PUT", "settings/assistant", { default: { provider: "ollama", model: "gemma3:1b" } });
    await send(p, "PUT", "settings/knowledge", { embedding_model: "embeddinggemma:latest", auto_index: true });
    garden = await make(p, "Chat garden"); other = await make(p, "Spring list"); empty = await make(p, "Empty chat shelf");
    await put(p, garden, "fish.md", "# Fish\n\nFeed a pinch in the morning."); await put(p, garden, "water.md", "# Water\n\nTest the water weekly."); await put(p, other, "spring.md", "# Spring\n\nClean the filter.");
    await until(async () => (await get(p, "collections/index")).state === "running", false);
    const before = asked().length;
    for (const id of [garden, "prompts", empty]) {
      await p.evaluate((h) => { location.hash = h; }, "#/collections/" + id);
      await p.waitForFunction((i) => new RegExp(`${i}/(chat|documents)$`).test(location.hash), id);
      out.push(hash(p).split("/").at(-1));
    }
    await p.evaluate((h) => { location.hash = h; }, `#/collections/${empty}/chat`); await main(p).locator("[data-empty]").waitFor();
    out.push((await main(p).locator("[data-empty]").innerText()).replace(/\n+/g, "\n"));
    await p.evaluate((h) => { location.hash = h; }, "#/collections/prompts/chat"); await main(p).locator("[data-empty]").filter({ hasText: "your prompts" }).waitFor();
    out.push((await main(p).locator("[data-empty]").innerText()).split("\n")[0], await box(p).getAttribute("placeholder"), asked().length - before);
    return same(out, ["chat", "chat", "documents", "Ask about Empty chat shelf\nThis collection has no documents yet. Add some on the Documents tab. Answers cite their sources as numbered chips.", "Ask about your prompts", "Ask about your prompts…", 0]);
  });

  await check("4.8 the box grows to 240px; Enter sends, Shift+Enter is a new line; empty and composed text send nothing", async () => {
    const p = await chat(), out = [], height = () => box(p).evaluate((e) => e.offsetHeight), before = asked().length;
    out.push(await height()); await box(p).fill("a\nb\nc\nd\ne"); out.push(await height() > 100); await box(p).fill("line\n".repeat(30)); out.push(await height());
    await box(p).fill("   "); await box(p).press("Enter");
    await box(p).fill("one"); await box(p).press("Shift+Enter"); out.push(await box(p).inputValue());
    await box(p).dispatchEvent("keydown", { key: "Enter", isComposing: true }); await wait(400);
    out.push(asked().length - before, await turns(p).count());
    return same(out, [56, true, 240, "one\n", 0, 0]);
  });

  await check("4.9 4.18 4.21 S6-R16 Thinking, then the text as it arrives, with Stop; Enter does nothing meanwhile; the status line; the answer as text, never HTML (its numbers are buttons and its proposal a card, step 5)", async () => {
    const p = await chat(), out = [], before = asked().length;
    ollama.pace = 30;
    await say(p, "stuck here"); await main(p).getByText("Thinking…").waitFor(); out.push(await stopButton(p).count());
    await box(p).fill("typed meanwhile"); await box(p).press("Enter"); await wait(300); out.push(await box(p).inputValue(), await stopButton(p).count(), asked().length - before);
    await stopButton(p).click(); await stopButton(p).waitFor({ state: "detached" });
    ollama.reply = "Feed a <b>pinch</b> [1].\n\n<<<PROMPT\nnew words\nPROMPT>>>";
    await answered(p, "What about the fish?");
    out.push(await answer(p).innerText(), await answer(p).locator("b").count(), await status(p).innerText(), await box(p).inputValue(), await box(p).evaluate((e) => e === document.activeElement));
    await rows(p).first().waitFor(); out.push(await head(p).innerText(), await rows(p).allInnerTexts());
    const sent = asked().at(-1);
    out.push(sent.model, sent.messages.at(-1).content, sent.messages[0].content.includes("pinch in the morning"));
    ollama.reply = "Feed a pinch [1].";
    return same(out, [1, "typed meanwhile", 1, 1, "Feed a <b>pinch</b> 1.", 0, "Last message: 2 passages sent · meaning + keyword search. gemma3:1b, 8,192 tokens of context.", "", true, "What about the fish?", ["What about the fish?"], "gemma3:1b", "What about the fish?", false]);
  });

  await check("4.21 Copy takes the answer; 4.3 rows under Pinned, Today and the older days", async () => {
    const p = await chat(garden, { permissions: ["clipboard-read", "clipboard-write"] }), out = [];
    await clear(p); await again(p);
    await answered(p, "copy me"); await last(p).getByRole("button", { name: "Copy answer" }).click();
    out.push(await until(() => p.evaluate(() => navigator.clipboard.readText()), "Feed a pinch [1]."));
    const now = Date.now() / 1000, midnight = new Date().setHours(0, 0, 0, 0) / 1000, day = 86400;
    const items = [["pinned", now - 100 * day, true], ["today", now], ["yesterday", midnight - 3600], ["week", midnight - 3 * day], ["month", midnight - 12 * day], ["old", midnight - 60 * day]].map(([id, updated_at, pinned]) => ({ id: "ch-" + id, title: id, updated_at, pinned: !!pinned }));
    await p.route(`**/api/collections/${garden}/chats`, (r) => r.fulfill({ json: { history: true, items } }));
    await p.reload(); await row(p, "old").waitFor();
    out.push(await side(p).locator("section").evaluateAll((l) => l.map((s) => [s.querySelector("h3").textContent, s.querySelector("li").textContent])));
    return same(out, ["Feed a pinch [1].", [["Pinned", "pinned"], ["Today", "today"], ["Yesterday", "yesterday"], ["Previous 7 days", "week"], ["Previous 30 days", "month"], ["Older", "old"]]]);
  });

  await check("4.9 4.10 Stop keeps what arrived and cuts the model off; with nothing arrived nothing is saved", async () => {
    const p = await chat(), out = [];
    await clear(p); await again(p);
    ollama.pace = 100;
    let cut = ollama.cut;
    await say(p, "stuck again"); await main(p).getByText("Thinking…").waitFor(); await wait(300); await stopButton(p).click();
    await status(p).filter({ hasText: "Stopped" }).waitFor(); out.push(await last(p).locator("[data-answer]").count());
    await wait(900); out.push((await chats(p)).length);   // the server closes a silent model only when its first word arrives
    // ... and the conversation that got nothing is forgotten, so the next question starts a new one
    out.push(await head(p).count());
    const sends = []; p.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/chat")) sends.push(r.postDataJSON().chat); });
    await say(p, "stuck once more"); await stopButton(p).click(); await status(p).filter({ hasText: "Stopped" }).waitFor(); out.push(sends);
    cut = ollama.cut;
    await say(p, "slow one"); await answer(p).filter({ hasText: "piece 3" }).waitFor(); out.push(await last(p).getByRole("button", { name: "Copy answer" }).count()); await stopButton(p).click();
    await status(p).filter({ hasText: "Stopped. What arrived is kept." }).waitFor(); out.push(await last(p).getByText("stopped", { exact: true }).count(), await until(() => ollama.cut > cut, true));
    await row(p, "slow one").waitFor(); out.push(await rows(p).count());
    return same(out, [0, 0, 0, ["", ""], 0, 1, true, 1]);   // the two questions after a silent one each start anew
  });

  await check("4.11 the page follows the answer; scrolling up stops that and shows Latest", async () => {
    const p = await chat(garden, { viewport: { width: 1180, height: 560 } }), out = [];
    const gap = () => main(p).evaluate((m) => Math.round(m.scrollHeight - m.scrollTop - m.clientHeight));
    ollama.pace = 100;
    await say(p, "long one"); await answer(p).filter({ hasText: "Line 30" }).waitFor();
    out.push(await gap() < 80, await main(p).getByRole("button", { name: "Latest" }).count());
    await main(p).hover(); await p.mouse.wheel(0, -600); await main(p).getByRole("button", { name: "Latest" }).waitFor();
    const at = await main(p).evaluate((m) => m.scrollTop); await wait(600); out.push(await main(p).evaluate((m) => m.scrollTop) === at);
    await main(p).getByRole("button", { name: "Latest" }).click(); await wait(300); out.push(await gap() < 80, await main(p).getByRole("button", { name: "Latest" }).count());
    await last(p).getByRole("button", { name: "Copy answer" }).waitFor({ timeout: 20000 });
    return same(out, [true, 0, true, true, 0]);
  });

  await check("4.12 4.13 4.14 the thread stays through Documents and back, not through a reload; leaving stops the answer and keeps it; New chat stops and empties", async () => {
    const p = await chat(), out = [], tab = (name) => main(p).getByRole("navigation", { name: "Collection" }).getByRole("link", { name });
    await clear(p); await again(p);
    ollama.pace = 100;
    for (const [words, leave] of [["slow tab", () => tab("Documents").click()], ["slow side", () => p.getByRole("complementary", { name: "Primary" }).getByRole("link", { name: "Trash" }).click()]]) {
      const cut = ollama.cut;
      await say(p, words); await answer(p).filter({ hasText: "piece 3" }).waitFor(); await leave();
      out.push(await until(() => ollama.cut > cut, true));
      await p.evaluate((h) => { location.hash = h; }, `#/collections/${garden}/chat`); await answer(p).filter({ hasText: "piece 3" }).waitFor(); await listed(p);
      out.push(await stopButton(p).count(), await last(p).getByText("stopped", { exact: true }).count(), await status(p).innerText());
    }
    out.push(await turns(p).count(), await until(async () => (await chats(p))[0]?.title, "slow tab"));
    await again(p); await row(p, "slow tab").waitFor(); out.push(await turns(p).count());
    const cut = ollama.cut;
    await say(p, "slow new"); await answer(p).filter({ hasText: "piece 3" }).waitFor(); await side(p).getByRole("button", { name: "New chat" }).click();
    out.push(await turns(p).count(), await stopButton(p).count(), await until(() => ollama.cut > cut, true));
    await wait(900); out.push(await turns(p).count(), await status(p).innerText(), await box(p).evaluate((e) => e === document.activeElement));
    await row(p, "slow new").waitFor();
    return same(out, [true, 0, 1, "", true, 0, 1, "", 2, "slow tab", 0, 0, 0, true, 0, "", true]);
  });

  await check("4.4 4.6 S6-R20 the menu: Rename keeps the dialog on a refusal, Pin, both exports, the title above the thread", async () => {
    const p = await chat(), out = [], dialog = p.getByRole("dialog", { name: "Rename conversation" });
    await clear(p); await again(p);
    await answered(p, "first question"); await row(p, "first question").waitFor();
    await row(p, "first question").getByRole("button", { name: "Conversation options" }).click(); await p.getByRole("menuitem").first().waitFor();
    out.push(await p.getByRole("menuitem").allInnerTexts()); await p.keyboard.press("Escape");
    await pick(p, "first question", "Rename"); const field = dialog.getByLabel("Title");
    await field.fill(" "); await field.press("Enter"); out.push(await dialog.getByRole("alert").innerText());
    await p.route("**/chats/ch-*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { detail: "The disk is full." } }) : r.fallback()));
    await field.fill("Feeding");
    await noisy(async () => { await dialog.getByRole("button", { name: "Rename", exact: true }).click(); await dialog.getByText("Could not rename: The disk is full.").waitFor(); });
    out.push(await field.inputValue()); await p.unrouteAll(); await dialog.getByRole("button", { name: "Rename", exact: true }).click(); await dialog.waitFor({ state: "hidden" });
    await row(p, "Feeding").waitFor(); out.push(await head(p).innerText());
    await pick(p, "Feeding", "Pin"); await side(p).getByRole("region", { name: "Pinned" }).waitFor();
    for (const format of ["Markdown", "JSON"]) {
      const file = p.waitForEvent("download"); await pick(p, "Feeding", "Export as " + format);
      out.push(/\.(md|json)$/.exec((await file).suggestedFilename())?.[1]);
    }
    await head(p).locator("..").getByRole("button", { name: "Conversation options" }).click(); await p.getByRole("menuitem", { name: "Unpin" }).click(); await side(p).getByRole("region", { name: "Today" }).waitFor();
    return same(out, [["Rename", "Pin", "Export as Markdown", "Export as JSON", "Delete"], "Give it a title.", "Feeding", "Feeding", "md", "json"]);
  });

  await check("4.5 4.7 S6-R19 opening a saved one brings its turns and Search in; only a missing one is gone; Delete asks, and the open one starts anew", async () => {
    const p = await chat(), out = [];
    await clear(p); await again(p);
    await options(p); await panel(p).getByRole("checkbox", { name: "Spring list" }).click(); await p.keyboard.press("Escape");
    await answered(p, "both shelves"); await row(p, "both shelves").waitFor();
    await p.reload(); await row(p, "both shelves").waitFor(); out.push(await note(p).innerText(), await turns(p).count());
    await row(p, "both shelves").getByRole("button", { name: "both shelves" }).click(); await turns(p).first().waitFor();
    out.push(await note(p).innerText(), await turns(p).count(), await answer(p).innerText(), await head(p).innerText(), await status(p).innerText());
    await side(p).getByRole("button", { name: "New chat" }).click();
    await noisy(async () => {
      for (const [code, words] of [[500, "Could not open the conversation: no"], [404, "That conversation no longer exists."]]) {
        await p.route("**/chats/ch-*", (r) => r.fulfill({ status: code, json: { detail: "no" } }));
        await row(p, "both shelves").getByRole("button", { name: "both shelves" }).click(); await said(p, words); await p.unrouteAll();
      }
    });
    await row(p, "both shelves").getByRole("button", { name: "both shelves" }).click(); await turns(p).first().waitFor();
    await pick(p, "both shelves", "Delete"); await ask(p).waitFor();
    out.push(await ask(p).locator("[data-slot=dialog-description]").innerText());
    await ask(p).getByRole("button", { name: "Cancel" }).click(); await ask(p).waitFor({ state: "hidden" }); out.push(await rows(p).count(), await turns(p).count());
    await pick(p, "both shelves", "Delete"); await ask(p).getByRole("button", { name: "Delete" }).click(); await side(p).getByText("Your conversations will be listed here.").waitFor();
    out.push(await turns(p).count(), await head(p).count());
    return same(out, ["", 0, "2 collections", 1, "Feed a pinch 1.", "both shelves", "", "Delete “both shelves” for good? Its saved questions, answers and sources are removed and can't be restored.", 1, 1, 0, 0]);
  });

  await check("4.15 4.16 4.18 S6-R21 the + menu stays open; the search switch is remembered; at least one stays; the note and the status line say what went", async () => {
    const p = await chat(), out = [], check_ = (name) => panel(p).getByRole("checkbox", { name }), press = (name) => panel(p).getByRole("button", { name, exact: true }).click();
    await options(p);
    await press("On"); out.push(await note(p).innerText());
    await check_("Spring list").click(); out.push(await panel(p).count(), await note(p).innerText());
    await check_("Chat garden").click(); out.push(await note(p).innerText());
    await check_("Spring list").click(); await said(p, "Keep at least one to search."); out.push(await check_("Spring list").getAttribute("aria-checked"), await panel(p).count());
    await check_("Chat garden").click(); await check_("Spring list").click(); await press("Off"); out.push(await note(p).innerText()); await p.keyboard.press("Escape");
    await answered(p, "no looking"); out.push(await status(p).innerText());
    await again(p); out.push(await note(p).innerText(), await p.evaluate(() => localStorage.getItem("co-chat-retrieval")));
    await options(p); await press("Auto"); await p.keyboard.press("Escape");
    await answered(p, "thanks"); out.push(await status(p).innerText());
    await send(p, "PUT", "settings/knowledge", { min_relevance: 0.999 });
    await answered(p, "zebra quartz?"); out.push((await status(p).innerText()).replace(/\d\.\d\d\)/, "n)"));
    await send(p, "PUT", "settings/knowledge", { min_relevance: 0 });
    return same(out, ["Always search", 1, "Always search · 2 collections", "Always search · Spring list", "true", 1, "No search",
      "Last message: not searched (search is Off). gemma3:1b, 8,192 tokens of context.", "No search", "off",
      "Last message: not searched (chit-chat). gemma3:1b, 8,192 tokens of context.",
      "Last message: 0 passages sent · 2 passages below your relevance cutoff 0.999 (best match n) · meaning + keyword search. gemma3:1b, 8,192 tokens of context."]);
  });

  await check("4.17 4.20 S6-R22 Local and Remote, the last choice remembered; no model server: said so, Send keeps the question, try again", async () => {
    const p = await chat(), out = [];
    await model(p).click(); await p.getByRole("option").first().waitFor(); out.push(await p.getByRole("option").allInnerTexts()); await p.getByRole("option", { name: "qwen3:4b · Local" }).click();
    await again(p); await model(p).filter({ hasText: "qwen3" }).waitFor(); out.push(await p.evaluate(() => localStorage.getItem("co-chat-model")));
    await p.route("**/api/assistant/providers", async (r) => { const a = await (await r.fetch()).json(); a.providers.forEach((x) => { x.kind = "remote"; }); await r.fulfill({ json: a }); });
    await p.reload(); await model(p).filter({ hasText: "Remote" }).waitFor(); await p.unrouteAll();
    await ollama.off();
    const before = asked().length;
    await p.reload(); await main(p).locator("[data-off]").waitFor();
    out.push((await main(p).locator("[data-off]").innerText()).replace(/\s+/g, " "), await model(p).isDisabled());
    await say(p, "anyone there?"); await said(p, "Pick a chat model first (is Ollama running?)."); out.push(await box(p).inputValue(), await turns(p).count());
    await ollama.on(); await main(p).getByRole("button", { name: "try again" }).click(); await main(p).locator("[data-off]").waitFor({ state: "detached" });
    await model(p).filter({ hasText: "Local" }).waitFor(); out.push(asked().length - before);
    await p.evaluate(() => localStorage.removeItem("co-chat-model"));
    return same(out, [["gemma3:1b · Local", "qwen3:4b · Local"], "ollama::qwen3:4b", "The model server can't be reached. Check Settings › Connections, then try again.", true, "anyone there?", 0, 0]);
  });

  await check("4.19 S6-R17 a model error stands in place of the answer and the question goes back into the box; with some text it counts as stopped", async () => {
    const p = await chat(), out = [];
    await say(p, "refuse please"); await answer(p).filter({ hasText: "crashed" }).waitFor(); await stopButton(p).waitFor({ state: "detached" });
    out.push(await answer(p).innerText(), await box(p).inputValue(), await status(p).innerText());
    await answered(p, "break please"); out.push(await answer(p).innerText(), await last(p).getByText("stopped", { exact: true }).count(), await box(p).inputValue(), await status(p).innerText());
    await p.route(`**/api/collections/${garden}/chat`, (r) => r.fulfill({ status: 500, json: { detail: "the server said no" } }));
    await noisy(async () => { await say(p, "server says no"); await answer(p).filter({ hasText: "Could not get an answer" }).waitFor(); });
    out.push(await answer(p).innerText(), await until(() => box(p).inputValue(), "server says no"));
    await p.unrouteAll();
    await box(p).fill(""); await answered(p, "after that");
    out.push(asked().at(-1).messages.filter((m) => /refuse|break|server says/.test(m.content)).length);
    return same(out, ["the model crashed", "refuse please", "", "Half an answer", 1, "", "Stopped. What arrived is kept.", "Could not get an answer: the server said no", "server says no", 0]);
  });

  await check("4.22 S6-R18 history off, with a list and without; a list that can't be loaded says so, with Try again", async () => {
    const p = await chat(), out = [];
    await send(p, "PUT", "settings/knowledge", { history: false });
    await p.reload(); await rows(p).first().waitFor(); out.push(await side(p).getByText("History is off in Settings. New conversations are not saved.").count());
    await clear(p); await again(p); await side(p).getByText("History is off, so conversations are kept only while this page is open.").waitFor();
    await answered(p, "kept here only"); await wait(500); out.push(await rows(p).count(), await head(p).count(), (await chats(p)).length);
    await send(p, "PUT", "settings/knowledge", { history: true });
    let fail = true;
    await p.route(`**/api/collections/${garden}/chats`, (r) => (fail ? r.fulfill({ status: 500, json: { detail: "no" } }) : r.fallback()));
    await noisy(async () => { await p.reload(); await side(p).getByText("Could not load the conversations.").waitFor(); });
    fail = false; await side(p).getByRole("button", { name: "Try again" }).click(); await side(p).getByText("Your conversations will be listed here.").waitFor();
    return same(out, [1, 0, 0, 0]);
  });

  await check("4.23 the keys, as set and changed: Focus, Send (also stops), New chat; ⌘K New chat, also from Documents", async () => {
    const p = await chat(), out = [], focused = () => box(p).evaluate((e) => e === document.activeElement);
    await box(p).evaluate((e) => e.blur()); await p.keyboard.press("Meta+Alt+K"); out.push(await focused());
    ollama.pace = 100;
    await box(p).fill("slow by key"); await p.keyboard.press("Meta+Alt+E"); await answer(p).filter({ hasText: "piece 2" }).waitFor();
    await p.keyboard.press("Meta+Alt+E"); await status(p).filter({ hasText: "Stopped" }).waitFor();
    await p.keyboard.press("Meta+Alt+H"); out.push(await turns(p).count(), await focused());
    await send(p, "PUT", "settings/hotkeys", { cofocus: "mod+shift+y" });
    try {
      await again(p); await wait(500); await box(p).evaluate((e) => e.blur()); await p.keyboard.press("Meta+Shift+Y"); out.push(await focused());
    } finally { await send(p, "PUT", "settings/hotkeys", { cofocus: "mod+alt+k" }); }
    const palette = async () => { await p.keyboard.press("Meta+K"); await p.getByRole("option", { name: /^New chat/ }).click(); };
    await answered(p, "before the palette"); await palette(); out.push(await turns(p).count());
    await answered(p, "again"); await main(p).getByRole("navigation", { name: "Collection" }).getByRole("link", { name: "Documents" }).click();
    await palette(); await box(p).waitFor(); out.push(hash(p).endsWith("/chat"), await turns(p).count());
    return same(out, [true, 0, true, true, 0, true, 0]);
  });

  await check("4.24 day, night, 1180 x 560 and 400 wide: the columns, the thread at most 900px, the box at the bottom, nothing runs off the side; touch", async () => {
    const p0 = await chat(), out = [];
    await clear(p0); await again(p0); ollama.pace = 4;
    await answered(p0, "long for the sizes " + "lantern".repeat(20));
    await say(p0, "long again"); await last(p0).getByRole("button", { name: "Copy answer" }).waitFor({ timeout: 20000 });
    for (const [viewport, colorScheme, touch] of [[{ width: 1600, height: 900 }, "light"], [{ width: 1600, height: 900 }, "dark"], [{ width: 1180, height: 560 }, "light"], [{ width: 400, height: 800 }, "dark", true]]) {
      const p = await chat(garden, { viewport, colorScheme, ...(touch ? { hasTouch: true, isMobile: true } : {}) }), go = (l) => (touch ? l.tap() : l.click());
      await go(rows(p).first().getByRole("button").first()); await turns(p).first().waitFor(); await wait(300);
      out.push(await p.evaluate(() => { const m = document.querySelector("main"); return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth; }));
      const [a, c] = [await side(p).boundingBox(), await main(p).getByRole("region", { name: "Conversation", exact: true }).boundingBox()];
      out.push((viewport.width < 800 ? a.y + a.height <= c.y : a.x + a.width <= c.x) && c.width <= 900 && (viewport.width < 800 || Math.abs(a.width - (viewport.width >= 1280 ? a.width : 200)) < 2));
      const b = await main(p).locator("[data-box]").boundingBox(); out.push(b.y + b.height <= viewport.height && b.y + b.height > viewport.height - 100);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/chat-${viewport.width}-${colorScheme}.png` });
      await go(main(p).getByRole("button", { name: "Search options" })); await panel(p).waitFor(); await wait(400);
      out.push(await panel(p).evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }));
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/chat-${viewport.width}-${colorScheme}-options.png` });
    }
    return same(out, Array(16).fill(true));
  });
}
