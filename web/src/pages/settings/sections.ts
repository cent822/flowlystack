// What Settings holds: ten sections in three groups, with today's names, icons and words (../frontend/js/settings.js). A section that is
// not rebuilt yet has no rows here; the page says so.
import type { Hotkey } from "@/lib/hotkeys";
import type { AccountKind } from "./account";

export type Row =
  | { kind: "theme" | "samples" | "version"; id: string; label: string; desc: string }
  | { kind: "note"; id: string; label: string; desc: string }
  | { kind: "account"; id: AccountKind; label: string; desc: string }
  | { kind: "bool"; path: string; label: string; desc: string }
  | { kind: "hotkey"; path: `hotkeys.${Hotkey}`; group: string; label: string; desc: string };

/** `save`: the section has a Save bar; `backend`: the settings section it saves to, when that is not its id; `rows`: undefined while not rebuilt. */
export type Section = { group: string; id: string; label: string; icon: string; save?: boolean; backend?: string; rows?: Row[] };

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
  { group: "Services", id: "connections", label: "Connections", icon: `<path d="M9.5 14.5l5-5M8 16.5a3.5 3.5 0 0 1 0-5l2-2a3.5 3.5 0 0 1 5 0M16 7.5a3.5 3.5 0 0 1 0 5l-2 2a3.5 3.5 0 0 1-5 0"/>` },
  { group: "Services", id: "mcp", label: "MCP", icon: `<path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0zM12 17v4"/>` },
  { group: "Studio", id: "knowledge", label: "Knowledge", icon: `<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z"/>` },
  { group: "Studio", id: "assistant", label: "Assistant", icon: `<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>` },
  { group: "Studio", id: "studio", label: "Prompt Studio", save: true, icon: `<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 16l4.5-4 3.5 3 3-2.5L20 16"/>`, rows: [
    { kind: "bool", path: "studio.link_previews", label: "Link previews", desc: "On a Studio prompt, the Fetch preview button asks the web page of its reference link, once, for its title and picture. It happens only when you press the button: never when you open, save or paste, and never on a timer. The page's server learns the address of this computer; nothing about you or your prompt is sent. Addresses on this computer or your own network are never fetched. Switch it off and the button is gone and nothing is ever requested. Docker can also turn it off with FLOWLYSTACK_LINK_PREVIEW=off." },
  ] },
];
export const GROUPS = [...new Set(SECTIONS.map((s) => s.group))];
/** An unknown section opens General; the address stays as it is. */
export const sectionOf = (id = "") => SECTIONS.find((s) => s.id === id) ?? SECTIONS[0];
