import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";

// The backend while building is scripts/test_server.py (made-up data), never a real FlowlyStack: only its own ports are accepted.
const port = Number(process.env.FLOWLYSTACK_TEST_PORT || 8380);
if (!(port >= 8380 && port <= 8399)) throw new Error("FLOWLYSTACK_TEST_PORT must be 8380 to 8399 (scripts/test_server.py).");

// Passed on exactly as the browser sent it. The Host stays this page's own address, so the backend's Origin rule keeps working:
// our own requests match it and another site's do not. Never rewrite Host or Origin here, that would let other sites in.
const pass = { target: `http://127.0.0.1:${port}`, changeOrigin: false, xfwd: false };
const proxy = { "^/api/": pass };   // the API only: the login page is this build's second entry
const local = { host: "127.0.0.1", strictPort: true, proxy };   // this computer only; a busy port is an error, never a silent other one

// The login page is its own entry (login.html) but its address is /login, with or without ?next=...
const loginAddress: Plugin = {
  name: "flowlystack-login-address",
  configureServer: (s) => void s.middlewares.use(rewriteLogin),
  configurePreviewServer: (s) => void s.middlewares.use(rewriteLogin),
};
function rewriteLogin(req: { url?: string }, _res: unknown, next: () => void) {
  if (req.url && /^\/login(\?|$)/.test(req.url)) req.url = "/login.html" + req.url.slice("/login".length);
  next();
}

export default defineConfig({
  plugins: [react(), tailwindcss(), loginAddress],
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("./index.html", import.meta.url)), login: fileURLToPath(new URL("./login.html", import.meta.url)) } } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { ...local, port: 5180 },
  preview: { ...local, port: 5181 },
});
