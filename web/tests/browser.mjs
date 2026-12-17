// All browser checks:  npm run check  (builds first)
// Needs the project's .venv for the throwaway server, and once:  npx playwright-core install chromium-headless-shell
import { check, count, outside, problems, same, stop } from "./setup.mjs";

await import("./look.mjs");
await import("./shell.mjs");
await import("./address.mjs");
await import("./palette.mjs");
await import("./session.mjs");
await check("no console problems", () => same(problems, []));
await check("no outside requests", () => same(outside, []));

await stop();
console.log(`\n${count.ok} ok, ${count.bad} failed`);
process.exit(count.bad ? 1 : 0);
