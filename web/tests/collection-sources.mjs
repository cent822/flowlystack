// Sources and proposals in the chat of a collection (stage 6, step 5: lines 5.x and the repairs S6-R23 and R24). Loaded by
// collection-documents.mjs, whose server, ports and fake Ollama it uses: the test ports are used up. Nothing here reaches a real model.
// Most checks answer the chat call themselves (`reply`), so that the passages and the proposal are exactly what the check needs; the checks
// of what the server keeps (Used, Dismissed) use the real call and the fake Ollama.
import { check, noisy, same, signedIn } from "./setup.mjs";

const frame = (...events) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";
const finished = (extra = {}) => ({ t: "done", searched: true, why: "question", best: 0.9, cutoff: 0, below: 0, included: [], dropped: 0, cut: 0, trimmed: 0, model: { provider: "ollama", name: "gemma3:1b" }, params: { num_ctx: 8192 }, chat: null, ...extra });
const block = (words) => `<<<PROMPT\n${words}\nPROMPT>>>`;

export async function sourcesChecks({ APP, ollama, send, put, get, make, open, until, wait, main }) {
  let garden = "", empty = "", studio = "", studioText = "", library = "";
  const box = (p) => main(p).getByRole("textbox", { name: "Your question" }), turns = (p) => main(p).locator("[data-turn]"), last = (p) => turns(p).last();
  const model = (p) => main(p).getByRole("combobox", { name: "Chat model" }), listed = (p) => model(p).filter({ hasText: /Local|Remote/ }).waitFor();
  const chat = async (col = garden, options, tab = "chat") => { const p = await open(col, options, tab); if (tab === "chat") await listed(p); return p; };
  const say = async (p, words) => { await box(p).fill(words); await box(p).press("Enter"); };
  const answered = async (p, words) => { const n = await turns(p).count(); await say(p, words); await turns(p).nth(n).getByRole("button", { name: "Copy answer" }).waitFor(); };
  const answer = (p) => last(p).locator("[data-answer]"), side = (p) => p.locator("[data-sources]"), cards = (p) => side(p).locator("[data-source]");
  const button = (p) => main(p).getByRole("button", { name: "Sources", exact: true }), count = (p) => button(p).locator("[data-count]");
  const cite = (p, n) => main(p).locator(`button[data-cite="${n}"]`), names = (p) => cards(p).evaluateAll((l) => l.map((c) => c.querySelector("strong").textContent));
  const key = (p) => p.keyboard.press("ControlOrMeta+Alt+KeyG"), conversations = (p) => main(p).getByRole("complementary", { name: "Conversations" });
  const card = (p) => main(p).locator("[data-proposal]").last(), pressed = async (p) => (await button(p).getAttribute("aria-pressed")) === "true";
  const tab = (p, name) => main(p).getByRole("navigation", { name: "Collection" }).getByRole("link", { name });
  const reply = (p, make_) => p.route(/\/api\/collections\/[^/]+\/chat$/, (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: make_(r.request().postDataJSON().message) });
  });
  const P = (cite_, name, over = {}) => ({ id: `pa-${name}-${cite_}`, cite: cite_, source: "document", ref: "kd-made", name, score: 0.5, locator: "Intro", text: "Text of " + name, collections: [garden], ...over });
  const found = (passages, extra = {}) => ({ t: "sources", searched: true, mode: "hybrid", note: "", passages, chat: null, ...extra });
  const prompt = (p) => p.getByRole("textbox", { name: "Prompt text" }), hash = (p) => new URL(p.url()).hash;
  const status = (p, words) => p.getByRole("status").filter({ hasText: words });
  const clear = async (p, id = garden) => { for (const c of (await get(p, `collections/${id}/chats`)).items) await send(p, "DELETE", `collections/${id}/chats/${c.id}`); };
  const toast = (p, words) => p.locator("[data-slot=toast-popup]:not([data-ending-style])").getByText(words, { exact: true }).waitFor({ timeout: 8000 });
  const stored = (p) => p.evaluate(() => sessionStorage.getItem("flowlystack-draft"));

  await check("5.x setup: a collection with documents, an empty one, a Studio prompt and a Library prompt to propose edits for", async () => {
    const p = await signedIn("#/dashboard", undefined, APP);
    ollama.models = ["embeddinggemma:latest", "gemma3:1b", "qwen3:4b"];
    await send(p, "PUT", "settings/connections", { ollama: { url: ollama.url } });
    await send(p, "PUT", "settings/assistant", { default: { provider: "ollama", model: "gemma3:1b" } });
    await send(p, "PUT", "settings/knowledge", { embedding_model: "embeddinggemma:latest", auto_index: true, history: true });
    garden = await make(p, "Source garden"); empty = await make(p, "Source empty");
    await put(p, garden, "fish.md", "# Fish\n\nFeed a pinch in the morning."); await put(p, garden, "water.md", "# Water\n\nTest the water weekly.");
    await until(async () => (await get(p, "collections/index")).state === "running", false);
    studioText = "Write a weekly report for {{audience}}.\nKeep every number.";
    studio = (await send(p, "POST", "studio", { title: "Report writer", text: studioText, tags: [] })).id;
    library = (await get(p, "prompts?page_size=1")).items[0].id;
    return studio.startsWith("ps-") && !!library;
  });

  await check("5.1 5.2 5.3 5.8 the button counts the sources; closed on every visit; opened and closed every way; a known number is a button, an unknown one stays text", async () => {
    const p = await chat(), out = [];
    await clear(p); await p.reload(); await listed(p);
    out.push(await button(p).count(), await count(p).count(), await pressed(p), await side(p).count());
    ollama.reply = "Feed a pinch [1]. Test weekly [2]. Nothing here [7].";
    await answered(p, "How much do I feed the fish?");
    out.push(await answer(p).innerText(), await cite(p, 1).count(), await cite(p, 7).count(), await count(p).innerText(), await side(p).count());
    await button(p).click(); out.push(await pressed(p), await side(p).count(), await cards(p).count());
    await side(p).getByRole("button", { name: "Close sources" }).click(); out.push(await pressed(p), await side(p).count());
    await key(p); out.push(await side(p).count()); await key(p); out.push(await side(p).count());
    await last(p).getByRole("button", { name: "2 sources" }).click(); out.push(await side(p).count());
    await p.keyboard.press("Escape"); out.push(await side(p).count());   // from 1280px Esc does not close the column
    await side(p).getByRole("button", { name: "Close sources" }).click(); out.push(await side(p).count());
    await cite(p, 2).focus(); await p.keyboard.press("Enter");
    out.push(await side(p).count(), await cards(p).evaluateAll((l) => l.filter((c) => c.hasAttribute("data-flash")).map((c) => c.dataset.cite)));
    await conversations(p).getByRole("button", { name: "New chat" }).click();
    out.push(await side(p).count(), (await side(p).innerText()).split("\n")[0]);   // New chat leaves it open
    await p.reload(); await listed(p); out.push(await side(p).count());
    await answered(p, "once more"); await button(p).click(); await tab(p, "Documents").click();
    await tab(p, "Chat").click(); await listed(p); out.push(await side(p).count(), await pressed(p));
    return same(out, [1, 0, false, 0, "Feed a pinch 1. Test weekly 2. Nothing here [7].", 1, 0, "2", 0, true, 1, 2, false, 0, 1, 0, 1, 1, 0, 1, ["2"], 1, "Sources", 0, 0, false]);
  });

  await check("5.4 the column from 1280px narrows the thread; below it a drawer from the right over the page, at any width, by day and night, with touch", async () => {
    const out = [], layout = async (p) => ({ side: (await side(p).count()) ? await side(p).boundingBox() : null, thread: await main(p).getByRole("region", { name: "Conversation", exact: true }).boundingBox() });
    const lit = (p) => cards(p).evaluateAll((l) => l.filter((c) => c.hasAttribute("data-flash")).map((c) => c.dataset.cite)), gone = (p) => side(p).waitFor({ state: "detached" });
    ollama.reply = "Feed a pinch [1]. Test weekly [2].";
    let p = await chat(garden, { viewport: { width: 1600, height: 900 } });
    await answered(p, "layout one"); await button(p).click(); await side(p).waitFor();
    out.push((await layout(p)).side.width, await side(p).evaluate((e) => e.tagName));
    p = await chat(garden, { viewport: { width: 1300, height: 800 } });
    await answered(p, "layout wide"); const closed = (await layout(p)).thread.width; await button(p).click(); await side(p).waitFor();
    const open_ = await layout(p);
    out.push(open_.thread.width < closed, open_.side.x >= open_.thread.x + open_.thread.width);
    p = await chat(garden, { viewport: { width: 1180, height: 560 }, colorScheme: "dark" });
    await answered(p, "layout two"); await button(p).click(); await side(p).waitFor(); await wait(500);
    const drawer = await layout(p);
    out.push(await side(p).getAttribute("role"), drawer.side.width <= 320, Math.round(drawer.side.x + drawer.side.width), drawer.thread.width > 700);
    await cite(p, 2).click(); out.push(await lit(p));   // the page behind it stays usable
    await p.keyboard.press("Escape"); await gone(p); out.push(await side(p).count());
    p = await chat(garden, { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true });
    await answered(p, "layout three"); await button(p).tap(); await side(p).waitFor(); await wait(500);
    out.push((await layout(p)).side.width <= 320, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await side(p).getByRole("button", { name: "Close sources" }).tap(); await gone(p); out.push(await side(p).count());
    await cite(p, 1).tap(); await side(p).waitFor(); out.push(await lit(p));
    return same(out, [240, "ASIDE", true, true, "dialog", true, 1180, true, ["2"], 0, true, true, 0, ["1"]]);
  });

  await check("5.5 S6-R24 before a question: what is searched; My prompts; no documents; documents that cannot be loaded say so, with Try again", () => noisy(async () => {
    const out = [];
    let p = await chat(); await clear(p); await p.reload(); await listed(p); await button(p).click();
    out.push((await side(p).innerText()).replace(/\n+/g, " | "));
    p = await chat("prompts"); await button(p).click(); out.push((await side(p).innerText()).replace(/\n+/g, " | "));
    p = await chat(empty); await button(p).click(); out.push((await side(p).innerText()).replace(/\n+/g, " | "));
    p = await chat(garden); await p.route(new RegExp(`/api/collections/${garden}/documents$`), (r) => r.fulfill({ status: 500, json: { detail: "no" } }));
    await p.reload(); await listed(p); await button(p).click();
    await side(p).getByText("Could not load the documents.").waitFor(); out.push(await side(p).getByRole("button", { name: "Try again" }).count());
    await p.unroute(new RegExp(`/api/collections/${garden}/documents$`)); await side(p).getByRole("button", { name: "Try again" }).click();
    await side(p).locator("[data-searched]").first().waitFor(); out.push((await side(p).innerText()).replace(/\n+/g, " | "));
    return same(out, [
      "Sources | 2 passages in 2 documents are searched for each question. The passages behind each answer show up here. | water.md | 1 passage | fish.md | 1 passage",
      "Sources | Your Library and Studio prompts are searched. The passages behind each answer show up here.",
      "Sources | No documents yet. The passages behind each answer show up here.",
      1,
      "Sources | 2 passages in 2 documents are searched for each question. The passages behind each answer show up here. | water.md | 1 passage | fish.md | 1 passage",
    ]);
  }));

  await check("5.6 5.7 how it was searched, and one card for each passage, each kind, as text and never HTML", async () => {
    const p = await chat(), out = [], long = "x".repeat(300);
    const hostile = "<b>bold</b> <img src=x onerror=\"document.title='hacked'\">";
    const kinds = [P(1, "fish.md", { score: 0.987 }), P(2, hostile, { source: "library", ref: library, locator: "", text: hostile }), P(3, "Studio one", { source: "studio", ref: studio, locator: "", text: long }),
      P(null, "water.md", { below: true, score: 0.2 }), P(null, "big.md", { score: 0.4 })];
    await reply(p, () => frame(found(kinds), { t: "delta", text: "Feed a pinch [1]." }, finished()));
    await answered(p, "every kind"); await button(p).click();
    out.push((await side(p).locator("[data-how]").innerText()), await cards(p).count(), await side(p).locator("b, img").count(), await p.title());
    out.push(await cards(p).evaluateAll((l) => l.map((c) => [c.querySelector("header span").textContent, c.querySelectorAll("header span")[1].textContent, c.querySelector("p").textContent, c.querySelector("a").getAttribute("href"), c.hasAttribute("data-unused")])));
    out.push((await cards(p).nth(2).locator("p").nth(1).innerText()).length, await cards(p).nth(1).locator("strong").innerText());
    await p.unroute(/\/api\/collections\/[^/]+\/chat$/);
    await reply(p, () => frame(found([], { mode: "keyword", note: "Ollama is not running." }), { t: "delta", text: "No sources." }, finished()));
    await answered(p, "keyword"); out.push(await side(p).locator("[data-how]").innerText());
    await p.unroute(/\/api\/collections\/[^/]+\/chat$/);
    await reply(p, () => frame(found([], { searched: false }), { t: "delta", text: "Hello." }, finished({ searched: false, why: "small_talk" })));
    await answered(p, "hello"); out.push(await side(p).locator("[data-how]").innerText(), await count(p).count());
    await p.unroute(/\/api\/collections\/[^/]+\/chat$/);
    ollama.delay = 1500; await say(p, "a search that takes a moment");
    out.push(await side(p).locator("[data-how]").filter({ hasText: "Waiting for the search…" }).count()); ollama.delay = 0;
    await turns(p).nth(3).getByRole("button", { name: "Copy answer" }).waitFor(); out.push(await side(p).locator("[data-how]").innerText());
    return same(out, ["Meaning and keyword search combined.", 5, 0, "FlowlyStack",
      [["1", "99", "document · Intro", `#/collections/${garden}/documents`, false],
        ["2", "50", "library", `#/prompts/${library}`, false], ["3", "50", "studio", `#/studio/${studio}`, false],
        ["–", "20", "document · Intro · below your relevance cutoff", `#/collections/${garden}/documents`, true], ["–", "40", "document · Intro · not sent (no room)", `#/collections/${garden}/documents`, true]],
      261, hostile, "Keyword search only. Ollama is not running.", "Not searched for this message.", 0, 1, "Meaning and keyword search combined."]);
  });

  await check("5.8 5.9 two answers: the newest is shown; a number or \"n sources\" chooses that answer; the button counts the chosen one", async () => {
    const p = await chat(), out = [];
    await reply(p, (q) => frame(found(q.startsWith("alpha") ? [P(1, "alpha.md")] : [P(1, "beta one.md"), P(2, "beta two.md")]), { t: "delta", text: "See [1]." }, finished()));
    await clear(p); await p.reload(); await listed(p);
    await answered(p, "alpha"); await answered(p, "beta"); await button(p).click();
    out.push(await names(p), await count(p).innerText());
    await cite(p, 1).first().click(); out.push(await names(p), await count(p).innerText());
    await turns(p).last().getByRole("button", { name: "2 sources" }).click(); out.push(await names(p), await count(p).innerText());
    await turns(p).first().getByRole("button", { name: "1 source" }).click(); out.push(await names(p));
    return same(out, [["beta one.md", "beta two.md"], "2", ["alpha.md"], "1", ["beta one.md", "beta two.md"], "2", ["alpha.md"]]);
  });

  await check("5.10 5.14 a <<<PROMPT block is cut out while it is written, then a card: no target shows the new text alone; Used and Dismissed are folded, kept and survive a reload", async () => {
    const p = await chat(), out = [];
    await clear(p); await p.reload(); await listed(p);
    ollama.pace = 150; ollama.reply = "Here is one [1].\n\n" + block("Write a poem about koi.\nShort.") + "\n";
    await say(p, "drafting a poem");
    await main(p).getByText("Writing a proposed edit…").waitFor();
    out.push(await answer(p).innerText());
    await card(p).waitFor();
    out.push(await answer(p).innerText(), await card(p).getAttribute("data-proposal"), (await card(p).innerText()).replace(/\n+/g, " | "));
    ollama.pace = 100;
    await card(p).getByRole("button", { name: "Dismiss" }).click();
    out.push(await card(p).getAttribute("data-proposal"), await card(p).locator("pre").count(), await card(p).locator("summary").innerText());
    await until(async () => ((await get(p, `collections/${garden}/chats`)).items[0] ? (await get(p, `collections/${garden}/chats/${(await get(p, `collections/${garden}/chats`)).items[0].id}`)).exchanges[0].proposal?.status : ""), "dismissed");
    await p.reload(); await listed(p); await conversations(p).getByRole("button", { name: "drafting a poem" }).click(); await card(p).waitFor();
    out.push(await card(p).getAttribute("data-proposal"), await card(p).locator("summary").innerText(), await cite(p, 1).count());
    return same(out, ["Here is one [1].\nWriting a proposed edit…", "Here is one 1.", "open", "Proposed edit | Write a poem about koi. | Short. | Use as new prompt | Dismiss", "dismissed", 1, "Dismissed\nProposed edit", "dismissed", "Dismissed\nProposed edit", 1]);
  });

  await check("5.14 with history off a choice is kept only on screen: nothing is asked of the server, and a reload forgets it", async () => {
    const p = await chat(), out = [], patched = []; p.on("request", (r) => { if (r.method() === "PATCH") patched.push(r.url()); });
    await send(p, "PUT", "settings/knowledge", { history: false });
    try {
      await clear(p); await p.reload(); await listed(p);
      ollama.pace = 5; ollama.reply = "Ok [1].\n\n" + block("Kept on screen only.");
      await answered(p, "drafting without history"); await card(p).getByRole("button", { name: "Dismiss" }).click();
      out.push(await card(p).getAttribute("data-proposal"), patched.length, (await get(p, `collections/${garden}/chats`)).items.length);
      await p.reload(); await listed(p); out.push(await turns(p).count());
    } finally { await send(p, "PUT", "settings/knowledge", { history: true }); }
    return same(out, ["dismissed", 0, 0, 0]);
  });

  await check("5.11 5.12 5.13 5.14 a proposal for one of your prompts is compared with it; Open puts the text in that editor as an unsaved draft; the card then reads Used", async () => {
    const p = await chat(), out = [], question = "improve the report writer";
    await reply(p, () => frame(found([P(1, "Report writer", { source: "studio", ref: studio, locator: "", text: studioText })]), { t: "delta", text: "A tighter one [1].\n\n" + block("Write a weekly report for {{audience}}.\nLead with the decision.") }, finished({ proposal: { text: "Write a weekly report for {{audience}}.\nLead with the decision.", status: "open" } })));
    await clear(p); await p.reload(); await listed(p);
    await answered(p, question); await card(p).waitFor();
    await card(p).locator("[data-diff]").waitFor();
    out.push((await card(p).locator("strong").first().innerText()), await card(p).locator("[data-diff]").locator("mark").count() > 0, await card(p).getByRole("button").evaluateAll((l) => l.map((b) => b.textContent || b.getAttribute("aria-label"))));
    await card(p).getByRole("button", { name: /^Open “Report writer”/ }).click();
    await prompt(p).waitFor(); await status(p, "Loaded from Collections. Review it, then press Save.").waitFor();
    out.push(hash(p), await prompt(p).inputValue(), (await get(p, `studio/${studio}`)).text === studioText, await stored(p));   // nothing is saved; the draft was read once
    await p.getByRole("button", { name: "Save", exact: true }).click(); out.push(await p.getByRole("dialog").getByRole("textbox").inputValue());
    await p.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await p.getByRole("link", { name: "Dashboard" }).first().click(); await p.getByRole("alertdialog").waitFor();   // leaving asks first
    out.push(await p.getByRole("alertdialog").innerText().then((t) => t.includes("Unsaved changes")));
    await p.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await p.reload(); await prompt(p).waitFor(); out.push(await prompt(p).inputValue() === studioText);   // a reload does not apply it twice
    await p.goBack(); await p.goBack().catch(() => {});
    return same(out, [`Proposed edit · Report writer`, true, ["Copy the proposed prompt", "Open “Report writer” with this text", "Use as new prompt", "Dismiss"], `#/studio/${studio}`, "Write a weekly report for {{audience}}.\nLead with the decision.", true, null, "Collections: " + question, true, true]);
  });

  await check("5.11 5.13 the same text says so; a Library prompt opens with the text as a draft; the card at 400px wide by night fits", async () => {
    const p = await chat(garden, { viewport: { width: 400, height: 800 }, colorScheme: "dark", hasTouch: true }), out = [];
    await clear(p); await p.reload(); await listed(p);
    const evil = "<img src=x onerror=\"document.title='hacked'\"> new words";
    await reply(p, (q) => frame(found([q.startsWith("same") ? P(1, "Report writer", { source: "studio", ref: studio, locator: "", text: studioText }) : P(1, "A captured one", { source: "library", ref: library, locator: "", text: "old" })]),
      { t: "delta", text: "See [1].\n\n" + block(q.startsWith("same") ? studioText : evil) }, finished({ proposal: { text: q.startsWith("same") ? studioText : evil, status: "open" } })));
    await answered(p, "same text"); await card(p).locator("p").filter({ hasText: "The same as the current text of this prompt." }).waitFor(); out.push(await card(p).locator("[data-diff]").count());
    await answered(p, "library one"); await card(p).locator("[data-diff]").waitFor();
    out.push(await card(p).locator("img").count(), await p.title(), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await card(p).getByRole("button", { name: /^Open “A captured one”/ }).tap();
    await prompt(p).waitFor(); await status(p, "Loaded from Collections. Review it, then press Save.").waitFor();
    out.push(hash(p), await prompt(p).inputValue(), (await get(p, `prompts/${library}`)).text !== evil);
    return same(out, [0, 0, "FlowlyStack", true, `#/prompts/${library}`, evil, true]);
  });

  await check("5.12 5.13 5.14 5.16 Use as new prompt: the question is the title, nothing is saved, Back returns to the thread with the card reading Used, which is kept; a failed save says so", () => noisy(async () => {
    const p = await chat(), out = [], before = (await get(p, "studio?page_size=1")).matched;
    await clear(p); await p.reload(); await listed(p);
    ollama.pace = 5; ollama.reply = "A poem [1].\n\n" + block("Write a poem about koi.");
    await answered(p, "drafting my poem"); await card(p).waitFor();
    await card(p).getByRole("button", { name: "Use as new prompt" }).click();
    await status(p, "Loaded from Collections. Review it, then press Save.").waitFor();
    out.push(hash(p), await p.getByRole("textbox", { name: "Title" }).inputValue(), await prompt(p).inputValue(), (await get(p, "studio?page_size=1")).matched === before);
    await p.getByRole("link", { name: "Dashboard" }).first().click(); await p.getByRole("alertdialog").waitFor(); out.push(await p.getByRole("alertdialog").innerText().then((t) => t.includes("Unsaved changes")));
    await p.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await p.getByRole("button", { name: "Back", exact: false }).first().click(); await p.getByRole("alertdialog").waitFor(); await p.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
    await card(p).waitFor(); out.push(hash(p).endsWith("/chat"), await card(p).getAttribute("data-proposal"), await card(p).locator("pre").textContent());
    await until(async () => (await get(p, `collections/${garden}/chats/${(await get(p, `collections/${garden}/chats`)).items[0].id}`)).exchanges[0].proposal?.status, "applied");
    await p.reload(); await listed(p); await conversations(p).getByRole("button", { name: "drafting my poem" }).click(); await card(p).waitFor(); out.push(await card(p).getAttribute("data-proposal"));
    await p.route(new RegExp(`/api/collections/${garden}/chats/[^/]+/exchanges/`), (r) => r.fulfill({ status: 500, json: { detail: "no" } }));
    await answered(p, "drafting again"); await card(p).getByRole("button", { name: "Dismiss" }).click();
    await toast(p, "Could not save that choice."); out.push(await card(p).getAttribute("data-proposal"));
    return same(out, ["#/studio/new", "drafting my poem", "Write a poem about koi.", true, true, true, "applied", "Write a poem about koi.", "applied", "dismissed"]);
  }));

  await check("S6-R23 Open for a prompt that is gone says so here, keeps the card open, and Use as new prompt still works", () => noisy(async () => {
    const p = await chat(), out = [], gone = (await send(p, "POST", "studio", { title: "Soon gone", text: "words", tags: [] })).id;
    await reply(p, () => frame(found([P(1, "Soon gone", { source: "studio", ref: gone, locator: "", text: "words" })]), { t: "delta", text: "Try [1].\n\n" + block("new words") }, finished({ proposal: { text: "new words", status: "open" } })));
    await clear(p); await p.reload(); await listed(p);
    await answered(p, "edit the gone one"); await card(p).waitFor();
    await send(p, "DELETE", `studio/${gone}`);
    await card(p).getByRole("button", { name: /^Open “Soon gone”/ }).click();
    await card(p).locator("[data-note]").waitFor();
    out.push(await card(p).locator("[data-note]").innerText(), hash(p).endsWith("/chat"), await card(p).getAttribute("data-proposal"), await stored(p));
    await card(p).getByRole("button", { name: "Use as new prompt" }).click(); await p.getByRole("textbox", { name: "Title" }).waitFor();
    out.push(hash(p), await prompt(p).inputValue());
    return same(out, ["“Soon gone” no longer exists. You can still use the text as a new prompt.", true, "open", null, "#/studio/new", "new words"]);
  }));

  await check("5.15 5.16 Use as prompt under an answer without a card: the selected part, else the code block, else the prompt inside; Back returns to the thread", async () => {
    const p = await chat(), out = [];
    await clear(p); await p.reload(); await listed(p);
    await reply(p, (q) => frame(found([]), { t: "delta", text: q.startsWith("fence") ? "Here you go:\n\n```\nWrite a poem about koi.\n```\n\nWant more?" : "Just chat about the pond, no prompt here." }, finished()));
    await answered(p, "fence"); await last(p).getByRole("button", { name: "Use as prompt" }).click(); await prompt(p).waitFor();
    out.push(hash(p), await prompt(p).inputValue(), await p.getByRole("textbox", { name: "Title" }).inputValue());
    await p.getByRole("button", { name: "Back", exact: false }).first().click(); await p.getByRole("alertdialog").waitFor(); await p.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
    await answer(p).waitFor(); await listed(p); out.push(hash(p).endsWith("/chat"), await turns(p).count());
    await answered(p, "plain");
    await answer(p).evaluate((el) => { const r = document.createRange(); r.setStart(el.firstChild, 5); r.setEnd(el.firstChild, 20); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await last(p).getByRole("button", { name: "Use as prompt" }).click(); await prompt(p).waitFor(); out.push(await prompt(p).inputValue());
    await p.getByRole("button", { name: "Back", exact: false }).first().click(); await p.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click(); await answer(p).waitFor();
    await last(p).getByRole("button", { name: "Use as prompt" }).click(); await prompt(p).waitFor(); out.push(await prompt(p).inputValue());
    out.push((await get(p, "studio?page_size=1")).items.some((x) => x.title.includes("koi")));   // nothing was saved
    return same(out, ["#/studio/new", "Write a poem about koi.", "", true, 1, "chat about the", "Just chat about the pond, no prompt here.", false]);
  });

  await check("5.13 a handed-over text is read once and only by the prompt it was meant for", async () => {
    let p = await chat(); const draft = (target) => p.evaluate(([t]) => sessionStorage.setItem("flowlystack-draft", JSON.stringify({ target: t, text: "drafted words", title: "", message: "m", from: "Collections" })), [target]);
    const out = [];
    await draft(studio); await p.evaluate((h) => { location.hash = h; }, `#/prompts/${library}`); await prompt(p).waitFor();
    out.push(await prompt(p).inputValue() !== "drafted words", (await stored(p)) !== null);   // another prompt leaves it alone
    await p.evaluate((h) => { location.hash = h; }, `#/studio/${studio}`); await prompt(p).waitFor(); await status(p, "Loaded from Collections").waitFor();
    out.push(await prompt(p).inputValue(), await stored(p));
    p = await chat(); await draft("new"); await p.evaluate((h) => { location.hash = h; }, "#/studio/new"); await prompt(p).waitFor(); await status(p, "Loaded from Collections").waitFor();
    out.push(await prompt(p).inputValue(), await stored(p));
    return same(out, [true, true, "drafted words", null, "drafted words", null]);
  });

  await check("5.17 Copy under an answer takes the whole answer as the model wrote it, proposal block and all", async () => {
    const p = await chat(garden, { permissions: ["clipboard-read", "clipboard-write"] });
    await clear(p); await p.reload(); await listed(p);
    ollama.reply = "Tighter [1].\n\n" + block("Short new text.");
    await answered(p, "copy this whole answer");
    await last(p).getByRole("button", { name: "Copy answer" }).click();
    return same(await until(() => p.evaluate(() => navigator.clipboard.readText()), "Tighter [1].\n\n" + block("Short new text.")), "Tighter [1].\n\n" + block("Short new text."));
  });
}
