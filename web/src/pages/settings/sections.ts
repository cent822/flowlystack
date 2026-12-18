// What Settings holds: ten sections in three groups, with today's names, icons and words (../frontend/js/settings.js).
import type { Hotkey } from "@/lib/hotkeys";
import type { AccountKind } from "./account";
import type { McpKind } from "./mcp";

export type Row =
  | { kind: "theme" | "samples" | "version"; id: string; label: string; desc: string }
  | { kind: "note"; id: string; label: string; desc: string }
  | { kind: "account"; id: AccountKind; label: string; desc: string }
  | { kind: "mcp"; id: McpKind; label: string; desc: string }
  | { kind: "bool"; path: string; label: string; desc: string }
  | { kind: "text"; path: string; label: string; desc: string; placeholder?: string }
  | NumberRow
  | { kind: "textarea"; path: string; label: string; desc: string; builtIn?: "assistant.default_instructions" }   // `builtIn`: where the server sends the built-in text; without it the field only says that it is used
  | { kind: "check" | "runtimes"; id: string; label: string; desc: string }
  | { kind: "model"; id: string; paths: [provider: string, model: string]; label: string; desc: string }
  | { kind: "embed"; path: string; label: string; desc: string }
  | { kind: "hotkey"; path: `hotkeys.${Hotkey}`; group: string; label: string; desc: string };

/** `min`, `max` and `whole` are the server's own limits (../backend/settings.py); `step` is only for the arrows. `tip`: a longer explanation behind an "i". */
export type NumberRow = { kind: "number"; path: string; min: number; max: number; step: number; whole?: boolean; label: string; desc: string; tip?: string };

/** `save`: the section has a Save bar; `backend`: the settings section it saves to, when that is not its id. */
export type Section = { group: string; id: string; label: string; icon: string; save?: boolean; backend?: string; rows: Row[] };

const hotkey = (name: Hotkey, group: string, label: string, desc: string): Row => ({ kind: "hotkey", path: `hotkeys.${name}`, group, label, desc });

