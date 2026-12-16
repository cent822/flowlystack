// Draws the breadcrumb (top bar). The router sets the group and the feature on every page change (setPage); a page adds what is open
// with setTail(route, tail). The group opens a menu of its pages, read from the sidebar, so a new page appears by itself; a group with one
// page is plain text. The feature goes to its main page exactly like the "Back to main page" key (goHome), the other parts are plain links;
// leave.js asks about unsaved edits for all of them. What each page shows: crumbtrail.js.
import { trailOf, short } from "./crumbtrail.js";
import { homeOf, atHome } from "./backhome.js";
import { goHome } from "./hotkeys.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bar = document.getElementById("crumbs");
const CHEV = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
let now = { route: "", group: "", page: null }, drawn = "";

/** The pages of a group: its sidebar links, or the links of the account menu. */
const pagesOf = (group) => [...document.querySelectorAll(group === "Account" ? '#account-menu a.pr-menuitem[href^="#/"]' : `#nav .nav-group[data-group="${group}"] .nav-item`)]
  .map((a) => ({ href: a.getAttribute("href"), label: (a.querySelector(".nav-label") || a.querySelector("span")).textContent.trim(), icon: a.querySelector("svg").outerHTML }));

/** The link to the main page of the feature you are in: goHome asks about unsaved edits itself (leave.js lets it through). Settings has its own rules: a plain link. */
const homeMark = (href) => (homeOf(href) ? " data-home" : "");

function groupHtml(group) {
  const pages = pagesOf(group);
  if (pages.length < 2) return `<span class="grp">${esc(group)}</span>`;
  return `<details class="pr-more grp crumb-menu"><summary class="crumb" aria-haspopup="menu" title="Pages in ${esc(group)}">${esc(group)}${CHEV}</summary>
    <div class="pr-menu pr-morepanel" role="menu" aria-label="Pages in ${esc(group)}">${pages.map((p) =>
      `<a class="pr-menuitem" role="menuitem" href="${esc(p.href)}"${p.href === now.page.href ? ` aria-current="page"${homeMark(p.href)}` : ""}>${p.icon}<span>${esc(p.label)}</span></a>`).join("")}</div></details>`;
}

function draw(tail) {
  const { parts } = trailOf(now.group, now.page, tail);
  const html = groupHtml(now.group) + parts.map((p) => {
    const name = esc(short(p.label)), tip = p.label.length > 24 ? ` title="${esc(p.label)}"` : "";
    const cls = p.feature ? " feat" : "";
    return `<span class="sep${cls}" aria-hidden="true">/</span>` + (p.href ? `<a class="crumb${cls}" href="${esc(p.href)}"${p.feature ? homeMark(p.href) : ""}${tip}>${name}</a>` : `<span class="cur${cls}" aria-current="page"${tip}>${name}</span>`);
  }).join("");
  if (html !== drawn) { drawn = html; bar.innerHTML = html; }
}

/** Router: the page changed. */
export function setPage(route, group, label) { now = { route, group, page: { label, href: "#/" + route } }; draw([]); }
/** A page names what is open in it. Ignored when the user has already moved to another page (a slow answer arriving late). */
export function setTail(route, tail) { if (route === now.route) draw(tail); }

const menu = () => bar.querySelector(".crumb-menu");
bar.addEventListener("click", (e) => {
  const a = e.target.closest("a"); if (!a) return;
  if (menu()) menu().open = false;
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab or window: the browser's own link behaviour
  if (a.hasAttribute("data-home") && !atHome(location.hash)) { e.preventDefault(); goHome(); }   // the same way back as the key: the unsaved question, the last filters and the scroll place
});
// Keys in the group menu: ↓ opens it, ↑ ↓ Home End move, Enter opens the page (a link). Esc and a click outside close it like every menu (editor.js).
bar.addEventListener("keydown", (e) => {
  const m = menu(); if (!m?.contains(e.target) || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation();
  const items = [...m.querySelectorAll(".pr-menuitem")], at = items.indexOf(document.activeElement);
  m.open = true;
  items[e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : at < 0 ? (e.key === "ArrowUp" ? items.length - 1 : 0) : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
});
bar.addEventListener("focusout", (e) => { const m = menu(); if (m?.open && e.relatedTarget && !m.contains(e.relatedTarget)) m.open = false; });   // Tab past the last page
