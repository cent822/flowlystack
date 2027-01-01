# Changelog

What changed in each release, newest first. The app shows this page under **What's new**.

## [0.3.1] - 2027-01-01
A calmer refresh, a tidier note in Prompt Studio, and updated libraries. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Heads up
- **A Studio note now goes under the prompt in an export.** It is no longer a line in the Markdown header and no longer listed in **Properties**. A Markdown or plain text export ends with a `---` line and your note, when the prompt has one; the JSON export keeps its `note` field. Nothing stored changes: your notes are where they were, in **Notes & pictures**.

### Improved
- **A refresh shows a plain page first.** When you reload the browser (⌘R), the app no longer flashes its empty layout. You see the page colour, light or dark, for about half a second, and then the finished page appears, with no scroll bar on the way.
- **Properties is only for properties.** The window no longer lists your note, the button's count leaves it out, and `note` is refused as a property name: the note has its own window.
- **Libraries updated.** Collections now reads PDFs with pypdf 7 (the text came out the same on the PDFs we compared). Also updated: FastAPI, Uvicorn and LanceDB, the QR code library for the two-step setup (qrcode-generator 2.0.4), and nine web app libraries.

### Fixed
- **The new prompt editor no longer suggests `{{name}}`.** FlowlyStack does not fill those in, so the hint said "Write the prompt. Use {{name}} for a part that changes each time." Now it says "Write the prompt."

