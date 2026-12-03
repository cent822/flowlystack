// "Back to main page" (Settings > Keyboard, default Cmd+Shift+B): which feature a page belongs to and that feature's main page.
// Pure functions, no DOM, so scripts/check_backhome.mjs can test them. The key itself is wired in hotkeys.js. Browser Back (Cmd+[) stays
// the way to the previous page; this key always goes to the feature's main page, from any depth.
export const FEATURES = ["dashboard", "prompts", "studio", "collections", "linkshell", "gallery", "lattice", "trash"];

/** "#/studio/ps-1a2b" -> "#/studio"; null for a page that belongs to no feature (Settings, What's new, an unknown hash). */
export function homeOf(hash) {
  const m = /^#\/([a-z]+)(?=[/?]|$)/.exec(hash || "");
  return m && FEATURES.includes(m[1]) ? "#/" + m[1] : null;
}

/** True on a feature's main page itself (filters and search in the query string still count as the main page). */
export const atHome = (hash) => /^#\/[a-z]+\/?(\?.*)?$/.test(hash || "");
