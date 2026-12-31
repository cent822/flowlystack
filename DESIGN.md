# **FlowlyStack DESIGN.md**
**Version:** 3.2
**Name:** FlowlyStack Theme 02
**Description:** A calm, modern look for FlowlyStack. Light grey and white surfaces by day, navy by night, mint buttons and a deeper teal for small marks and controls, a logo in colour, and Figtree for all interface text. Day and night are both required. The app is built with React and CossUI; this file is the look, and it is the single source of truth for colours, type, spacing, components and the rules that apply to every screen.

## 📌 **How to use this document**

- **One theme.** Every value here is in the app today. The earlier look (0.2.x and before) is in git history and in the tag `v0.2.3`. Its palette lives on here (mint and navy); do not copy any other value from it.
- **The values live in one place in the code:** `web/src/theme/theme02.css` applies them to CossUI without changing CossUI's own component files (`web/src/components/ui/`, never edited). Components use role names and never a hex value. The table "Role names in the code" says which variable is which role.
- **Build with the CossUI components first.** Use the CossUI components from `web/src/components/ui/` before writing your own; never edit them, and style them only through `theme02.css`.
- **Rules that apply to every screen** are in their own sections: lines are solid, dialogs fit the window at any zoom, responsive and mobile, and the Linkshell canvas.
- **Parts marked "Rule to start from"** are written down but have no long history yet. They follow the same rules; look at them by eye when you first build on them.
- Change this file only when the project owner asks for it. A changed colour is checked again for contrast; a changed chart colour also for colour blindness.

### **The five principles**
1. **Nothing futuristic.** No glow, neon, grid background, light spots, see-through panels or glowing "space" night mode. The only gradient is the logo's.
2. **About 90% neutral.** Colour appears only where it means something.
3. **Mint does the work, teal points.** The main button is mint (laguna by night); switches and checkboxes are deeper teal; the same teal shows where you are. Navy ink is for lines, meters and text emphasis.
4. **Comfortable text, compact controls.** Never small text beside a large button.
5. **Small text must be sharp** on ordinary screens, not only on Retina ones.

---

---

## 🎨 **Colors**

Components use role names only, never a hex value. Both modes define the same roles.

### **Light Mode (`colors-light`)**
```yaml
colors-light:
  # Surfaces
  page: "#F9FAFB"          # behind everything
  card: "#FFFFFF"          # cards, sidebar, top bar, fields, menus, dialogs
  sunken: "#E6E9EC"        # segmented control track, plain chips, meter track, disabled
  hover: "#EEF1F3"
  selected: "#DDE3E6"      # current page, selected row, pressed button
  line: "#D9D9D9"          # card edges, dividers
  line-strong: "#C3C3C3"   # button and field edges

  # Text
  text: "#2F2F2F"
  muted: "#3F3F3F"         # descriptions, hints, labels, quiet icons
  placeholder: "#4F4F4F"   # placeholder text only
  link: "#00203F"          # navy
  link-bg: "#DFF8F6"

  # Action and marks
  button: "#36ECDE"        # main button fill (mint); never text, never a line on white (1.5:1)
  button-hover: "#7DE2DF"
  on-button: "#2F2F2F"
  control: "#0B7A8C"       # checked box, switch on, slider, radio dot (deeper teal)
  on-control: "#FFFFFF"
  mark: "#0B7A8C"          # current page icon, selected tab line, selected block, citation chips
  ink: "#00203F"           # lines, meters and emphasis in charts and canvases (navy)
  ink-hover: "#0A3558"
  on-ink: "#FFFFFF"
  focus: "#00203F"
  star: "#E08A2E"

  # Logo
  logo-a: "#0891B2"        # gradient start
  logo-b: "#059669"        # gradient end
  logo-ink: "#2F2F2F"      # the name

  # Status
  ok: "#1F7A4D"
  ok-bg: "#E4F2EA"
  warn: "#8A5A00"
  warn-bg: "#FBF0DC"
  info: "#2F6690"
  info-bg: "#E5EEF5"
  danger: "#BF2E21"
  danger-bg: "#FBE9E7"
  danger-fill: "#BF2E21"   # filled delete button, white text
```

