// Two made-up model servers for the checks, so nothing real is ever asked: Ollama, and a runtime that speaks the OpenAI API. They remember
// every request (`seen`) and can be switched off and on again at the same address, so a check can count calls and see a server go away.
//
// To try Settings > Connections, Assistant and Knowledge by hand:  node tests/fake-models.mjs   (and a test server with --open-settings)
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

async function serve(port, answer, wait = () => 0) {
  const seen = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      seen.push({ method: req.method, path: req.url, key: req.headers.authorization ?? "", body });
      setTimeout(() => {
        const out = answer(req, body ? JSON.parse(body) : undefined);
        if (typeof out === "function") return out(res);   // an answer that arrives bit by bit
        const [status, data] = out ?? [404, { error: { message: "no such route" } }];
        res.writeHead(status, { "content-type": "application/json", connection: "close" }).end(JSON.stringify(data));
      }, wait(req));
    });
  });
  const on = () => new Promise((ok, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", () => { server.off("error", fail); port = server.address().port; ok(); }); });
  const off = () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); });
  await on();
  return { seen, on, off, address: `http://127.0.0.1:${port}` };
}

/** A chat answer, chosen by the words of the question: "slow" comes piece by piece, "drafting" is the reply in small pieces, "stuck" sends nothing, "long" is many lines, "break"
 *  fails half way, "refuse" at once; anything else is one short answer. `state.cut` counts the answers the app closed before their end. */
const chat = (state, question) => async (res) => {
  const line = (o) => res.write(JSON.stringify(o) + "\n"), say = (content) => line({ message: { content }, done: false });
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let finished = false;
  res.on("close", () => { if (!finished) state.cut++; });
  res.writeHead(200, { "content-type": "application/x-ndjson", connection: "close" });
  res.flushHeaders();
  const end = (last) => { finished = true; res.end(JSON.stringify(last) + "\n"); };
  if (question.startsWith("refuse")) return end({ error: "the model crashed" });
  if (question.startsWith("break")) { say("Half an "); say("answer"); await wait(200); return end({ error: "the model ran out of memory" }); }
  if (question.startsWith("stuck")) return;
  if (question.startsWith("slow")) {
    for (let i = 1; i <= 100 && !res.destroyed; i++) { say(`piece ${i} `); await wait(state.pace); }
  } else if (question.startsWith("long")) {
    for (let i = 1; i <= 90 && !res.destroyed; i++) { say(`Line ${i} about the pond.\n`); await wait(state.pace / 4); }
  } else if (question.startsWith("drafting")) {   // the set reply, a few characters at a time: a proposed edit being written
    for (let i = 0; i < state.reply.length && !res.destroyed; i += 4) { say(state.reply.slice(i, i + 4)); await wait(state.pace); }
  } else say(state.reply);
  if (!res.destroyed) end({ done: true });
};

/** `models` can be changed while it runs. The vectors only need to have the right shape. */
export async function fakeOllama({ port = 0, models = ["embeddinggemma:latest", "nomic-embed-text:latest", "gemma3:1b", "qwen3:4b"] } = {}) {
  const state = { models, delay: 0, broken: false, reply: "Feed a pinch [1].", pace: 100, cut: 0 };   // delay and broken: for the vectors only
  const s = await serve(port, (req, body) => {
    if (req.url === "/api/version") return [200, { version: "0.40.12" }];
    if (req.url === "/api/tags") return [200, { models: state.models.map((name) => ({ name })) }];
    if (req.url === "/api/embed" && state.broken) return [500, { error: "the model crashed" }];
    if (req.url === "/api/chat") return chat(state, body.messages.at(-1).content);
    if (req.url === "/api/embed") return [200, { embeddings: body.input.map((t) => Array.from({ length: 8 }, (_, i) => 0.01 + ((t.charCodeAt(i % t.length) || 1) % 13))) }];
  }, (req) => (req.url === "/api/embed" ? state.delay : 0));
  return Object.assign(state, s, { url: s.address });
}

/** `key`: refuses every request that does not carry it. */
export async function fakeRuntime({ port = 0, key = "", models = ["pond-small", "pond-large"] } = {}) {
  const state = { models };
  const s = await serve(port, (req) => {
    if (key && req.headers.authorization !== `Bearer ${key}`) return [401, { error: { message: "bad key" } }];
    if (req.url === "/v1/models") return [200, { object: "list", data: state.models.map((id) => ({ id, object: "model" })) }];
  });
  return Object.assign(state, s, { url: s.address + "/v1" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ollama = await fakeOllama({ port: 8390 }), open = await fakeRuntime({ port: 8391 }), closed = await fakeRuntime({ port: 8392, key: "koi-key", models: ["lily-7b"] });
  console.log(`Ollama:               ${ollama.url}\nRuntime without key:  ${open.url}\nRuntime with a key:   ${closed.url}   (the key is koi-key)\nStop them with Ctrl+C.`);
}
