// "Back to main page": the feature a page belongs to and its main page, from any depth and never one level up. The key (hotkeys.ts) and
// the page name in the breadcrumb both get their address here, so a list can later come back with its filters in one place.
import { handedFrom } from "./handoff";
import { go, mayLeave, previousAddress } from "./leave";
import { PAGES, pageOf } from "./route";

const NO_FEATURE = ["settings", "whatsnew"];

const lists: Record<string, string> = {};
/** A list says which search, filters and page it has, so that Back and the key return to them. */
export const rememberList = (address: string) => { lists[address.split("?")[0]] = address; };

/** "#/studio/ps-1a2b" gives "#/studio"; null for a page of no feature: Settings, What's new, an unknown address. */
export function homeOf(hash: string) {
  const name = /^#\/([a-z]+)(?=[/?]|$)/.exec(hash)?.[1] ?? "";
  return Object.hasOwn(PAGES, name) && !NO_FEATURE.includes(name) ? lists["#/" + name] ?? "#/" + name : null;
}
/** True on a main page itself; search and filters in the address still count as the main page. */
export const atHome = (hash: string) => /^#\/[a-z]+\/?(\?.*)?$/.test(hash);

let before = "";   // the last address outside Settings: where Back goes from there. Empty after a fresh start
addEventListener("hashchange", (e) => {
  const from = new URL(e.oldURL).hash;
  if (pageOf(from) !== "settings") before = from;
});

/** The address Settings was opened from, with its query; "" after a fresh start. Settings' own Back goes there. */
export const settingsFrom = () => before;

/** What the key does. From Settings: the main page of the feature you came from, else the Dashboard. */
export function goHome() {
  const here = location.hash;
  if (pageOf(here) === "settings") { go(homeOf(before) ?? "#/dashboard"); return; }
  const sender = handedFrom(here);   // a text handed over from a chat: Back returns to that thread
  const home = sender ?? homeOf(here);
  if (home && !atHome(here)) back(home);
}
/** Goes to a list; when it is the entry before this one, as the browser's Back would, so that Back does not lead here again. */
async function back(to: string) {
  if (!(await mayLeave(to))) return;
  if (previousAddress() === to) history.back(); else location.hash = to;
}
