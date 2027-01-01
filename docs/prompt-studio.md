# Prompt Studio and the Assistant

**Prompt Studio** is a gallery of the prompts you write on purpose and rely on: the one that reviews your code, the one that summarises a paper, the one that drafts your weekly email. Write it, refine it, keep every version, give it pictures and a reference link, and copy it when you need it.

The [Prompt Library](prompt-library.md) is your history of everything you sent. Studio is your shelf of the few that matter. They are kept apart, so Studio prompts never show up in the Library list.

![The Prompt Studio cards](images/studio-list.png)

Each prompt is a **card**: a cover picture, thumbnails of its other pictures, the title, tags, the start of the prompt in its own box with a **Copy** button, and its status. A prompt with no picture gets a plain coloured cover. The **star** in the top-right corner of a card marks a favourite without opening the prompt; the small number in the top-left corner counts its pictures.

- **To use a prompt,** press **Copy** on its card. It copies the saved text exactly as written, and you stay on the page. Click anywhere else on the card to open it.
- **Click a thumbnail** on a card to show that picture as the card's cover (nothing is saved). The trash button on the card moves the prompt to the Trash.
- **Cards load as you scroll,** 12 at a time. Press Back from a prompt and you return to the same place. The arrow keys move across the cards and Enter opens one. With many prompts, the search box and the tags are the quickest way to find one.
- **Cards / List.** The switch above the cards brings back the older list of rows, with its page numbers. FlowlyStack remembers your choice.
- **Quick add.** The bar above the cards is a fast way to write or paste a prompt and save it, the same as **New prompt**. Press **Save** or **⌘↵** (Ctrl+Enter on Windows and Linux) to save it. Drag its bottom-right corner to make it taller. The first line becomes the title. You can drop or paste pictures on it, or press **Add pictures**, and they go with the new prompt. A prompt always has text, so pictures alone can't make one.

## Write a prompt

1. Press **New prompt** (or ⌘K and type "New prompt"; ⌘⌥N on a Mac, Ctrl+Alt+N elsewhere).
2. Write the prompt. **Nothing is saved until your first Save**, so you can start and walk away.
3. Press **Save** (⌘S). It asks you to describe what changed, for example "first draft" or "shorter, added an example".

Every save is a **version**. You can compare any version with the current text, restore an old one (it becomes a new version, nothing is lost), or delete an old version. The current version can't be deleted.

![A Prompt Studio prompt open in the editor, with status, tags and version menu](images/studio-editor.png)

## Status, tags and notes

- **Status:** mark each prompt **Draft**, **Refined** or **Final**. It's a quick way to see which prompts you trust.
- **Tags and star:** tags are free words you choose, and a star keeps your favourites at hand.
- **Note:** your own remark, for example "Best with Nano Banana, v2 less blurry". It's in the **Notes & pictures** window (below), not in Properties. In an export it goes under the prompt, after a `---` line.
- **Properties** (⌘⇧D): name and value pairs, such as `purpose` (what the prompt is for), `use_when`, `target` (which tool or model it is for), and `example`. You can add any name you like, except `note` (it has its own window). Every property is written into the header of a Markdown export, and the Assistant reads `purpose`, `use_when` and `target`.

## Notes & pictures

On a prompt's page, press **Notes & pictures** beside Properties (or **⌘⇧E**). One window opens with your **Note**, the prompt's **Pictures** and its reference **Link**. The button shows how many pictures the prompt has, and a dot when it has a note. **Save** (⌘↵) keeps the note and the link; **Cancel** or Esc leaves them as they were. Pictures are kept as soon as you add them.

![The Notes & pictures window: a note, one row of pictures with arrows, and the reference link with Fetch preview](images/studio-notes.png)

