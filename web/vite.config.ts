import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The backend while building is scripts/test_server.py (made-up data), never a real FlowlyStack: only its own ports are accepted.
const port = Number(process.env.FLOWLYSTACK_TEST_PORT || 8380);
if (!(port >= 8380 && port <= 8399)) throw new Error("FLOWLYSTACK_TEST_PORT must be 8380 to 8399 (scripts/test_server.py).");

// Passed on exactly as the browser sent it. The Host stays this page's own address, so the backend's Origin rule keeps working:
// our own requests match it and another site's do not. Never rewrite Host or Origin here, that would let other sites in.
const pass = { target: `http://127.0.0.1:${port}`, changeOrigin: false, xfwd: false };
const proxy = Object.fromEntries(
  ["^/api/", "^/login(\\?|$)", "^/css/", "^/fonts/", "^/js/(login|theme)\\.js$"].map((path) => [path, pass]),   // the API, and the current login page with its files
);
const local = { host: "127.0.0.1", strictPort: true, proxy };   // this computer only; a busy port is an error, never a silent other one

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { ...local, port: 5180 },
  preview: { ...local, port: 5181 },
});
