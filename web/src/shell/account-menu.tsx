import { useQuery } from "@tanstack/react-query";
import { ChevronUpIcon, LogOutIcon, MoonIcon, SettingsIcon, SparklesIcon, SunIcon, UserRoundIcon } from "lucide-react";
import { Menu, MenuItem, MenuLinkItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { useUpdate } from "@/lib/notices";
import { badge, tells } from "@/lib/notices-rules";
import { useSession } from "@/lib/session";
import { setMode, useDark } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; tip: (text: string) => string | undefined; signOut: () => void };

/** The button at the bottom of the sidebar. With login turned off there is no name and no Sign out. */
export function AccountMenu({ open, onOpenChange, tip, signOut }: Props) {
  const me = useSession().data!, who = me.enabled ? me.username : "";
  const about = useQuery({ queryKey: ["about"], queryFn: () => api<{ name: string; version: string }>("about"), staleTime: Infinity }).data;
  const update = useUpdate().data, news = tells(update) ? badge(update) : undefined;   // the same answer as the toast: one call per app load
  const dark = useDark(), title = who ? `${who}: account and settings` : "Account and settings";
  return (
    <Menu open={open} onOpenChange={onOpenChange} modal={false}>
      <MenuTrigger
        aria-label={title}
        title={tip(title)}
        className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg pr-2.5 pl-1 text-left font-[450] text-(--soft) text-[15px] transition-colors duration-120 ease-(--ease) hover:bg-(--hover) hover:text-(--text) focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:bg-(--hover) aria-expanded:text-(--text)"
      >
        <Avatar name={who} version={me.avatar} className="size-7.5 text-sm" />
        <span className="min-w-0 flex-1 truncate">{who || "Account"}</span>
        <ChevronUpIcon className="size-4 min-w-0" strokeWidth={1.75} />
      </MenuTrigger>
      <MenuPopup side="top" align="start" sideOffset={6} className="w-max min-w-55! max-w-80">
        {who && (
          <>
            <div className="flex items-center gap-2 px-2.5 py-1.5">
              <Avatar name={who} version={me.avatar} className="size-6.5 text-[13px]" />
              <p className="hint min-w-0 [overflow-wrap:anywhere]">Signed in as <b className="font-semibold text-(--text)">{who}</b></p>
            </div>
            <MenuSeparator />
          </>
        )}
        <MenuLinkItem href="#/settings" className={item}><SettingsIcon />Settings</MenuLinkItem>
        <MenuLinkItem href="#/whatsnew" className={item}><SparklesIcon />What's new</MenuLinkItem>
        <MenuItem className={item} onClick={() => setMode(dark ? "light" : "dark")}>{dark ? <SunIcon /> : <MoonIcon />}{dark ? "Switch to day mode" : "Switch to night mode"}</MenuItem>
        {who && <MenuItem className={item} onClick={signOut}><LogOutIcon />Sign out</MenuItem>}
        {about?.version && about.version !== "unknown" && (
          <>
            <MenuSeparator />
            <MenuLinkItem href="#/settings/about" title={news?.title ?? "About this version"} className={cn(item, "text-(--soft) text-xs sm:text-xs")}>{about.name} v{about.version}{news && <> · <span data-update-badge="" className="text-(--link)">{news.text}</span></>}</MenuLinkItem>
          </>
        )}
      </MenuPopup>
    </Menu>
  );
}
const item = "cursor-pointer gap-2.5 px-2.5 [&>svg]:mx-0 [&>svg]:text-(--soft)";

/** The owner's picture, or the first letter of the name; a person when nobody has to log in. */
export function Avatar({ name, version, className }: { name: string; version?: number | null; className: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full bg-(--selected) font-medium text-(--text) leading-none", className)} aria-hidden="true">
      {version ? <img src={`/api/profile/avatar?v=${version}`} alt="" draggable={false} className="size-full object-cover" /> : name ? ([...name.trim()][0] ?? "?").toUpperCase() : <UserRoundIcon className="size-4" strokeWidth={1.75} />}
    </span>
  );
}
