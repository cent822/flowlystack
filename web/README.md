# FlowlyStack web (React)

The new frontend, in progress. The released app still uses `../frontend`.

Needs Node.js 22.12 or newer.

```bash
npm ci
npm run dev      # http://127.0.0.1:5180
npm run check    # types, build and browser checks
```

The browser checks need a headless Chromium once: `npx playwright-core install chromium-headless-shell`.

| Folder | What |
|---|---|
| `src/components/ui/` | [CossUI](https://coss.com/ui) components, copied on 2026-12-17 and never edited |
| `src/shell/` | The sidebar, its account menu and the top bar |
| `src/pages/` | The pages; most are placeholders for now |
| `src/theme/` | The look: colours, sizes and fonts |
| `src/lib/` | Shared code |
| `tests/` | Browser checks |
| `licenses/` | CossUI (MIT), Figtree and JetBrains Mono (OFL) |