### **Dark Mode (`colors-dark`)**
```yaml
colors-dark:
  # Surfaces
  page: "#12141F"
  card: "#1A1D2E"
  sunken: "#0E1019"
  hover: "#22263A"
  selected: "#2B3050"
  line: "#2A2D3C"
  line-strong: "#3A3D4E"

  # Text
  text: "#F9FAFB"
  muted: "#BCC1D3"
  placeholder: "#A3A9BD"
  link: "#7DE2DF"          # cold blue
  link-bg: "#17323A"

  # Action and marks
  button: "#35ACBE"        # main button fill (laguna)
  button-hover: "#7DE2DF"
  on-button: "#1A1D2E"
  control: "#35ACBE"
  on-control: "#1A1D2E"
  mark: "#7DE2DF"
  ink: "#F9FAFB"
  ink-hover: "#E0E4EE"
  on-ink: "#1A1D2E"
  focus: "#7DE2DF"
  star: "#F29C50"

  # Logo
  logo-a: "#22D3EE"
  logo-b: "#34D399"
  logo-ink: "#FFFFFF"

  # Status
  ok: "#6CC995"
  ok-bg: "#1F3529"
  warn: "#F2C063"
  warn-bg: "#3A2F1A"
  info: "#8DB9D9"
  info-bg: "#21313D"
  danger: "#F0786C"
  danger-bg: "#40231F"
  danger-fill: "#BF2E21"
```

### **Colour rules**
- **Mint (`button`) is a fill, nothing else.** It is the main button, with dark text (9.1:1 by day). Never mint text, and never mint as a line, a switch or a checkbox on white (1.5:1): those use `control` (deeper teal, 5.0:1).
- **Teal (`mark`) is small:** the current page's sidebar icon, the line under the selected tab, the outline of a selected canvas block, the citation chips.
- **Navy ink (`ink`) is for graphics and emphasis:** meter fills, chart lines, a selected link between blocks, a drop outline. Not for buttons.
- **Red means error or delete, nothing else.** Always add a word or an icon.
- **Status is never colour alone.** A chip has a word, a message has an icon and a sentence.
- **Plain chips and meter tracks** use `sunken` by day and `selected` by night, so they stay visible on a dark card.
- **Logo:** the mark is a gradient from `logo-a` to `logo-b`, the name is `logo-ink`, in both modes. It is the only gradient in the app. The favicon is the same mark in two fixed teal-to-green colours.

### **Role names in the code**
The roles above are the names in this file. In `web/src/theme/theme02.css` some of them have a shorter name; every other role keeps its name with two hyphens in front (`--page`, `--card`, `--line-strong`, `--ink`, `--ok`, `--focus`).

| Role in this file | Variable in `theme02.css` |
|---|---|
| `muted` | `--soft` |
| `button`, `button-hover`, `on-button` | `--btn`, `--btn-hover`, `--on-btn` |
| `control`, `on-control` | `--ctl`, `--on-ctl` |
| `mark` | `--mark` |
| `logo-a`, `logo-b`, `logo-ink` | `--logo-a`, `--logo-b`, `--logo-ink` |
| `info`, `info-bg` | `--inf`, `--inf-bg` |
| `danger`, `danger-bg` | `--bad`, `--bad-bg` |
| `danger-fill` | `--destructive` |
| plain chip colour | `--plain` (`sunken` by day, `selected` by night) |
| shadows `sm`, `md`, `lg` | `--sh-sm`, `--sh-md`, `--sh-lg` |
| `chart-1` to `chart-8` | `--chart-1` to `--chart-8` |

CossUI's own variables (`--background`, `--primary`, `--muted`, `--accent` and the rest) are filled from these; see "Names in CossUI".

### **Chart colours (`chart-1` to `chart-8`)**
| Slot | Light | Dark |
|---|---|---|
| 1 teal | `#007E9C` | `#1698B0` |
| 2 orange | `#E8571F` | `#E8622E` |
| 3 blue | `#4A6FB5` | `#6288D0` |
| 4 amber | `#BF8014` | `#C08A2A` |
| 5 violet | `#8A5A9E` | `#A374B8` |
| 6 green | `#4F8A4C` | `#5E9E5A` |
| 7 wine (Gallery only) | `#8E2C5A` | `#F291A5` |
| 8 brown (Gallery only) | `#6B4F2A` | `#B08A5A` |

