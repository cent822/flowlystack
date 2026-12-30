// Keyboard shortcuts: the one place that knows which keys do what. A shortcut is stored as "mod+shift+d" (../backend/settings.py): `mod` is
// Cmd on a Mac and Ctrl elsewhere, Shift and Alt (Option) are optional, and the key is a letter, a digit or Enter. The keys come from Settings,
// read once when the app starts; until then, or when that fails, the defaults apply. ⌘K is fixed and lives in shell/palette.tsx.
//
// A page only marks its parts: data-search on its search field, data-hotkey="new" on the button that the New prompt key presses.
import { useSyncExternalStore } from "react";
import { api } from "./api";
import { goHome } from "./backhome";

const DEFAULTS = {
  save: "mod+s", studioquick: "mod+enter", details: "mod+shift+d", assistant: "mod+shift+a", search: "mod+shift+s", note: "mod+shift+e", new: "mod+alt+n", tags: "mod+alt+t",
  lsadd: "mod+alt+p", lsref: "mod+alt+r", lsnote: "mod+alt+s", lsframe: "mod+alt+f", lstidy: "mod+alt+l", paneldone: "mod+alt+o", lsdone: "mod+enter", lscopy: "mod+shift+c",
  cofocus: "mod+alt+k", cosend: "mod+alt+e", conewchat: "mod+alt+h", cosources: "mod+alt+g", codocs: "mod+alt+d", back: "mod+shift+b",
};
export type Hotkey = keyof typeof DEFAULTS;
/** Two actions that may use the same keys, because they never work on the same screen (SHARED_HOTKEYS in ../backend/settings.py). */
const SHARED = [["studioquick", "lsdone"]];
export const mayShare = (a: string, b: string) => SHARED.some((pair) => pair.includes(a) && pair.includes(b) && a !== b);
export const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

let keys: Record<Hotkey, string> = DEFAULTS;
const listeners = new Set<() => void>();
export async function loadHotkeys() {
  try { keys = { ...DEFAULTS, ...(await api<{ sections: { hotkeys: Partial<typeof DEFAULTS> } }>("settings")).sections.hotkeys }; } catch { return; }   // the defaults stay
  listeners.forEach((f) => f());
}
/** The shortcut as people read it, for a badge or a tooltip. It follows the keys from Settings. */
export const useHotkeyLabel = (name: Hotkey) => label(useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => keys[name]));

/** The shortcut a key press is, as it is stored, or null. It looks at the place of the key (`code`), so Shift, Option or another keyboard layout changes nothing. */
export function comboOf(e: KeyboardEvent) {
  const m = /^(?:Key([A-Z])|Digit(\d)|(?:Numpad)?(Enter))$/.exec(e.code);
  const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return m && mod ? "mod+" + (e.shiftKey ? "shift+" : "") + (e.altKey ? "alt+" : "") + (m[1] ?? m[2] ?? m[3]).toLowerCase() : null;
}
export const matches = (e: KeyboardEvent, name: Hotkey) => comboOf(e) === keys[name];

/** "mod+shift+d" is ⌘⇧D on a Mac and Ctrl+Shift+D elsewhere. */
export function label(combo: string) {
  const parts = combo.split("+"), raw = parts.pop()!, shift = parts.includes("shift"), alt = parts.includes("alt");
  const key = raw === "enter" ? (isMac ? "↵" : "Enter") : raw.toUpperCase();
  return isMac ? `⌘${shift ? "⇧" : ""}${alt ? "⌥" : ""}${key}` : `Ctrl+${shift ? "Shift+" : ""}${alt ? "Alt+" : ""}${key}`;
}

/** A dialog, a question or ⌘K is on screen (not one that is just fading out): the shortcuts wait. A popover is not one: it counts as a menu. */
export const dialogOpen = () => !!document.querySelector(":is([role=dialog],[role=alertdialog])[data-open]:not([data-slot=popover-popup],[data-side-sheet])");
export const menuOpen = () => !!document.querySelector("[role=menu][data-open],[data-slot=popover-popup][data-open]");
const visible = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)].find((el) => el.getClientRects().length && !el.matches(":disabled,[aria-disabled=true]"));

/** The Tags key: on a list it opens and closes the Tags panel (data-tags-menu); on a page that edits one prompt the cursor goes to the end of
 *  its tags (data-tags). False when the page has neither. */
export function focusTags() {
  const field = visible<HTMLInputElement>("input[data-tags]");
  if (field) { field.focus(); field.setSelectionRange(field.value.length, field.value.length); return true; }
  const button = visible("[data-tags-menu]");
  button?.click();
  return !!button;
}

const BUTTONS: Hotkey[] = ["save", "note", "details", "assistant", "new", "paneldone", "lsdone", "lscopy"];   // each presses the visible button that carries its name
addEventListener("keydown", (e) => {
  if (e.defaultPrevented || dialogOpen()) return;
  if (matches(e, "back")) {
    e.preventDefault();   // on a main page too, so the browser's own use of the key (Chrome's bookmarks bar) never fires here
    goHome();
  } else if (matches(e, "tags")) {
    if (focusTags()) e.preventDefault();
  } else if (matches(e, "search")) {
    const field = visible<HTMLInputElement>("input[data-search]");
    if (!field) return;
    e.preventDefault();
    field.focus();
    field.select();
  } else {
    const name = BUTTONS.find((n) => matches(e, n)), button = name && visible(`[data-hotkey="${name}"]`);
    if (!button) return;
    e.preventDefault();
    button.click();
  }
});

// Esc lets go of the focused field or button. A dialog, ⌘K or a menu owns Esc while it is open; this looks before they close themselves.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || dialogOpen() || menuOpen()) return;
  const at = document.activeElement;
  if (at instanceof HTMLElement && at !== document.body) at.blur();
}, true);
