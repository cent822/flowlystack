// ⌘K: go to a page or run an action by its name. Not a search in prompts; the pages have their own.
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { BotIcon, BoxesIcon, FileTextIcon, InfoIcon, LogOutIcon, MoonIcon, PanelLeftIcon, PlusIcon, SearchIcon, SettingsIcon, SparklesIcon, SunIcon, TagIcon, WrenchIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Command, CommandDialog, CommandDialogPopup, CommandEmpty, CommandFooter, CommandInput, CommandItem, CommandList, CommandPanel } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { chooseAgent, shortName, type Source, useAgents } from "@/lib/agent";
import { dialogOpen, focusTags } from "@/lib/hotkeys";
import { mayLeave } from "@/lib/leave";
import { type Findable, rank } from "@/lib/rank";
import { PAGES } from "@/lib/route";
import { newChat } from "@/pages/collections/chat/store";
import { rebuildGallery } from "@/pages/gallery/data";
import { currentSource, remember, slideHref, slideIds, slideTitles } from "@/pages/gallery/mode";
import { listed, hrefOf } from "@/pages/collections/data";
import { hrefOf as projectHref, listed as projects } from "@/pages/linkshell/data";
import { SAMPLES, type SamplesState, askAddSamples, askRemoveSamples, hasSamples } from "@/lib/samples";
import { useSession } from "@/lib/session";
import { setMode, useDark } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { NAV } from "./nav";

/** `to` is the page an entry opens: unsaved edits are asked about first. `run` is what it does, after that page when it has both. */
type Entry = Findable & { kind: "Page" | "Action"; icon: ReactNode } & ({ to: string; run?: () => void } | { run: () => void; to?: undefined });

const pages: Entry[] = NAV.flatMap(({ title, items }) => items.map(({ id, icon, keywords }): Entry => ({
  label: PAGES[id], where: title, keywords, kind: "Page", to: `#/${id}`,
  icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} />,
})));
const link = (label: string, where: string, to: string, keywords: string, icon: ReactNode = <SettingsIcon />): Entry => ({ label, where, to, keywords, icon, kind: "Action" });

type Doing = { pinned: boolean; setPinned: (pinned: boolean) => void; signOut: () => void };
/** The sample action that fits: none while the server has not said which. */
const sample = (s: SamplesState | undefined, add: () => void, remove: () => void): Entry[] => (!s ? [] : hasSamples(s)
  ? [{ label: "Remove sample content", where: "Settings", keywords: "example demo sample delete clean", kind: "Action", icon: <BoxesIcon />, run: remove }]
  : [{ label: "Add sample content", where: "Settings", keywords: "example demo sample try", kind: "Action", icon: <BoxesIcon />, run: add }]);
