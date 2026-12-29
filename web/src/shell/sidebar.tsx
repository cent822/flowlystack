import { SearchIcon } from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { label as keyLabel } from "@/lib/hotkeys";
import { PAGES, type PageId } from "@/lib/route";
import { useTrashCount } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";
import { useAutoHide, useNarrow } from "./auto-hide";
import { LOGO, LOGO_NAME } from "@/lib/logo";
import { NAV } from "./nav";

// Every row keeps its place in both states: the strip is the open sidebar cut off after the icons. On a touch screen the rows stand
// further apart and each one answers to 44px.
const row = "relative flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left font-[450] text-(--soft) text-[15px] transition-colors duration-120 ease-(--ease) focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[5px]";
const label = "min-w-0 flex-1 overflow-hidden whitespace-nowrap";

type Props = { page: PageId; pinned: boolean; unpin: () => void; signOut: () => void; search: () => void; close: RefObject<() => void> };

export function Sidebar({ page, pinned, unpin, signOut, search, close }: Props) {
  const side = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  const narrow = useNarrow(), trash = useTrashCount(page);
  const { peek, handlers } = useAutoHide({ side, pinned, unpin, menu, closeMenu: () => setMenu(false), close });
  const open = pinned || peek, over = peek || (pinned && narrow);
  const tip = (text: string) => (open ? undefined : text);   // the browser's own tooltip, only while the names are hidden
  const pace = open ? "duration-200" : "duration-120";       // it closes quicker than it opens
  return (
    <>
      {/* the room it takes beside the page: opening over the page moves nothing */}
      <div className={cn("relative z-30 shrink-0 transition-[width] ease-(--ease)", pace, pinned && !narrow ? "w-58" : "w-14")}>
        <aside
          ref={side}
          aria-label="Primary"
          data-state={pinned ? "pinned" : peek ? "peek" : "strip"}
          className={cn(
            "absolute inset-y-0 left-0 flex flex-col overflow-y-auto overflow-x-hidden border-r bg-card px-[9px] pb-2.5 transition-[width,box-shadow] ease-(--ease)",
            pace, open ? "w-58 [scrollbar-width:thin]" : "w-14 [scrollbar-width:none]", over && "shadow-(--sh-lg)",
          )}
          {...handlers}
        >
          <div className="flex h-13 shrink-0 items-center gap-2 overflow-hidden pl-[5px]">
            <svg viewBox="0 0 64 64" className="size-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO }} />
            <svg viewBox="1.4 -23.4 171.5 30.2" className="h-5 w-28 shrink-0" role="img" aria-label="FlowlyStack"><path d={LOGO_NAME} style={{ fill: "var(--logo-ink)" }} /></svg>
          </div>

          <button type="button" className={cn(row, "cursor-pointer hover:bg-(--hover) hover:text-(--text)")} aria-label="Search" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" title={tip(`Go to a page or run an action (${keyLabel("mod+k")})`)} onClick={search}>
            <SearchIcon className="size-4.5 shrink-0" strokeWidth={1.75} />
            <span className={label}>Search</span>
            {open && <Kbd>{keyLabel("mod+k")}</Kbd>}
          </button>

          <nav aria-label="Pages">
            {NAV.map((group) => (
              <div key={group.title} role="group" aria-label={group.title} className="flex flex-col gap-0.5 pointer-coarse:gap-2.5">
                <div className={cn("small h-8 shrink-0 overflow-hidden whitespace-nowrap px-2.5 pt-2.5 transition-opacity duration-120", !open && "opacity-0")} aria-hidden="true">{group.title}</div>
                {group.items.map(({ id, icon }) => {
                  const on = id === page, count = id === "trash" ? trash : 0;
                  return (
                    <a key={id} href={`#/${id}`} title={tip(PAGES[id])} aria-current={on ? "page" : undefined} aria-label={count ? PAGES[id] : undefined} aria-describedby={count ? "trash-count" : undefined} className={cn(row, on ? "bg-(--selected) font-medium text-(--text)" : "hover:bg-(--hover) hover:text-(--text)")}>
                      <svg viewBox="0 0 24 24" className={cn("size-4.5 shrink-0", on && "text-(--mark)")} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} />
                      <span className={label}>{PAGES[id]}</span>
                      {count > 0 && <>
                        {/* a number at the end of the row, or on the corner of the icon while only the icons are shown */}
                        <span data-count aria-hidden="true" className={cn("num grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-full bg-primary px-[5px] font-medium text-[12px] text-primary-foreground leading-none", !open && "absolute -top-1 -right-1 ring-2 ring-card")}>{count > 99 ? "99+" : count}</span>
                        <span id="trash-count" hidden>{count} in trash</span>
                      </>}
                    </a>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="mt-auto shrink-0 pt-2.5">
            <div className="border-t pt-2"><AccountMenu open={menu} onOpenChange={setMenu} tip={tip} signOut={signOut} /></div>
          </div>
        </aside>
      </div>
      <div data-dim className={cn("pointer-events-none fixed inset-0 z-20 bg-(--scrim-soft) transition-opacity ease-(--ease)", pace, over ? "opacity-100" : "opacity-0")} />
    </>
  );
}
