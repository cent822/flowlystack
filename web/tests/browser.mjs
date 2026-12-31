// All browser checks:  npm run check  (makes both builds first)
// Needs the project's .venv for the throwaway server, and once:  npx playwright-core install chromium-headless-shell
import { check, count, outside, problems, same, stop } from "./setup.mjs";

const only = process.argv.slice(2);   // for one part:  npm run build && npm run build:test && node tests/browser.mjs live
for (const part of ["builds", "look", "boot", "shell", "address", "palette", "live", "trash", "whatsnew", "settings", "account", "models", "mcp", "dashboard", "context", "charts", "library", "editor", "versions", "studio", "studio-prompt", "studio-notes", "studio-assistant", "collections", "collection-documents", "login", "firstvisit", "notices", "served", "session"]) if (!only.length || only.includes(part)) await import(`./${part}.mjs`);
await check("no console problems", () => same(problems, []));
await check("no outside requests", () => same(outside, []));

await stop();
console.log(`\n${count.ok} ok, ${count.bad} failed`);
process.exit(count.bad ? 1 : 0);