/** One entry for each agent that is not shown, when there are two or more. */
const agents = (offered: Source[], shown?: string): Entry[] => (offered.length < 2 ? [] : offered.filter((s) => s.id !== shown).map((s) => ({
  label: `Show ${shortName(s)} on the Dashboard`, where: "Dashboard", keywords: "agent source switch " + s.id, kind: "Action", icon: <BotIcon />,
  to: "#/dashboard", run: () => chooseAgent(s.id),
})));
/** Waits until that list is on screen (it may still be loading), then does `act`. */
const when = (selector: string, act: () => void, tries = 120) => requestAnimationFrame(() => { if (document.querySelector(selector)) act(); else if (tries) when(selector, act, tries - 1); });
/** What the Tags key does, once the page's own Tags button is there. */
const tags = (page: "prompts" | "studio") => when(`[data-tags-menu="${page}"]`, focusTags);
/** On the list itself Tags keeps the filters that are set. */
const libraryTags = (): Entry => ({ label: "Tags", where: "Prompt Library", keywords: "tag tags add edit filter label library", kind: "Action", icon: <TagIcon />, run: () => tags("prompts"),
    ...(/^#\/prompts(\?|$)/.test(location.hash) ? {} : { to: "#/prompts" }) }) as Entry;
const onStudio = () => /^#\/studio(\?|$)/.test(location.hash);
const onStudioPrompt = () => /^#\/studio\/ps-/.test(location.hash);
const studioTags = (): Entry => ({ label: "Tags", where: "Prompt Studio", keywords: "tag tags add edit filter label studio", kind: "Action", icon: <TagIcon />, run: () => tags("studio"), ...(onStudio() ? {} : { to: "#/studio" }) }) as Entry;
const focusSearch = () => when('input[data-search="studio"]', () => { const i = document.querySelector<HTMLInputElement>('input[data-search="studio"]')!; i.focus(); i.select(); });
const studioActions = (): Entry[] => [
  { label: "Ask the assistant", where: "Prompt Studio", keywords: "assistant ai model ollama chat improve refine", kind: "Action", icon: <BotIcon />,
    ...(onStudioPrompt() ? { run: () => setTimeout(() => dispatchEvent(new Event("studio-assistant")), 80) } : { to: "#/studio" }) } as Entry,
  link("New prompt", "Prompt Studio", "#/studio/new", "create write add studio", <PlusIcon />),
  { label: "Find a Studio prompt", where: "Prompt Studio", keywords: "search studio reusable", kind: "Action", icon: <SearchIcon />, run: focusSearch, ...(onStudio() ? {} : { to: "#/studio" }) } as Entry,
  { label: "Notes & pictures", where: "Prompt Studio", keywords: "note notes pictures images picture link reference cover photo", kind: "Action", icon: <SearchIcon />,
    ...(onStudioPrompt() ? { run: () => setTimeout(() => dispatchEvent(new Event("studio-notes")), 80) } : { to: "#/studio" }) } as Entry,
  { label: "Edit prompt properties", where: "Prompt Studio", keywords: "properties metadata purpose target use when example documentation note details header", kind: "Action", icon: <SearchIcon />,
    ...(onStudioPrompt() ? { run: () => setTimeout(() => dispatchEvent(new Event("studio-properties")), 80) } : { to: "#/studio" }) } as Entry,   // after the palette has gone
];
/** The slides of the mode you are in (the address says, else the remembered choice), a way to the other mode, and a new snapshot on request. */
const galleryEntries = (client: QueryClient): Entry[] => {
  const source = currentSource(), titles = slideTitles(source), other = source === "documents" ? "prompts" : "documents";
  return [
    ...Object.entries(titles).map(([id, title]) => link(`Gallery: ${title}`, "Gallery", slideHref(source, id), "knowledge patterns charts insights dashboard " + id, <SearchIcon />)),
    // the switch: goes to the other mode's first slide and remembers the choice (the segment on the page does the same)
    { label: other === "documents" ? "Gallery: Documents" : "Gallery: Prompts", where: "Gallery", keywords: "knowledge switch " + (other === "documents" ? "collections documents files" : "library prompts"), kind: "Action", icon: <SearchIcon />,
      to: slideHref(other, slideIds(other)[0]), run: () => remember(other) },
    { label: "Refresh Gallery", where: "Gallery", keywords: "knowledge rebuild map charts", kind: "Action", icon: <SearchIcon />, run: async () => {
      try { await rebuildGallery(source); toast({ message: "Rebuilding the Gallery.", kind: "info" }); client.invalidateQueries({ queryKey: ["gallery"] }); } catch { toast({ message: "The Gallery could not be rebuilt.", kind: "failed" }); }
    } },
  ];
};
const newCollection = () => when('[data-new-collection]', () => document.querySelector<HTMLElement>("[data-new-collection]")!.click());
/** The collections by name, as the list last had them; My prompts last. */
const collectionEntries = (): Entry[] => [
  { label: "New collection", where: "Collections", keywords: "knowledge create documents rag", kind: "Action", icon: <PlusIcon />, to: "#/collections", run: newCollection },
  link("Set up the embedding model", "Collections", "#/settings/knowledge", "knowledge embedding model ollama pull index"),
  ...listed.filter((c) => !c.builtin).map((c) => link(c.name, "Collection", hrefOf(c.id), "open knowledge documents " + c.tags.join(" "), <SearchIcon />)),
  ...listed.filter((c) => c.builtin).map((c) => link(c.name, "Collection", hrefOf(c.id), "open knowledge library studio prompts", <SearchIcon />)),
];
const newProject = () => when("[data-new-project]", () => document.querySelector<HTMLElement>("[data-new-project]")!.click());
/** The Linkshell projects by name, as the list last had them. */
const linkshellEntries = (): Entry[] => [
  { label: "New Linkshell project", where: "Linkshell", keywords: "new create plan canvas project", kind: "Action", icon: <PlusIcon />, to: "#/linkshell", run: newProject },
  ...projects.map((p) => link(p.name, "Linkshell project", projectHref(p.id), "open canvas plan " + p.tags.join(" "), <SearchIcon />)),
];
/** Presses the page's own button, found by its mark, so the palette holds no second copy of what the button does (a locked plan, a refused edit, the toast words). A turned-off button does nothing. */
const press = (selector: string) => () => document.querySelector<HTMLElement>(selector)?.click();
/** On a project's page (its canvas, Follow or Outline): the other two views and, on the canvas, Add prompt block, Fit, Tidy up and Project settings (L9-R17). */
const openProject = (): Entry[] => {
  const m = /^#\/linkshell\/([^/?]+)(?:\/(follow|outline))?(?=[?]|$)/.exec(location.hash);
  if (!m) return [];
  const [, id, now = "canvas"] = m;
  return [
    ...([["canvas", "Go to Canvas", ""], ["follow", "Go to Follow", "/follow"], ["outline", "Go to Outline", "/outline"]] as const).filter(([v]) => v !== now)
      .map(([, label, tail]) => link(label, "Linkshell", `#/linkshell/${id}${tail}`, "follow outline list steps walk canvas view", <SearchIcon />)),
    ...(now === "canvas" ? [
      { label: "Add prompt block", where: "Linkshell canvas", keywords: "new step block canvas", kind: "Action", icon: <PlusIcon />, run: press('[data-add="prompt"]') },
      { label: "Fit canvas to screen", where: "Linkshell canvas", keywords: "zoom fit view", kind: "Action", icon: <SearchIcon />, run: press("[data-fit]") },
      { label: "Tidy up canvas", where: "Linkshell canvas", keywords: "arrange layout organise align", kind: "Action", icon: <SearchIcon />, run: press("[data-tidy]") },
      { label: "Project settings", where: "Linkshell canvas", keywords: "properties metadata default agent rename project", kind: "Action", icon: <SettingsIcon />, run: press("[data-project-settings]") },
    ] satisfies Entry[] : []),
  ];
};
/** On a collection's page. */
const openCollection = (): Entry[] => {
  const id = /^#\/collections\/([^/?]+)/.exec(location.hash)?.[1];
  if (!id) return [];
  const chat = `#/collections/${id}/chat`;
  return [
    { label: "New chat", where: "Collection", keywords: "conversation ask question start fresh", kind: "Action", icon: <PlusIcon />, run: () => newChat(decodeURIComponent(id)), ...(location.hash.startsWith(chat) ? {} : { to: chat }) } as Entry,
    link("Open Documents", "Collection", `#/collections/${id}/documents`, "files upload add documents tab", <FileTextIcon />),
  ];
};
/** Every entry in its fixed order. The actions of a page arrive with that page. */
const entries = ({ pinned, setPinned, signOut }: Doing, login: boolean, dark: boolean, samples: Entry[], others: Entry[]): Entry[] => [
  ...pages,
  libraryTags(),
  studioTags(),
  ...(login ? [{ label: "Sign out", where: "Account", keywords: "log out logout", kind: "Action", icon: <LogOutIcon />, run: signOut } satisfies Entry] : []),
  ...samples,
  { label: `Switch to ${dark ? "day" : "night"} mode`, where: "Settings", keywords: "theme dark light appearance day night", kind: "Action", icon: dark ? <SunIcon /> : <MoonIcon />, run: () => setMode(dark ? "light" : "dark") },
  link("Settings", "Account", "#/settings", "preferences options configure account"),
  link("Studio Assistant settings", "Settings", "#/settings/assistant", "assistant model ollama instructions temperature history"),
  link("Knowledge settings", "Settings", "#/settings/knowledge", "knowledge embedding model collections index passages rag"),
  link("Keyboard shortcuts", "Settings", "#/settings/keyboard", "hotkeys keys shortcut keyboard bindings"),
  link("MCP settings", "Settings", "#/settings/mcp", "mcp agent agents token tokens claude code desktop cursor connect tools model context protocol"),
  link("Connection settings", "Settings", "#/settings/connections", "ollama address url server connections lm studio llama.cpp vllm jan localai openai compatible endpoint hugging face runtime"),
  link("What's new", "Account", "#/whatsnew", "release notes changelog version updates news", <SparklesIcon />),
  link("About FlowlyStack", "Settings", "#/settings/about", "version about credits licence", <InfoIcon />),
  link("Capture setup", "Prompt Library", "#/prompts?setup=1", "hook import sync codex open webui capture", <WrenchIcon />),
  ...studioActions(),
  ...openCollection(),
  ...openProject(),
  ...collectionEntries(),
  ...linkshellEntries(),
  { label: pinned ? "Unpin sidebar (auto-hide)" : "Pin sidebar open", where: "", keywords: "navigation menu toggle", kind: "Action", icon: <PanelLeftIcon />, run: () => setPinned(!pinned) },
  ...others,
];

/** `chosen` runs after a choice, also when the unsaved question was cancelled (`left` is false then). */
type Props = Doing & { open: boolean; setOpen: (open: boolean) => void; chosen: (how: { mouse: boolean; left: boolean }) => void };

export function Palette({ open, setOpen, chosen, ...doing }: Props) {
  const was = useRef({ open: false, times: 0, focus: null as Element | null, picked: false }).current;
  useEffect(() => {   // on every system both keys work, also while typing. A question on screen is answered first
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (open) setOpen(false); else if (!dialogOpen()) setOpen(true);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, setOpen]);
  if (open && !was.open) Object.assign(was, { times: was.times + 1, focus: document.activeElement, picked: false });   // before the search field takes the focus
  was.open = open;
  const back = () => (was.focus instanceof HTMLElement && was.focus !== document.body && was.focus.isConnected ? was.focus : null);

  const choose = async (c: Entry, mouse: boolean) => {
    if (!open) return;   // it is already fading out
    was.picked = true;
    flushSync(() => setOpen(false));
    // The focus goes back first, so a question that follows returns it to the right place. Not into the sidebar: that would hold it open
    const to = back();
    if (to && !to.closest("aside")) to.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
    const left = !c.to || await mayLeave(c.to);
    if (left) { if (c.to) location.hash = c.to; c.run?.(); }
    chosen({ mouse, left });
  };
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandDialogPopup aria-label="Command palette" finalFocus={() => (was.picked ? false : back() ?? true)}>
        <Body key={was.times} doing={doing} choose={choose} />
      </CommandDialogPopup>
    </CommandDialog>
  );
}

const keys = "flex items-center gap-1 [&>kbd]:bg-(--card)";
/** New each time ⌘K opens: an empty field, and names that fit the state of the app. */
function Body({ doing, choose }: { doing: Doing; choose: (c: Entry, mouse: boolean) => void }) {
  const login = useSession().data!.enabled, dark = useDark(), client = useQueryClient(), { agent, offered } = useAgents();
  const [all] = useState(() => entries(doing, login, dark, sample(client.getQueryData(SAMPLES), () => askAddSamples(client), () => askRemoveSamples(client)), [...agents(offered, agent), ...galleryEntries(client)])), [text, setText] = useState("");
  return (
    <Command items={rank(all, text)} mode="none" value={text} onValueChange={(v, { reason }) => { if (reason !== "item-press") setText(v); }} itemToStringValue={(c) => (c as Entry).label}>
      <CommandInput
        aria-label="Go to a page or run an action"
        placeholder="Go to a page or run an action…"
        spellCheck={false}
        onKeyDown={(e) => {
          if (e.key === "Tab") e.preventDefault();   // typing and the arrows work only here
          // Home and End move the text cursor, not the choice. While an input method is at work its keys are its own
          if (e.key === "Home" || e.key === "End" || e.nativeEvent.isComposing || e.keyCode === 229) e.preventBaseUIHandler();
        }}
      />
      <CommandPanel>
        <CommandEmpty>{`Nothing matches “${text.trim()}”.`}</CommandEmpty>
        <CommandList>
          {(c: Entry) => (
            <CommandItem key={c.label + c.where} value={c} onClick={(e) => choose(c, e.detail > 0)} className="min-h-8 cursor-pointer gap-2.5 px-2.5 font-medium data-highlighted:bg-(--selected) pointer-coarse:min-h-11 sm:min-h-8 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-(--soft)">
              {c.icon}
              <span className="truncate">{c.label}</span>
              {c.where && <span className="small truncate">{c.where}</span>}
              <span className="small ms-auto shrink-0">{c.kind}</span>
            </CommandItem>
          )}
        </CommandList>
      </CommandPanel>
      {/* relative: above the tint that CossUI lays over the whole window, or the words look washed out */}
      <CommandFooter className="relative justify-start gap-4 px-4 py-2.5 font-medium">
        <span className={keys}><Kbd>↑</Kbd><Kbd>↓</Kbd> move</span>
        <span className={keys}><Kbd>↵</Kbd> open</span>
        <span className={keys}><Kbd>esc</Kbd> close</span>
      </CommandFooter>
    </Command>
  );
}
