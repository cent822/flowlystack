# FlowlyStack web (React)

The new frontend, in progress. The released app still uses `../frontend`.

Needs Node.js 22.12 or newer.

```bash
npm ci
npm run dev      # http://127.0.0.1:5180
npm run check    # types, both builds and browser checks, about 13 minutes
```

There are two builds. `npm run build` makes the app (`dist`). `npm run build:test` makes the same app with the test parts of `tests/app/` (`dist-test`), for checks that need something to press, type or leave. For one part of the checks: `npm run build && npm run build:test && node tests/browser.mjs live`.

`npm run dev` needs the throwaway server: `.venv/bin/python scripts/test_server.py` in the folder above. With `--rich` it has three agents and more usage, for the Dashboard.

The browser checks need a headless Chromium once: `npx playwright-core install chromium-headless-shell`.

| Folder | What |
|---|---|
| `src/components/ui/` | [CossUI](https://coss.com/ui) components, copied on 2026-12-17 and never edited. `switch` and `checkbox` were added on 2026-12-18 from the same version: the registry then still served our button, dialog, input and segmented-control unchanged |
| `src/shell/` | The sidebar, its account menu and the top bar |
| `src/pages/` | One folder per page, loaded when the page is opened. A page that is not rebuilt yet shows `not-rebuilt.tsx` |
| `src/shared/` | Parts that several pages use: page heading and states, the question before deleting, arrow keys in a list, release notes |
| `src/theme/` | The look: colours, sizes and fonts |
| `src/lib/` | Shared code |
| `tests/` | Browser checks. `fake-models.mjs` is a made-up Ollama and two made-up runtimes; start it with `node tests/fake-models.mjs` to try the model settings by hand |
| `tests/app/` | Test parts (made-up pages, fields and buttons) for the checks; only in the test build, never in the app |
| `licenses/` | CossUI (MIT), Figtree and JetBrains Mono (OFL) |