export const SECTIONS: Section[] = [
  { group: "Basics", id: "general", label: "General", icon: `<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>`, rows: [
    { kind: "theme", id: "theme", label: "Theme", desc: "Day or night colours for the whole app. It applies right away; System follows your computer." },
    { kind: "samples", id: "samples", label: "Sample content", desc: "A few example prompts, a project plan and short documents to try the app. They are tagged Sample and work offline. Adding them sends nothing anywhere (indexing the documents for search sends their text to your embedding model, like any document). Remove them in one step any time; they go to the Trash." },
  ] },
  { group: "Basics", id: "account", label: "Account", icon: `<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>`, rows: [
    { kind: "account", id: "picture", label: "Profile picture", desc: "Shown in the sidebar and the account menu. It is cropped to a square, shrunk in your browser, and stays on this computer: it is never sent anywhere and agents never see it." },
    { kind: "account", id: "name", label: "Name", desc: "The name you log in with. Changing it asks for your password; you stay signed in." },
    { kind: "account", id: "password", label: "Password", desc: "Change the password you log in with. Every other browser that is signed in is signed out." },
    { kind: "account", id: "twostep", label: "Two-step login", desc: "After the password, ask for a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy). You scan a QR code once to set it up, and get backup codes in case you lose the phone." },
    { kind: "account", id: "signout", label: "Sign out", desc: "End the session in this browser. You log in again with your username and password." },
  ] },
  { group: "Basics", id: "about", label: "About", icon: `<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>`, rows: [
    { kind: "version", id: "version", label: "Version", desc: "The version of FlowlyStack you are running. Release notes are bundled with the app, so they open without a connection." },
    { kind: "note", id: "credits", label: "Credits", desc: "The letters of the FlowlyStack name in the logo are outlines of Inter Display SemiBold (SIL Open Font License 1.1). Inter is not loaded as a font anywhere in the app." },
  ] },
  { group: "Basics", id: "updates", label: "Updates", save: true, icon: `<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>`, rows: [
    { kind: "bool", path: "updates.check", label: "Tell me about new versions", desc: "When you are online, FlowlyStack asks GitHub for the latest release, at most once every 6 hours, and tells you after login if a newer one exists. The request carries nothing about you or your data. Switch it off and no request is ever made. It never updates the app by itself: you run the update commands. Docker can also turn it off with FLOWLYSTACK_UPDATE_CHECK=off." },
    { kind: "bool", path: "updates.whatsnew", label: "Show what's new after an update", desc: "The first time you log in after FlowlyStack was updated, a window shows what is new in that version. It appears once per version and works offline: the notes come with the app and nothing is sent anywhere. You can read all of them any time under What's new in the account menu." },
  ] },
  { group: "Basics", id: "keyboard", label: "Keyboard", save: true, backend: "hotkeys", icon: `<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>`, rows: [
    { kind: "note", id: "hkinfo", label: "About shortcuts", desc: "A shortcut is Cmd (Ctrl on Windows and Linux) plus one letter or digit. You can bind Cmd+Option or Cmd+Shift+Option with a letter or digit, as well as Cmd+Shift. Press a shortcut's button, then the keys you want; Esc cancels. Editor shortcuts work from any field of a prompt page while you edit, so your cursor can stay in the text. Cmd+K (the command palette) and the keys the browser or text editing already use, such as Cmd+N or Cmd+C, are not available." },
    hotkey("search", "Global", "Search", "Moves the cursor to the search box on any page that has one (Prompt Library, Prompt Studio, Linkshell)."),
    hotkey("new", "Global", "New prompt", "Opens a new Prompt Studio prompt, or the New project dialog on the Linkshell list: on any page that has a New button."),
    hotkey("tags", "Global", "Tags", "Puts the cursor in the Tags box of an open prompt or the new-prompt page, ready for the next tag. On a list page it opens the Tags filter menu. In the command palette there is one Tags entry for the Prompt Library and one for Prompt Studio."),
    hotkey("back", "Global", "Back to main page", "Goes to the main page of the feature you are in, from any depth: a prompt to its Library or Studio list, a collection or document to Collections, a Linkshell canvas or Follow to the project list. From Settings, to the main page of the feature you came from. Browser Back (Cmd+[) still goes to the previous page."),
    hotkey("paneldone", "Global", "Done", "Presses the Done button of whatever panel is open, on any page (today the Reference block panel in Linkshell)."),
    hotkey("save", "Prompt editor", "Save prompt", "Saves the open Studio prompt. When the text changed, it asks what changed first."),
    hotkey("studioquick", "Prompt editor", "Save quick prompt", "In the quick-add box above the Prompt Studio cards: saves what you wrote as a new prompt, without pressing Save."),
    hotkey("note", "Prompt editor", "+ Note", "Opens the note of the open prompt: the + Note button of a Library prompt, or Notes & pictures (note, pictures and link) of a Studio prompt."),
    hotkey("details", "Prompt editor", "Properties", "Opens the properties (your own key and value pairs, like purpose or target) of the open Studio prompt."),
    hotkey("lsadd", "Linkshell", "Add prompt block", "Adds a Prompt block at the centre of the open Linkshell canvas."),
    hotkey("lsref", "Linkshell", "Add reference block", "Adds a Reference block (files and web links) at the centre of the open Linkshell canvas."),
    hotkey("lsnote", "Linkshell", "Add sticky note", "Adds a sticky note at the centre of the open Linkshell canvas."),
    hotkey("lsframe", "Linkshell", "Add frame", "Adds a frame (a phase that groups blocks) at the centre of the open Linkshell canvas."),
    hotkey("lstidy", "Linkshell", "Tidy up", "Arranges the blocks of the open Linkshell canvas into phases, left to right. Undo brings the old layout back."),
    hotkey("lscopy", "Linkshell", "Copy prompt", "Copies the current prompt with its context, in the Follow view and in the block panel."),
    hotkey("lsdone", "Linkshell", "Mark done", "Marks the current prompt of the Follow view Done and moves to the next Ready prompt (on a finished prompt it reopens it)."),
    hotkey("cofocus", "Collections", "Focus the question box", "Puts the cursor in the question box of an open collection's chat."),
    hotkey("cosend", "Collections", "Send question", "Sends the question in the chat of an open collection."),
    hotkey("conewchat", "Collections", "New chat", "Starts a new conversation in the open collection."),
    hotkey("cosources", "Collections", "Show or hide Sources", "Opens or closes the Sources panel that lists the passages behind an answer."),
    hotkey("codocs", "Collections", "Go to Documents", "Opens the Documents tab of the open collection, where you add and remove files."),
    hotkey("assistant", "Assistant", "Assistant", "Opens or closes the Assistant panel of the open Studio prompt."),
  ] },
  { group: "Services", id: "connections", label: "Connections", save: true, icon: `<path d="M9.5 14.5l5-5M8 16.5a3.5 3.5 0 0 1 0-5l2-2a3.5 3.5 0 0 1 5 0M16 7.5a3.5 3.5 0 0 1 0 5l-2 2a3.5 3.5 0 0 1-5 0"/>`, rows: [
    { kind: "text", path: "connections.ollama.url", label: "Ollama address", desc: "Where Ollama is listening. An address that is not on this computer is marked Remote in the Assistant.", placeholder: "http://127.0.0.1:11434" },
    { kind: "check", id: "check", label: "Ollama connection", desc: "Checks the Ollama address that is saved (save a change first)." },
    { kind: "runtimes", id: "runtimes", label: "Other runtimes", desc: "LM Studio, llama.cpp, vLLM, Jan, LocalAI, or any server that speaks the OpenAI API (a service you host, Hugging Face, OpenAI and others, using your own address and key). Each connection is added and saved here at once, and its models then appear in the Assistant and the Collections chat. Opening those pages asks each connection for its model list (with its key, never your text); text is sent only when you press Send." },
  ] },
  { group: "Services", id: "mcp", label: "MCP", icon: `<path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0zM12 17v4"/>`, rows: [
    { kind: "mcp", id: "switch", label: "Let agents use FlowlyStack", desc: "MCP lets an AI agent (Claude Code, Claude Desktop, Cursor and others) that holds one of your tokens search and read your prompts, collections, Linkshell plans and Gallery. Off until you switch it on. FlowlyStack sends nothing anywhere: the agent's own model reads what its tools return, so only connect agents you trust with that." },
    { kind: "mcp", id: "hidden", label: "Share hidden Lattice runs", desc: "On the Lattice page you can hide a run of entities an agent added. Off (the default), agents cannot see hidden runs, as if they were not there. Switch it on to let agents read them too. Undone runs are never shown." },
    { kind: "mcp", id: "endpoint", label: "Address", desc: "Where an agent connects. It follows the address this page was opened on." },
    { kind: "mcp", id: "tokens", label: "Tokens", desc: "An agent needs a token to connect. Press New token and copy it: it is shown only once. A new token can only read; Allow writing lets that agent save new prompts and Linkshell projects. Lost it? Regen gives that agent a fresh token (the old one stops working). Revoke cuts an agent off." },
    { kind: "mcp", id: "connect", label: "Connect a client", desc: "Pick your app and copy its setup. The text has this computer's address already; it has your token only right after you make or regenerate one." },
    { kind: "mcp", id: "activity", label: "Recent agent activity", desc: "What agents saved through a write token, newest first. Undo moves a new prompt or project to the Trash, or puts a prompt's previous text back as its current version. For entities and links an agent added to Lattice, Undo hides the whole run everywhere without deleting it (restore it on the Lattice page). Agents can never delete anything. You can clear this list." },
  ] },
  { group: "Studio", id: "knowledge", label: "Knowledge", save: true, icon: `<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z"/>`, rows: [
    { kind: "embed", path: "knowledge.embedding_model", label: "Embedding model", desc: "The model that turns your documents and prompts into searchable vectors. Until one is chosen, documents wait and search uses keywords only. Changing it later means every document is indexed again." },
    { kind: "bool", path: "knowledge.auto_index", label: "Index automatically", desc: "Index new and changed documents as soon as they arrive. When off, press Index now on the Collections page." },
    { kind: "bool", path: "knowledge.history", label: "Save conversations", desc: "Keep each collection chat so you can come back to it. When off, a conversation lives only in the open page." },
    { kind: "number", path: "knowledge.top_k", min: 1, max: 30, step: 1, whole: true, label: "Passages per answer", desc: "How many passages from your documents go to the model with each question." },
    { kind: "number", path: "knowledge.min_relevance", min: 0, max: 1, step: 0.01, label: "Relevance cutoff", desc: "Scale: 0 to 1 (not 0 to 100). 0 is off: the best matches are always sent. Closer to 1 is stricter: a passage is sent only if its meaning score is at least this number, so there is less noise, but a real question may find nothing. Typical values are 0.5 to 0.7, and they depend on your embedding model. Only used when Search before answering is Auto.", tip: "A passage that matches your exact words is always kept, whatever the cutoff.\nScores depend on your embedding model; with many models real matches sit close together (for example 0.60 to 0.70), so change the number in small steps of 0.01 to 0.05.\nOnce the cutoff is above 0, the status line under the chat box shows the best score of the last message, so you can see what to set. Start around 0.6." },
    { kind: "number", path: "knowledge.num_ctx", min: 512, max: 131072, step: 512, whole: true, label: "Context size", desc: "Tokens the model may use (Ollama num_ctx). Passages need room, so this is larger than the Assistant's." },
    { kind: "text", path: "knowledge.gallery_ignore_words", label: "Gallery: words to ignore", desc: "Words the Gallery leaves out of its word charts (the word cloud, the words that go together and the phrases), for example your own name or a project's codename. Separate them with commas or spaces; capital letters do not matter. The charts follow the next time you open the Gallery.", placeholder: "buddy, projectname" },
    { kind: "textarea", path: "knowledge.instructions", label: "Your instructions", desc: "The system message for collection chats. Leave it empty to use the built-in text." },
  ] },
  { group: "Studio", id: "assistant", label: "Assistant", save: true, icon: `<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>`, rows: [
    { kind: "model", id: "model", paths: ["assistant.default.provider", "assistant.default.model"], label: "Default model", desc: "The model the Assistant panel starts with. The list shows the models of Ollama and of your other connections." },
    { kind: "textarea", path: "assistant.instructions", builtIn: "assistant.default_instructions", label: "Your instructions", desc: "The system message: how the Assistant should talk to you and what it should know about how you work. Leave it empty to use the built-in text." },
    { kind: "number", path: "assistant.context_turns", min: 0, max: 50, step: 1, whole: true, label: "Earlier exchanges sent", desc: "How many of the last exchanges go to the model with each message. 0 sends only the new message." },
    { kind: "number", path: "assistant.num_ctx", min: 512, max: 131072, step: 512, whole: true, label: "Context size", desc: "Tokens the model may use (Ollama num_ctx). It also sets how much text one message may carry." },
    { kind: "number", path: "assistant.temperature", min: 0, max: 2, step: 0.1, label: "Temperature", desc: "Lower answers more steadily, higher more freely. Between 0 and 2." },
    { kind: "bool", path: "assistant.history", label: "Save conversations", desc: "Keep each prompt's conversation with the prompt. You can also switch it off for a single prompt in the Assistant panel." },
  ] },
  { group: "Studio", id: "studio", label: "Prompt Studio", save: true, icon: `<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 16l4.5-4 3.5 3 3-2.5L20 16"/>`, rows: [
    { kind: "bool", path: "studio.link_previews", label: "Link previews", desc: "On a Studio prompt, the Fetch preview button asks the web page of its reference link, once, for its title and picture. It happens only when you press the button: never when you open, save or paste, and never on a timer. The page's server learns the address of this computer; nothing about you or your prompt is sent. Addresses on this computer or your own network are never fetched. Switch it off and the button is gone and nothing is ever requested. Docker can also turn it off with FLOWLYSTACK_LINK_PREVIEW=off." },
  ] },
];
export const GROUPS = [...new Set(SECTIONS.map((s) => s.group))];
/** An unknown section opens General; the address stays as it is. */
export const sectionOf = (id = "") => SECTIONS.find((s) => s.id === id) ?? SECTIONS[0];
