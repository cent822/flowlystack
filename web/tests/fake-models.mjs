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
        const [status, data] = answer(req, body ? JSON.parse(body) : undefined) ?? [404, { error: { message: "no such route" } }];
        res.writeHead(status, { "content-type": "application/json", connection: "close" }).end(JSON.stringify(data));
      }, wait(req));
    });
  });
  const on = () => new Promise((ok, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", () => { server.off("error", fail); port = server.address().port; ok(); }); });
  const off = () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); });
  await on();
  return { seen, on, off, address: `http://127.0.0.1:${port}` };
}

/** `models` can be changed while it runs. The vectors only need to have the right shape. */
export async function fakeOllama({ port = 0, models = ["embeddinggemma:latest", "nomic-embed-text:latest", "gemma3:1b", "qwen3:4b"] } = {}) {
  const state = { models, delay: 0, broken: false };   // delay and broken: for the vectors only
  const s = await serve(port, (req, body) => {
    if (req.url === "/api/version") return [200, { version: "0.40.12" }];
    if (req.url === "/api/tags") return [200, { models: state.models.map((name) => ({ name })) }];
    if (req.url === "/api/embed" && state.broken) return [500, { error: "the model crashed" }];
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