## [0.3.0] - 2026-12-30
FlowlyStack has a new look. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Heads up
- **A new look for everyone.** The type, the spacing and the buttons are new; the colours stay mint and navy, in day and night as before. **Your data is not touched**: your prompts, settings, login, projects and documents are read as they are, and the shortcuts and settings are where they were. **Back up your prompts folder first**, as before any update. If you want to go back, stop FlowlyStack and start the last 0.2.x image with the same data folder ([how](docs/updating-and-backup.md#updating-to-030)).
- **Running from source needs Node.js.** `./run.sh` now builds the web app when Node.js 22.12 or later is installed. Without it the server starts but the page says the web app is not built. The Docker image needs nothing extra.

### Improved
- **Solid lines everywhere.** The Lattice and the Context windows chart no longer draw dashed lines: lines are solid and told apart by weight and colour.
- **Tokens per day is now a stacked area chart** by model, drawn as smooth lines with a soft fill, instead of bars. The **Table** switch still shows the exact numbers.

## [0.2.3] - 2026-12-16
The path at the top of every page is now clickable, and the app asks before it drops unsaved edits. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### New
- **Clickable path (breadcrumb).** In a path such as **Workspace / Prompt Studio / My prompt**, the first part opens a menu of its pages, and the feature's name takes you to its main page with your last filters. A collection or Linkshell project in the middle of the path opens it. **⌘ + click** opens a page in a new tab. See [Settings and keyboard shortcuts](docs/settings-and-shortcuts.md).

### Improved
- **The path names what you have open** in Collections, Linkshell, the Gallery and Settings too, not only in the Library and Studio.

### Fixed
- **Unsaved edits are no longer lost without a question.** If you edited a prompt or a setting and then clicked the sidebar or chose a page with ⌘K, the edit was dropped. The app now asks first. The browser's own Back button still can't ask, so save before you use it.
- **Back on a prompt always goes to the list.** If you had visited another feature in between, it could return you there instead.
- **Linkshell:** after you chose to discard a block's text, the browser could still warn about unsaved changes when you closed the tab.

## [0.2.2] - 2026-12-03
A Studio prompt's note, pictures and link now open in one window, and a new key takes you back to a feature's main page. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Heads up
- **The Details card is gone.** A prompt's **Purpose**, **Use when**, **Target** and **Example** are still there, in **Properties** (⌘⇧D). Nothing is lost, and the Markdown export and the Assistant still use them.

### New
- **Notes & pictures.** On a Studio prompt, the **Notes & pictures** button beside Properties (or **⌘⇧E**) opens one window with your note, the pictures and the reference link, so the editor keeps the whole page. Six pictures fit in one row; past six, **‹** and **›** move along it. **Fetch preview** is next to the link, as before.
- **Back to main page (⌘⇧B).** Goes to the main page of the feature you're in, from any depth: from a prompt to the Library or Studio, from a collection or document to Collections, and from a Linkshell canvas or Follow to the project list. If you have unsaved changes, it asks first. Change the key in **Settings > Keyboard**. Browser Back (⌘[) still goes to the previous page.

### Fixed
- **Studio editor buttons.** Notes & pictures and Properties now line up with Save, at the same size.

## [0.2.1] - 2026-12-02
Prompt Studio is now a gallery of cards, with pictures and a reference link on each prompt. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Heads up
- **Fetch preview is a second outside request.** Besides the update notice, the app can now ask a web page for its title and picture, but only when you press **Fetch preview** on a prompt's link, never on its own. It never fetches addresses on your own computer or network. Switch it off in **Settings > Prompt Studio**. See [Privacy](docs/privacy.md).

### New
- **Cards in Prompt Studio.** The list is now a grid of cards, three to a row: a cover, thumbnails, the title, tags, the prompt text with its own **Copy** button, and the status, with a **star** in the corner to mark favourites. The next 12 cards load as you scroll, and Back from a prompt returns to the same place. A **Cards / List** switch keeps the old list.
- **Pictures on a prompt.** Add up to 10 PNG, JPG or WebP pictures (5 MB each) on the prompt's page by picking, dropping or pasting them. Choose which one is the cover, and click a picture to see it large. Pictures stay in your prompts folder and are not part of a Studio export.
- **Quick add.** A bar above the cards creates a prompt from the text you type, with any pictures you drop or paste on it. Press **Save** or **⌘↵** (Ctrl+Enter); you can change that key in **Settings > Keyboard**.
- **Details card.** A card under the editor with boxes for a prompt's purpose, when to use it, target, example and your own note, so you can write more about each prompt without opening Properties. It shares its entries with Properties.
- **A reference link with a preview.** Keep one link and its title on each prompt. **Fetch preview** fills in the page's title and adds its picture. See [Prompt Studio](docs/prompt-studio.md).

### Improved
- Search finds a Studio prompt by the title of its link, and the arrow keys move across the cards.

### Fixed
- **A note edited in Properties is kept.** Saving the prompt's text afterwards no longer writes the old note back over it.

## [0.2.0] - 2026-11-30
A new Context windows card replaces the Usage limits gauge. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Heads up
- **The Usage limits gauge is gone,** for Claude Code and for Codex (including the limits Codex reports). The `FLOWLYSTACK_SESSION_TOKENS` setting and `limits.session_tokens` are no longer used. Nothing breaks if you leave them in place; you can delete them.
- **Your session history is read once more** after the update, by itself. Your existing totals don't change.

### New
- **Context windows card.** Pick a recent session to see how full its context is, how it grew and where it was compacted. When the session has a `/context` report, the card also shows what fills the window. Only the totals per category are kept, never the names of your files, skills or tools. See [the Context windows card](docs/context-windows.md).

### Improved
- **Window sizes** come from Claude Code's own context report where there is one; guessed sizes are marked **Estimated**.
- Updated library: FastAPI 0.165.0.

### Fixed
- **Gallery calendar.** The caption now fits both day and night mode: the more a square stands out, the more prompts that day.
- **Dashboard names.** Session titles and project, model and tool names always show as plain text, even when they contain markup.

## [0.1.10] - 2026-11-29
Copy a Studio prompt from the list. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### New
- **Copy from the Prompt Studio list.** Each row now has a copy button beside the trash button. One click copies the prompt's saved text exactly as written, without opening it.

### Improved
- Updated library: FastAPI 0.163.2.

## [0.1.9] - 2026-11-25
Easier prompt capture. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### New
- **Live sync for Claude Code.** In **Prompt Library > Capture setup**, switch it on and new Claude Code prompts are saved from your history within about 15 seconds, with no hook to set up. It is off until you switch it on, and you can use it together with the hook.
- **The Library updates by itself.** A new prompt appears in the open list without reloading the page.

### Fixed
- **Deleted prompts stay deleted.** **Import past prompts from transcripts** no longer brings back a Claude Code prompt you moved to the trash. It also skips conversation summaries and "Request interrupted" notes.
- **Starting from source works offline.** `run.sh` starts with the packages already installed when it cannot reach the package server.

### Improved
- Updated libraries: FastAPI 0.163.1, PyArrow 26.0.1 and NumPy 2.5.5.

## [0.1.8] - 2026-11-19
A small improvement release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Improved
- **Tidier Settings pages.** The buttons in **Settings** now line up on the right edge of each row: Account (Choose picture, Change name, Change password, Set up, Sign out), General (Add or Remove sample content), Connections (Check connection, Add connection) and MCP (New token). The status text that used to sit above a button ("Not added", "Off", "Added...") moved next to or under the row text, so the button stays in one place.
- **MCP switch stays put.** The status line now sits to the left of the switch, so the switch no longer moves down when MCP is turned on.
- **Copy inside the setup box.** In **Settings > MCP**, the Copy button for the client setup now sits inside the command box, centred at its right edge like the Address box.

## [0.1.7] - 2026-11-15
A small fix release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Fixed
- **Linkshell: file buttons no longer hidden.** In a Reference block, a long file name could make the side panel too wide, so the **Open in a new tab** and **Remove** buttons sat behind the panel's right edge. The file list now stays inside the panel and a long name is shortened with "...".

## [0.1.6] - 2026-11-14
A small improvement release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Improved
- **The update notice looks more often.** FlowlyStack now asks GitHub for the latest release at most once every 6 hours instead of once a day, so a new release reaches you sooner. The request is still a plain one that carries nothing about you, and you can still switch it off in **Settings > Updates**.

## [0.1.5] - 2026-11-14
A small improvement release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### New
- **What's new window after an update.** The first time you log in after FlowlyStack was updated, a window shows the release notes of that version (the last three if you skipped some), with **Close**, `Esc` or a click outside to dismiss it and **All releases** to open the full list. It appears once per version for the whole install, works offline and sends nothing. A fresh install does not show it. Switch it off in **Settings > Updates**.

### Improved
- **Links in the release notes.** Web links are now clickable; a link to a document inside the project is shown as plain words.
- **The update notice shows sooner.** When the stored answer is a day old, the first page load now waits up to 2 seconds for GitHub's reply, so the notice appears at that login instead of the next one. A slow or offline GitHub never holds the page longer than that.

## [0.1.4] - 2026-11-14
A small security improvement. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Changed
- **Login no longer outlives the tab.** Each browser tab now signs in for itself: closing the tab (or the browser) and opening the app again asks for your username and password. A reload keeps the tab signed in. The login cookie is now a session cookie, so quitting the browser signs you out too.

## [0.1.3] - 2026-11-13
An update with a new notice for future updates. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### New
- **Update notice.** When you are online and a newer FlowlyStack exists, you see a notice after you log in, with the update commands you can copy, and "available" on the version line of the account menu. The server asks GitHub for the latest release at most once a day; the request carries nothing about you. It is on by default: switch it off in **Settings > Updates** (or with `FLOWLYSTACK_UPDATE_CHECK=off`) and no request is ever made. The app never updates itself.

### Heads up
- **FlowlyStack now asks for Python 3.12.** Docker and `run.sh` already used it, so nothing changes for them. Only a hand-made install on an older Python is affected.

## [0.1.2] - 2026-11-12
A small improvement release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Improved
- **Linkshell exports keep web links apart from files.** In the Markdown export, a prompt's Reference files stay in the `reference` block and its web links now have their own `#### Web links` block, labelled `weblink` (left out when a prompt has none). In the JSON export each prompt gets a `weblinks` list; `references` is unchanged.

## [0.1.1] - 2026-11-11
A small fix release. Update with the steps in [Updating and backup](docs/updating-and-backup.md).

### Fixed
- **Codex prompts now import with current Codex.** Newer Codex versions record a typed prompt in a different way, so the Prompt Library's Codex **Import**, **Live sync** and the Dashboard's prompt count found nothing. All of them now read both the new and the older format. Files that were read before are read again once, so prompts that were missed show up by themselves.
- **A clearer message when no Claude Code history is found.** Import used to say "Imported 0, skipped 0". It now says that no history folder was found and, in Docker, which line to add to your `.env` file.
- **Docker by hand starts without a `.env` file.** The compose file now pulls the published image by default instead of one you had to build yourself.

## [0.1.0] - 2026-11-10
First release. Everything runs on your own computer; your prompts and documents stay in plain files you own.

### New
- **Dashboard:** your Claude Code usage (terminal or the desktop app's Code tab), OpenAI Codex usage and Ollama activity (read from Open WebUI), one agent at a time. Limits are estimates and are labelled that way.
- **Prompt Library:** prompts captured from Claude Code, Codex and Open WebUI, with tags, versions, search, Trash and Undo.
- **Prompt Studio:** write and refine your own prompts, with versions, compare and export, and an optional Assistant that talks to a model only when you press Send.
- **Linkshell:** plan a project as connected blocks, follow it step by step, copy it as one prompt or export it.
- **Collections:** import documents (Markdown, text, PDF, JSON), search them by meaning and keywords, and chat with them with numbered sources.
- **Gallery and Lattice:** patterns in your prompts, and a knowledge graph of how your prompts, documents and projects connect.
- **MCP server:** let Claude Code, Cursor or the Claude desktop app search your library and, with a token you allow, save new prompts. Every change an agent makes can be undone.
- **Login and profile:** one owner account with a profile picture and a name you can change, optional two-step login with an authenticator app, and a guide for reaching the app through a reverse proxy.
- **Settings:** connections to Ollama and other OpenAI-compatible runtimes, keyboard shortcuts, day and night mode.
