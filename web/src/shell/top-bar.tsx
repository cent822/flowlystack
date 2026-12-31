import { LogOutIcon, MoonIcon, PanelLeftIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { useAddress } from "@/lib/route";
import { setMode, useDark } from "@/lib/theme";
import { AgentMenu } from "./agent-menu";
import { Breadcrumb } from "./breadcrumb";

type Props = { pinned: boolean; setPinned: (pinned: boolean) => void; signOut: () => void };
const icon = { size: "icon-sm", variant: "ghost", className: "size-6.5 rounded-md text-(--soft) sm:size-6.5" } as const;

export function TopBar({ pinned, setPinned, signOut }: Props) {
  const dark = useDark(), { page } = useAddress(), login = useSession().data!.enabled;
  const pin = pinned ? "Unpin sidebar (auto-hide)" : "Pin sidebar open", mode = dark ? "Switch to day mode" : "Switch to night mode";
  return (
    <header className="flex h-13 shrink-0 items-center gap-3 border-b bg-card px-6 max-sm:px-4">
      <Button {...icon} data-pin aria-label={pin} title={pin} aria-expanded={pinned} onClick={() => setPinned(!pinned)}><PanelLeftIcon /></Button>
      <Breadcrumb />
      <div className="flex min-w-0 gap-2 pointer-coarse:gap-4.5">
        {page === "dashboard" && <AgentMenu />}
        <Button {...icon} aria-label={mode} title={mode} onClick={() => setMode(dark ? "light" : "dark")}>{dark ? <SunIcon /> : <MoonIcon />}</Button>
        {login && <Button {...icon} aria-label="Sign out" title="Sign out" onClick={signOut}><LogOutIcon /></Button>}
      </div>
    </header>
  );
}