- **Add pictures** by pressing **Add pictures…**, by dropping files on the window, or by pasting a picture from your clipboard. A prompt can have up to **10** pictures of PNG, JPG or WebP, each up to **5 MB**. Other kinds of file (including SVG) are refused.
- **One row of pictures.** Six fit in the row; when there are more, **‹** and **›** move along it.
- **Click a picture** to see it large. There you can go to the next or previous one (the ← and → keys), **Make cover** (the cover is the picture shown on the card; until you choose, it's the first one) or **Delete** it.
- **Where they live.** Pictures are files in your `prompts` folder, next to the prompt, so they go to the Trash and come back with it, and they're included when you back up that folder. They are **not** part of a Studio export, which carries the text, versions, properties and the link.
- **A reference link.** Under the pictures, the **Link** boxes hold one web address and an optional title for it, for example the article a prompt came from. Press the window's **Save** to keep them. The card shows the link's domain, and searching finds the prompt by the link's title.
- **Fetch preview.** Press it and FlowlyStack asks that web page, once, for its title and picture. If your title box is empty it is filled in (a title you typed is kept), and the page's picture is added to the prompt's pictures, as the cover if an earlier preview picture was the cover. Pressing it again replaces the earlier preview picture, never your own. If the page doesn't answer or has nothing to use, you see why and nothing changes. **It never happens by itself**, and it never fetches addresses on your own computer or network. You can switch it off in **Settings > Prompt Studio** (see [Privacy](privacy.md)).

Your **Purpose**, **Note** and the link's title are searched too, and a card shows a "Note" or "Link" line when they match. A card's PROMPT box starts with the **Purpose** when there is one.

## Variables: how `{{name}}` works

You can write `{{name}}` in a prompt to mark something that changes each time, like `Summarise {{topic}} for a {{audience}}`. FlowlyStack **does not fill these in**. A `{{name}}` is plain text, and **Copy** gives you the prompt exactly as written, with the braces. You replace them after you paste. This keeps Studio simple and sends nothing anywhere.

## From the Library to Studio

Found a good prompt in your Library? Open it, choose **⋯** and then **Save as reusable prompt**. Studio gets its own copy, with a link back to the original. The Library original is never changed.

## Export and Trash

- **Export** a prompt as Markdown (a header with status, tags and your properties, then the text), as plain text (the text only) or as JSON. When the prompt has a note, Markdown and plain text end with a `---` line and the note; JSON has it as its `note` field. The export is what is on the screen, even if you haven't saved yet. Pictures are not part of an export; keep them by backing up your `prompts` folder.
- Deleted Studio prompts go to the same **Trash** as the Library, marked `studio`, with the same Undo and the same 30-day rule.

## The Assistant: chat with a model about your prompt

On a Studio prompt page, **Assistant** (⌘⇧A) opens a side panel. You chat with a model about the prompt on the screen: ask it to tighten the wording, find unclear parts, or make it more specific.

![The Assistant panel beside a Studio prompt, showing the Local badge and the Auto, On, Off prompt text switch](images/studio-assistant.png)

**Set it up once.** The Assistant needs a model. It uses your own **Ollama** by default, so nothing leaves your computer. Install and start Ollama, then pick the model in **Settings > Connections** and **Settings > Assistant**. In Docker, FlowlyStack reaches Ollama on your computer at `http://host.docker.internal:11434`, which is already the default. You can also add LM Studio, llama.cpp, vLLM, Jan, LocalAI, or any service that speaks the OpenAI style of API (a server you run, Hugging Face, OpenAI and others) under **Settings > Connections > Other runtimes**. A key you type there is stored only in `data/secrets.json` and is never shown again, exported or put into a chat.

The panel shows a **Local** or **Remote** badge, so you always see whether the model runs on your computer.

### What gets sent, and when

- **Only when you press Send**, and only to the model you picked. Nothing is sent when you open the panel, save, or leave it open.
- **The prompt text: Auto, On or Off.** *Auto* sends the text of the prompt only when your message is about it ("rewrite", "polish", "improve"), so you can also just chat about anything else. *On* always sends it. *Off* never does. The panel shows what goes with each message.
- **Your instructions.** In Settings you can write your own instructions for the Assistant. If you leave it empty, a built-in default is used.

### Taking an answer

The Assistant **never writes to your prompt by itself.** Choose **Use as prompt** under a reply (or on the part you selected) to load it into the editor as an **unsaved draft**. You read it, change it if you like, and press Save, or leave it.

Each question and answer is saved with the prompt as a pair, and you can export them as Markdown or JSON. You can switch this off in Settings.

## Search

With the search service running (always the case in the Docker install), Studio has its own search index next to the Library's, with typo tolerance and highlights. Without it, search falls back to plain matching.

## Where the files are

Studio prompts are plain files in the `studio` folder inside your `prompts` folder, grouped by month. Back up the `prompts` folder and you have backed up Studio too. See [Updating and backup](updating-and-backup.md).
