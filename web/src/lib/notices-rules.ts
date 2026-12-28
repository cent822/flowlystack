// The rules of the notices after login, with no React in them (node checks them: tests/notices-pure.mjs): the words, the two commands (fixed
// strings in the page, never taken from the answer), when the badge, the window and the toast show, and which comes first (repair L10-R4).

/** What GET /api/update answers. */
export type Update = { enabled: boolean; current: string; latest: string; newer: boolean; url?: string; in_docker: boolean; dismissed: boolean };
/** What GET /api/about/whatsnew answers: the notes not shown yet, newest first (empty when off, on a new install or when nothing is new). */
export type Pending = { enabled: boolean; version: string; releases: { version: string; date: string; intro: string; sections: { title: string; items: string[] }[] }[] };

const DOCKER = ["docker compose pull", "docker compose up -d"];
const SOURCE = ["git pull", "./run.sh"];

/** Anything but an answer that says enabled and newer is silent: no badge, no toast, no message. */
export const tells = (u: Update | undefined): u is Update => !!u && u.enabled === true && u.newer === true && !!u.latest;
/** The toast shows once per version: the server remembers it (`dismissed`). The badge does not look at that. */
export const toastDue = (u: Update | undefined) => tells(u) && !u.dismissed;
/** The window shows when the server has notes for it. */
export const windowDue = (d: Pending | undefined) => !!d && d.enabled === true && d.releases.length > 0;

/** The version line of the account menu: "FlowlyStack v0.2.3" followed by this. */
export const badge = (u: Update) => ({ text: `v${u.latest} available`, title: `FlowlyStack v${u.latest} is available` });

export function toastWords(u: Update) {
  return {
    message: `Update available: FlowlyStack ${u.latest} (you have ${u.current}).`,
    hint: u.in_docker ? "In a terminal, in your install folder, run" : "In a terminal, in the FlowlyStack folder, run",
    lines: u.in_docker ? DOCKER : SOURCE,
    action: "What's new",
    ms: 30000,
  };
}

export const windowTitle = (d: Pending) => `What's new in FlowlyStack ${d.releases[0].version}`;

/** Where the two notices stand. The window comes first; the toast starts, and is marked as told, only when it really appears: after the
 *  window has gone, and not while another dialog is open (repair L10-R4). */
export type Stage = {
  /** Both answers are in (or failed: those count as nothing to show). */
  ready: boolean;
  window: boolean; windowShown: boolean; windowGone: boolean;
  toast: boolean; toastShown: boolean;
  dialogOpen: boolean;
};
export function next(s: Stage): "wait" | "window" | "toast" | "done" {
  if (!s.ready) return "wait";
  if (s.window && !s.windowShown) return "window";
  if (s.windowShown && !s.windowGone) return "wait";
  if (s.toast && !s.toastShown) return s.dialogOpen ? "wait" : "toast";
  return "done";
}
/** The watcher of open dialogs runs only while something can still wait for it; after "done" it is off for the rest of the session (repair L10-R5). */
export const watching = (act: ReturnType<typeof next>) => act !== "done";
