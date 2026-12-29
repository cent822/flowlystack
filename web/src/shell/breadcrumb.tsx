import { ChevronDownIcon, SettingsIcon, SparklesIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Menu, MenuLinkItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { homeOf } from "@/lib/backhome";
import { short, trailOf, useShownTail } from "@/lib/crumbs";
import { PAGES, type PageId, useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";
import { NAV } from "./nav";

type Group = { title: string; items: { id: PageId; icon: ReactNode }[] };
const GROUPS: Group[] = [
  ...NAV.map(({ title, items }) => ({ title, items: items.map(({ id, icon }) => ({ id, icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} /> })) })),
  { title: "Account", items: [{ id: "settings", icon: <SettingsIcon strokeWidth={1.75} /> }, { id: "whatsnew", icon: <SparklesIcon strokeWidth={1.75} /> }] },   // the pages of the account menu
];
// On a touch screen each part answers to 44px, although it looks the same
const part = "relative rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3";

/** Group / page / what is open. The group opens a menu of its pages; a group with one page is plain text. The last part is where you are. */
export function Breadcrumb() {
  const { page } = useAddress(), tail = useShownTail();
  const group = GROUPS.find((g) => g.items.some((i) => i.id === page))!;
  return (
    <nav aria-label="Breadcrumb" className={cn("flex flex-1 items-center gap-2 whitespace-nowrap font-medium text-(--soft) text-sm", page === "dashboard" ? "min-w-max" : "min-w-0")}>   {/* the Dashboard: the agent button gives way, not this */}
      <div className="flex shrink-0 items-center gap-2 max-[481px]:hidden">
        {group.items.length > 1 ? <GroupMenu group={group} page={page} /> : <span>{group.title}</span>}
        <Slash />
      </div>
      {trailOf({ label: PAGES[page], href: homeOf(`#/${page}`) ?? `#/${page}` }, tail).map(({ label, href }, i) => {
        const tip = label.length > 24 ? label : undefined, text = <span className="block truncate">{short(label)}</span>;
        const fit = i ? "min-w-0" : "shrink-0";   // the page name is never shortened, the open item before the ones above it
        return (
          <div key={i} className={cn("flex items-center gap-2", fit, i > 0 && !href && "min-w-13 shrink-[20]")}>
            {i > 0 && <Slash />}
            {href
              ? <a href={href} title={tip} className={cn(part, fit, "hover:text-(--text) hover:underline")}>{text}</a>
              : <span aria-current="page" title={tip} className={cn(fit, "text-(--text)")}>{text}</span>}
          </div>
        );
      })}
    </nav>
  );
}
const Slash = () => <span aria-hidden="true">/</span>;

function GroupMenu({ group, page }: { group: Group; page: PageId }) {
  return (
    <Menu modal={false}>
      <MenuTrigger title={`Pages in ${group.title}`} className={cn(part, "flex cursor-pointer items-center gap-0.5 hover:text-(--text) aria-expanded:text-(--text)")}>
        {group.title}<ChevronDownIcon className="size-3.5" strokeWidth={1.75} />
      </MenuTrigger>
      <MenuPopup align="start" sideOffset={6} aria-label={`Pages in ${group.title}`} className="w-55">
        {group.items.map(({ id, icon }) => (
          <MenuLinkItem key={id} href={`#/${id}`} aria-current={id === page ? "page" : undefined} className={cn("cursor-pointer gap-2.5 px-2.5 [&>svg]:mx-0", id === page ? "font-semibold! [&>svg]:text-(--mark)" : "[&>svg]:text-(--soft)")}>
            {icon}{PAGES[id]}
          </MenuLinkItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