- Checked for colour blindness and contrast in this order, on `card`. **Keep the order.** If one value changes, run the check again.
- **File types** (the Gallery's Documents mode) keep a slot too: markdown `chart-1`, pdf `chart-2`, text `chart-3`, json `chart-5`, jsonl `chart-6`, any other kind `chart-4`. A mode never shows agents and file types together.
- A model or agent keeps its colour when a filter changes. A seventh series becomes "Other", never a new colour. **One exception:** the Gallery's eight topic groups are a fixed set of eight clickable filters, so they use `chart-1` to `chart-8`; slots 7 and 8 are used nowhere else.
- Chart text uses `text` or `muted`, never the series colour.
- Slots 7 and 8 serve the Gallery's topic groups. Contrast on `card`: 7.9:1 (wine) and 7.6:1 (brown) by day, 4.6:1 or more by night. Separation was measured as the smallest CIE Lab distance to the other chart colours, in the worst of normal vision, protanopia, deuteranopia and tritanopia: wine 22.9 and brown 14.6 by day, pink 8.3 and brown 5.4 by night. The first six alone are as close as 0.2 (deuteranopia, day) and 1.2 (night), so no new colour is closer to another than the old pairs already are.

### **Canvas roles (Linkshell and Lattice)**
| Role | Value |
|---|---|
| Linkshell canvas background | `page` |
| Spec tile | `link-bg` with `link` |
| Prompt tile | `info-bg` with `info` |
| Note tile | plain chip colours |
| Order link between blocks | `muted`, solid, 1.5px |
| Selected block | 2px `mark` outline, 1px away from the block |
| Lattice background | `card` |
| Lattice lines | `muted`, solid, no halo (**lines made by an agent, `mentions` and `related`, are `ink`**, `related` thicker, its name at the middle of the line in 12px `ink` with a `card` halo while a node is chosen); told apart by weight and opacity, never by a dash or a new colour: explicit 1.5px at 55%, Session order 1.2px at 38%, Same text 2.2px at 70%, Shared references 1.2px at 50%, Similar 1px at 26% (score 0.6 or more), 17% (0.4 to 0.6) and 10% (under 0.4), the thinnest and faintest of all (`line-strong` is too pale for the Similar lines to stay visible) |
| Lattice dots | chart colours (or a neutral) with a 2px `card` ring, kept off specks under about 5px across. Library prompt `chart-1`, Studio prompt `chart-5`, Document `chart-3` (the three circles), Collection `chart-4` (square), Tag `chart-6` (diamond), Project `chart-2` (hexagon), Reference `placeholder` (pentagon), Linkshell project `ink` (cross); entities keep the user's kind colours (a triangle, 2px `card` ring; the colour comes from the server, one pair for day and one for night). Slots 7 and 8 stay Gallery-only. The chosen node has a 2px `accent` ring, the hovered one a thin `text` ring |

Reference, Start, frames and ports: Reference uses `warn-bg` with `warn`, Start uses `ok-bg` with `ok`, frames use `sunken` with a `line` edge, the grid dots are `line-strong`, ports are 8px `card` dots with a `line-strong` edge (solid `soft` when a link is attached), a selected link is `ink` 3px, and there is no dashed line anywhere (the canvas has one kind of link only, `order`). Lattice colours chosen by the user are kept.

### **Contrast (WCAG AA)**
Text needs 4.5:1. Large text, icons and focus rings need 3:1. Measured:

| Text | Day: on page / card / selected | Night: on page / card / selected |
|---|---|---|
| `text` | 12.8 / 13.4 / 10.3 | 17.5 / 16.0 / 12.2 |
| `muted` | 10.1 / 10.5 / 8.1 | 10.2 / 9.3 / 7.1 |
| `placeholder` | 7.8 / 8.2 / 6.3 | 7.8 / 7.1 / 5.5 |
| `link` | 15.7 / 16.4 / 12.7 | 12.1 / 11.0 / 8.4 |
| `danger` | 5.5 / 5.8 / 4.5 | 6.6 / 6.0 / 4.6 |

- Status text on its own tint passes in both modes (lowest: `ok` by day, 4.6:1). Main button text is 9.1:1 by day (8.8:1 on hover) and 6.2:1 by night (11.0:1 on hover). A checked box or switch is 5.0:1 by day and 6.2:1 by night on `card`, and the small marks 5.0:1 and 11.0:1. White on `danger-fill` is 5.8:1.
- **Do not put** `ok` text (day, 4.1:1) straight on a `selected` row, and treat `danger` text there as the limit (4.5:1 by day). Use `muted` or `text`, or a chip with its own tint.
- **Never lighten `muted` by day or darken it by night.** It was corrected once because small grey text looked soft.
- **Known limits, accepted for the quiet look:** button and field edges (`line-strong`) are below 3:1, so a field always has a visible label or a search icon, and the focus ring is strong. The teal sidebar icon is 3.9:1 on the selected row by day, so the darker background and the heavier name also mark the current page. The star is 2.7:1 by day, so being starred also changes it from outline to filled.

---

## 🧩 **Typography**

### **Fonts**
| Use | Font | Fallback |
|---|---|---|
| Everything in the interface | Figtree (variable, SIL Open Font License) | "Helvetica Neue", "PingFang TC", "Microsoft JhengHei", sans-serif |
| Code, commands, file paths | JetBrains Mono | ui-monospace, monospace |

- **Host both fonts in the app.** No request to a font service.
- Figtree has no Chinese characters, so Chinese text uses the computer's own font.
- JetBrains Mono is for real code only, never for labels, counts or headings.
- Load Latin Extended for accented names.

### **Sharp small text (required)**
1. **Do not set `-webkit-font-smoothing: antialiased`.** It makes text thinner on a Mac.
2. Supporting text at **14px and below is weight 500**.
3. Grey text at 15px, sidebar names and table cells are **weight 450**.
4. **Nothing is smaller than 12px.**
5. Check new screens on an ordinary display as well as a Retina one.

These rules are in the base styles from the start. Do not add fixes page by page.

### **Type scale**
| Role | Size | Weight | Line height | Used for |
|---|---|---|---|---|
| `kpi` | 30px | 600 | 1.2 | Dashboard numbers |
| `page-title` | 28px | 600 | 1.2 | Page heading |
| `section` | 20px | 600 | 1.3 | Section heading |
| `card-title` | 17px | 600 | 1.35 | Card and dialog titles |
| `reading` | 16px | 400 | 1.55 to 1.6 | Prompt text, documents, answers |
| `row-title` | 16px | 600 | 1.5 | Name in a list row |
| `body` | 15px | 400 (grey: 450) | 1.5 | Descriptions, fields, sidebar |
| `meta` | 14px | 500 | 1.5 | Hints, menus, tabs, medium buttons |
| `table` | 14px | 450 | 1.5 | Table cells |
| `label` | 13px | 500 | 1.5 | Small buttons, table headings, legends, errors |
| `caption` | 13px | 500 | 1.5 | Notes under numbers, sidebar group names |
| `chip` | 12px | 500 | 1.5 | Chips and chart axis text |
| `code` | 14px | 400 | 1.5 | Code |

- Letter spacing is normal. Only `page-title` and `kpi` use -0.01em.
- Sentence case everywhere. No uppercase labels.
- Numbers in tables, costs and counts use `font-variant-numeric: tabular-nums`, so columns line up.

---

## 📐 **Spacing**
A 4px grid.

```yaml
spacing:
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  5: 20px
  6: 24px
  8: 32px
  12: 48px
```

| Where | Value |
|---|---|
| Icon to its text in a button | 6px (small button 5px) |
| Between controls in a row | 8px |
| Field label to field | 6px |
| Between fields in a form | 16px |
| Inside a card | 16px |
| Between cards | 16px |
| Between sections on a page | 24px |
| Page edge | 24px, phone 16px |

The small values that are not on the grid (5, 6, 9, 10 and 14px) are allowed only inside a component, as listed in this document.

---

## 🟣 **Corners**
```yaml
rounded:
  sm: 6px      # small buttons, chips, menu rows
  md: 8px      # buttons, fields, sidebar rows, tooltips
  lg: 12px     # cards, menus, toasts
  xl: 16px     # dialogs
  full: 999px  # switch, dots
```
Exceptions: checkbox 5px, Linkshell block 10px, shortcut key 4px.

---

## 🌫️ **Depth**
```yaml
shadow-light:
  sm: "0 1px 2px rgba(28,43,49,.05)"     # cards
  md: "0 4px 14px rgba(28,43,49,.10)"    # menus, toasts, tooltips, hovered prompt card
  lg: "0 16px 40px rgba(28,43,49,.18)"   # dialogs
  scrim: "rgba(28,43,49,.36)"        # behind dialogs
  scrim-soft: "rgba(28,43,49,.16)"   # behind the open sidebar only

shadow-dark:
  sm: "0 1px 2px rgba(0,0,0,.25)"
  md: "0 4px 14px rgba(0,0,0,.35)"
  lg: "0 16px 40px rgba(0,0,0,.5)"
  scrim: "rgba(0,0,0,.55)"           # behind dialogs
  scrim-soft: "rgba(0,0,0,.34)"      # behind the open sidebar only
```
Every raised surface also has a 1px solid `line` border. A shadow is never coloured and never used as a glow.

**Two dimmings.** `scrim-soft` (16% by day, 34% by night) is only for the page behind the open sidebar, when the sidebar lies over it. Dialogs keep the normal `scrim`.

---

## 📏 **Layout**
| Part | Size |
|---|---|
| Sidebar, open | 232px |
| Sidebar, icon strip | 56px |
| Top bar | 52px high |
| Dashboard number tiles | at least 160px wide, equal columns |
| Prompt cards | at least 270px wide, at most three across, equal height, 16px apart |
| Dialog | 480px, or 720px for long content |

The widest page column and the sidebar's open and close behaviour stay as they are in the app today.

---

## 🎞️ **Motion**
- Colour and edge changes: 120ms. Menus, dialogs and the sidebar: 200ms. Curve: `cubic-bezier(0.2, 0, 0, 1)`.
- Hover changes colour only. Nothing moves, grows or lights up.
- With "reduce motion" on, every transition is off.

---

## 🎯 **States**
| State | Look |
|---|---|
| Hover | Background `hover` |
| Pressed or selected | Background `selected` |
| Focus | 2px solid `focus` ring, 2px away (inside the edge for fields and tabs) |
| Disabled | `sunken` background, `line` edge, `muted` text, "not allowed" pointer |
| Error | `danger` edge, with an icon and a sentence under the field |
| Copied | The copy icon becomes an `ok` tick for 1.5 seconds |

Use `:focus-visible`. Never remove the ring. Nothing important appears on hover only.

---

## 🧱 **Components**

### **Buttons**
| Size | Height | Text | Side padding | Corner | Icon | Where |
|---|---|---|---|---|---|---|
| Small | 26px | 13px | 9px | 6px | 14px | Rows, cards, toasts, top bar |
| Medium | 32px | 14px | 12px | 8px | 16px | Toolbars, dialogs, page actions |
| Large | 38px | 15px | 16px | 8px | 16px | Login, empty pages |

| Kind | Look | Use |
|---|---|---|
| Main | `button` fill, `on-button` text, hover `button-hover` | The one main action. **One per view** |
| Standard | `card` fill, `line-strong` edge, `text` | Everything else |
| Quiet | No fill or edge until hover | Cancel, close, icon actions |
| Delete | Standard with `danger` text, hover `danger-bg` and `danger` edge | Move to Trash, remove |
| Delete forever | `danger-fill` with white text, 8% darker on hover | Final confirmation only |

- All button text is weight 500.
- Icon-only buttons are square (26 or 32px) and always have an `aria-label` and a `title`.
- Every Copy button behaves the same way everywhere.

### **Fields**
| Part | Value |
|---|---|
| Field and select in a form | 38px high, 15px text, 12px sides, 8px corner, `card` fill, `line-strong` edge |
| Search and filters in a toolbar | 32px high, 14px text, search icon 10px from the left, at most 340px wide |
| Text area | 10px top and bottom, 12px sides, 16px text for prompts |
| Label | 14px, weight 500, above the field |
| Hover edge | `muted` |

Every control in one toolbar row is 32px high. Search filters as the user types.

### **Choices**
| Part | Value |
|---|---|
| Checkbox, radio | 18px, 1.5px `muted` edge; chosen: `control` fill with an `on-control` mark |
| Switch | 34 x 20px, 16px knob; off `muted`, on `control` |
| Slider (CossUI `Slider`, Lattice's Similar lines) | Track `line-strong`, filled part `control`, thumb `card` with a 2px `control` edge; value shown beside the name |
| Segmented control | `sunken` track with 2px padding, 26px parts, 13px text; chosen part on `card` with the small shadow |

### **Cards and number tiles**
- **Card:** `card` fill, `line` edge, 12px corner, 16px padding, small shadow.
- **Number tile:** name in `meta`, number in `kpi`, note in `caption`. Plain card, no colour fill.

### **Prompt Studio card**
- Cover on top, 16:9 on every card, with or without a picture, so cards in a row line up. Then title, tags, the Prompt box (three lines, more without a picture), and a footer with status, link or date, and Trash. Body padding 14px top, 16px sides and bottom, 8px between parts.
- Without a picture, the cover is a soft tint with a 32px document icon: `info`, `link`, `warn` or plain, always with its matching background.
- Star: 26px square button, top right. Starred is filled in `star`.
- Hover: edge `line-strong` and the medium shadow.
- A thumbnail strip (48 by 36px) when there is more than one picture, the picture count top left, and a Prompt box on `page` with its own Copy button. The heading is "Prompt", not "PROMPT".

### **Lists and tables**
- **List row:** at least 68px high, 12px top and bottom, 16px sides, `line` divider. Name in `row-title`, one line of `meta` text, chips and buttons on the right.
- **Table:** heading 36px, rows 40px, 12px cell sides, 16px at the card's outer edges. Numbers align right. A wide table scrolls inside its card.

### **Chips**
22px high, 12px text, 8px sides, 6px corner. A status chip has an 8px dot before the word when the state can change by itself (Live, Ready, Indexing, Failed).

### **Menus**
220px wide, 4px padding, 12px corner, medium shadow. Rows are 32px high with 14px text, a 16px `muted` icon and 10px sides. The delete row comes last, after a divider, in `danger`.

### **Dialogs**
- 16px corner, large shadow, 20px sides. Title in `card-title`, with a small close button on the right.
- Buttons at the bottom right: Cancel, then the main button.
- Height is at most `calc(100dvh - 24px)` and only the middle scrolls. The first field gets the focus.

### **Command palette (⌘K)**
- **Window:** 576px wide, at most 420px high, 10% of the window height from the top, 16px free at both sides when narrow. 16px corner, large shadow, normal `scrim`, no blur.
- **Three parts:** the search field on top, the list on `card`, and a line at the bottom that explains the keys. The top and bottom parts have a light `sunken` tint, with a `line` edge between the parts.
- **Search field:** 38px high, 15px text, search icon on the left, no edge or ring of its own. The cursor is always in it.
- **Rows:** like menu rows: 32px high (44px on touch), 10px sides, 6px corner, a 16px `muted` icon, the name in 14px weight 500. After the name comes where it belongs, and at the right edge "Page" or "Action", both in `label` and `muted`. The chosen row is `selected`.
- **Below 640px wide:** the window starts at 4% of the height, the names and the search field have 16px text, and rows are 36px high.
- Only the list scrolls. It fades at the edge where more follows.
- **Nothing found:** one centred line in 14px `muted`: Nothing matches “zzz”.
- **Shortcut keys** (here, in the sidebar and on buttons): 20px high, 13px text, 4px corner, `sunken` fill, or `card` fill on a tinted part. ⌘K on a Mac, Ctrl+K elsewhere.

### **Navigation**
- **Sidebar:** `card` fill with a `line` edge on the right. Rows are 34px high, 15px text, 18px icon, 10px sides, 8px corner. Current page: `selected` background, `text` colour, weight 500, `mark` icon. Group names in `caption`.
- **Breadcrumb:** 14px, `muted`, separated by "/". The open item is in `text`. Links underline on hover.
- **Tabs:** 36px high, 14px, 20px apart. The selected tab is in `text` with a 2px `mark` line.

### **Messages**
- **Toast:** bottom centre, 32px from the bottom edge (16px below 640px wide), one at a time, in front of dialogs. 360px wide, at least 16px free at both sides, `card` fill, 12px corner, medium shadow, 14px text in weight 500, 14px sides.
  - A 16px icon on the left: a tick in `ok`, a circle with "!" in `danger` when something failed, an "i" in `info` for a plain note.
  - At most one small standard button on the right (Undo, Open in Studio), 12px from the text. A long text wraps; the button stays in the middle.
- **Message strip:** 8px corner, 10px by 14px padding, 14px text with an icon, in `info`, `warn` or `danger` on its own tint.
- Say what happened, then what to do: "Couldn't reach Ollama. Check that it is running."

### **Charts**
- Bars at most 24px wide, 4px rounded top, flat base, 2px gap between stacked parts. Lines 2px.
- **Area chart (Tokens per day):** one 2px line and one fading fill per series, in the chart colours, on a smooth curve (`monotoneX`). Hover shows a solid 1px crosshair with a dot on each line. A dot marks the newest day. No glow. The single-series line charts (How it grew, the usage trend) use `mark`.
- Grid lines are 1px solid `line`. Axis text is 12px, weight 500, `muted`.
- Two or more series always have a legend. Hover or keyboard focus shows a tooltip. A "Show as table" option holds the exact values.
- One vertical scale per chart.
- **Context meter:** 8px high, 4px corner, 2px gaps, with every part listed below it.

### **Linkshell block**
176px wide, `card` fill, `line-strong` edge, 10px corner, 10px by 12px padding: a chip with the kind, then the title in 14px, weight 600.

### **File drop area**
- A `card` panel with a solid `line-strong` edge and 12px corner, 24px top and bottom, centred. **The whole area is the button**: a 24px upload icon, one line in weight 600, and a `hint` line about what it takes.
- Hover: background `hover`. A file dragged over it: `hover` with an `ink` edge. The focus ring is outside.
- While files are added, the first line says how far it is: "Adding 2 of 4: name".

### **Document page**
- File list on the left (260px), the document on the right; one column below 900px. A file row is 32px (44px on touch), the open one `selected`, its size on the right.
- The document's name (17px, weight 600), its facts and `Preview | Indexed text | Edit` stay on top while the text scrolls.
- **Markdown preview:** 16px reading text on a card; headings 24, 20 and 17px; code on `sunken`; a quote has a 3px `line-strong` bar.
- **Text editor:** a card with a `line-strong` edge, line numbers in `muted`, 14px code font, no line wrap, the focus ring around the card.

### **Collection chat**
- Conversations column 200px, the thread and question box in one column at most 900px, centred from 1280px; one column below 800px.
- A conversation row is 32px (44px on touch), the open one `selected`; its ⋯ button shows on hover, focus and the open row, always on touch.
- Question and answer as in the Assistant panel, directly on the page. Copy under the answer, a "stopped" chip when cut short.
- **Question box:** a `card` with a `line-strong` edge and 12px corner: 16px text that grows to 240px, then one quiet row (search options, a short note, the model, a round Stop). The status line sits under it.
- The box stays at the bottom of the window; "Latest" floats above it while the answer is not followed.

### **Collection sources and proposals**
- **Sources** is closed on every visit. From 1280px it is a third column (240px, sticky, `line` edge) that narrows the thread; below that a drawer from the right (320px at most, CossUI Sheet, no backdrop, the page stays clickable).
- **Source card:** an 8px-corner box with a standard edge; a round chip (20px, a light tint of `mark`) with the citation number (or "–" on `sunken` when not sent, the card at 60% opacity), the name, the score in `soft`, a meta line, a 260-character excerpt in `soft` and an Open link in `link`. The card a number points to lights its edge in `mark` with a soft glow for under two seconds.
- **Citation number** in an answer: the same round chip as a button, `link` text, 11px.
- **Proposed edit card** as in the Assistant panel (`line-strong` edge, 8px corner, compare at 14px, small buttons). Once Used or Dismissed it folds to one line with a badge.
- The toggle in the top bar is an outline icon button with the count inside it.

### **Icons**
Outline icons drawn on a 24px grid: 16px in controls, 18px in the sidebar, line width 1.75. They take the colour of the text beside them. Keep the app's current icon set.

### **Chat (the Assistant panel)**
- A card panel: heading in `card-title` with the connection light (a flashing dot in `ok`, `warn` for a remote model, `danger` when disconnected, no glow) and a quiet ⋯ button.
- 16px reading text. The user's message is on the plain chip colour, to the right, 8px corner; the answer is directly on the panel.
- Under an answer: model and age in `label`, then quiet icon buttons on the right.
- **Proposed edit:** a `line-strong` edge, 8px corner, the unified compare at 14px, then small standard buttons.
- The composer stays at the bottom, with the line that says what is sent under it.

### **Other parts: rules to start from**
| Part | Rule to start from |
|---|---|
| Tooltip | `card`, 8px corner, 8px by 10px padding, 13px text |
| Empty state | `card` with a solid `line-strong` edge, 12px corner, one large button |
| Progress | Same shape as the context meter, filled with `ink` |
| Code block | `sunken`, 8px corner, 14px code |
| Login page | Plain `page` background and a dialog-style card: from 860px two columns (3:2): the logo top left, the day and night button top right, on the left the welcome heading (36px, weight 600), the intro and the three points in `soft`, vertically centred; on the right a 420px card (`card` fill, `line` edge, 12px corner, 24px padding, small shadow) with its heading in 20px weight 600, the fields as in Fields, a `button` main button full width, and "FlowlyStack runs on your own machine." under it in 14px `soft`. Under 860px one column: a 30px welcome heading, then the card; intro and points hidden. The page must not scroll up and down at 1180 x 560 (log in, code step) or 1440 x 700 (sign-up). An error is one `role="alert"` line (14px weight 500, `bad`, a 16px circle icon) above the button and only the field it is about gets the `bad` edge. A picture panel (a drawn picture or the user's photo) can still go into the left column |
| Connection light | The current flashing dot, in `ok` or `danger`, without glow |

---

## ➖ **Lines are solid**
No dashed line, border, drop zone, empty-state box or canvas link anywhere in the app, in either mode. Where two kinds of line must be told apart (Lattice connections, chart grids), use **weight and opacity**, never a dash and never a new colour. A file drop area and an empty state have a solid `line-strong` edge.

---

## 🪟 **Dialogs fit the window**
**A dialog, popup or menu is never taller or wider than the window, at any browser zoom from 50% to 200%, on any screen. Its title and its buttons are always visible; only the middle scrolls.**

Browser zoom shrinks the window in CSS pixels: 110% on a 900px-high window leaves about 820px, 150% about 600px, 200% about 450px. A dialog with a fixed or content-driven height then runs past the bottom and its buttons disappear where the user cannot reach them. Nobody should have to un-zoom the browser to finish a dialog.

1. **Cap the height:** `max-height: calc(100dvh - 24px)`. Use `dvh`, never `vh`, and never a fixed pixel height.
2. **Make the box a flex column** with `min-height: 0`, so its parts share the capped height.
3. **Title and action row never scroll.** Only the body (the form or the list) scrolls. Give that scroll box 4px of padding, and the same negative margin, so focus rings are not cut off.
4. **Size from the window, not from fixed numbers:** `clamp()` with `dvh` for heights, pictures and padding; widths as `min(560px, calc(100vw - 32px))`. As the window gets shorter, content gets a little smaller first and scrolls second.

Use the shared dialog parts in `web/src/shared/` and the CossUI dialog; do not write a one-off box. **To test one,** open it in a window of 1180 x 620 (150% zoom on a 13-inch laptop), 960 x 530 and 720 x 400 (200% zoom), in both modes, and check that the dialog's top is inside the window, its action buttons are fully inside, a long body scrolls while the title and buttons stay, Tab loops inside, Esc closes, and no focus ring is cut off.

---

## 📱 **Responsive and mobile**

### **Breakpoints in the app**
There is one set of widths, taken from the screens as built. Tailwind's own steps are used for the small parts (`sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px), and a few screens use their own width because their content needs it.

| Width | What changes |
|---|---|
| Below 640px | Phone layout: the page edge is 16px (24px above), the toast and the command palette use their narrow rules |
| Below 800px | Collection chat: the conversations column goes above the thread |
| Below 860px | The sidebar is the icon strip (it opens over the page); two-column areas become one; the login page is one column |
| Below 900px | The document page: the file list goes above the document |
| Below 1100px | Lattice: the controls, the map and the panel stack instead of sitting side by side |
| From 1280px | Collection chat: Sources is a third column (below it, a drawer from the right) and the thread is centred |

### **Rules for every screen**
- **One column on a narrow screen.** Layouts collapse to a single-column flow; horizontal gaps become vertical gaps.
- **The page never scrolls sideways.** Toolbars wrap; controls are never squeezed. Only a wide table or a code block scrolls sideways, inside its own card.
- Cards fit the width of the window. Pictures scale in proportion.
- **On touch screens a tap target is at least 44px,** by adding space around the control, not by enlarging it. Nothing relies on hover alone.
- Components scale in proportion, keep their padding on the spacing steps, avoid fixed widths and heights, avoid absolute positioning unless it is needed, and never overlap other content.
- **Performance:** no large background pictures (serve a size that fits), no heavy animation, honour "reduce motion", keep scrolling smooth and load times short.
- Check each new screen by day, by night, in a narrow window and on an ordinary display.

---

## 🧭 **Linkshell canvas**
Colours of the canvas are in "Canvas roles"; the lines, solid and told apart by weight, are in "Lines are solid". How the canvas is built:

- **A stage with a dotted grid and one layer that pan and zoom move.** The frames, the links and the cards are all in that layer, so they move together; d3-zoom owns the transform and the grid follows it. Colours come from CSS variables, so a theme switch needs no redraw.
- **Block tile:** a small rounded icon tile, the title, then small chips (agent, "N ctx"). Status shows as a round mark: empty (To do), play (Ready), tick (Done), minus (Skipped).
- **Frames (phases)** are tinted rectangles with a title and a done count; the blocks inside move with them. **Ports** are the dots on a card's edge: drag from one to link, drop on empty canvas for the quick-add menu.
- **Controls float over the canvas:** the add tools on the left, the zoom bar bottom left, the minimap bottom right. The block panel opens on the right and follows the selection.
- **Canvas, Follow and Outline are three views of one plan** in one segmented control in the header, and they edit the same graph. Export is a menu button in the header.
- Canvas colours are for the canvas only; do not use them for page chrome.


---

## 🔁 **Names in CossUI**
The app uses CossUI. These roles fill its variables:

| CossUI | Theme 02 |
|---|---|
| `--background`, `--foreground` | `page`, `text` |
| `--card`, `--popover` | `card` |
| `--primary`, `--primary-foreground` | `button`, `on-button` |
| `--secondary`, `--muted` | `sunken` |
| `--muted-foreground` | `muted` |
| `--accent` | `hover` |
| `--destructive` | `danger-fill` |
| `--border`, `--input`, `--ring` | `line`, `line-strong`, `focus` |
| `--success`, `--warning`, `--info` | `ok`, `warn`, `info` |
| `--radius` | 8px |
| `--font-sans`, `--font-mono` | Figtree, JetBrains Mono |

**Watch the names:** CossUI's `--accent` is a soft hover background, not one of our marks, and its `--muted` is a background, not grey text. Compare these with CossUI's current documentation before building.

---

## ✔️ **Do’s / Don’ts**
```yaml
Do:
  - Use role names, in both day and night
  - Keep one main button per view
  - Use `mark` (teal) only to show where the user is
  - Pair every status colour with a word or an icon
  - Keep small text at weight 500 and grey text at least 4.5:1
  - Use solid lines
  - Check each new screen by day, by night, narrow, and on an ordinary display

Don’t:
  - Add glow, glass panels, grids or light spots, or a gradient anywhere but the logo
  - Use uppercase or code-style labels
  - Use mint as text or as a line or control on white
  - Use text smaller than 12px, or small text beside a large button
  - Use antialiased font smoothing
  - Use a dashed line, anywhere
```

---

## Iteration guide
1. Use an existing role or size before adding a new one.
2. Look at a new component by day, by night, narrow and on an ordinary display, then write it here.
3. A changed colour is checked again for contrast; a changed chart colour also for colour blindness.
4. Change this file only when the project owner asks for it.

---

## History
- **3.0** (0.3.0): the Theme 02 look replaces the earlier look. The earlier file is in git history and in the tag `v0.2.3`.
- **3.1** (0.3.0): the colours are the earlier app's palette (mint and navy by day, laguna and cold blue on navy by night) with a deeper teal for controls and small marks; the orange accent and the flat logo are gone, the logo is in colour; new roles `button`, `control`, `mark`, `logo-*`; `ink` stays the colour of lines and meters. Everything else of 3.0 (type, spacing, corners, components) is unchanged.
- **3.2** (after 0.3.0): one line added to "How to use this document": use the CossUI components first, never edit them, style them only through `theme02.css`. No value changed.
