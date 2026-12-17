import { MoonIcon, SunIcon, SunMoonIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useSession } from "@/lib/session";
import { type Mode, setMode, useMode } from "@/lib/theme";
import { Account } from "./account";

const MODES: { id: Mode; label: string; icon: typeof SunIcon }[] = [
  { id: "system", label: "System", icon: SunMoonIcon },
  { id: "light", label: "Day", icon: SunIcon },
  { id: "dark", label: "Night", icon: MoonIcon },
];

export function App() {
  const session = useSession();
  if (session.isError) return <Unreachable busy={session.isFetching} retry={() => session.refetch()} />;
  return session.data ? <Start /> : null;   // empty until the server has said who this is
}

function Unreachable({ busy, retry }: { busy: boolean; retry: () => void }) {
  return (
    <main className="mx-auto max-w-120 p-4 sm:pt-24">
      <section className="panel grid justify-items-start gap-3 p-4" role="alert">
        <h1 className="font-semibold text-[17px] leading-[1.35]">Couldn't reach FlowlyStack</h1>
        <p className="hint">Check that it is running, then try again.</p>
        <Button loading={busy} onClick={retry}>Try again</Button>
      </section>
    </main>
  );
}

/** The start of the new app: one page that shows the theme, login and answers work. The real shell replaces it. */
function Start() {
  const current = useMode();
  return (
    <main className="mx-auto grid max-w-2xl gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-semibold text-[28px] leading-[1.2] tracking-[-0.01em]">FlowlyStack</h1>
        <SegmentedControl size="sm" role="group" aria-label="Day or night">
          {MODES.map(({ id, label, icon: Icon }) => (
            <SegmentedControlItem key={id} className="sm:text-xs" aria-pressed={current === id} data-pressed={current === id ? "" : undefined} onClick={() => setMode(id)}>
              <Icon />{label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </header>

      <Account />

      <section className="panel grid gap-4 p-4">
        <div>
          <h2 className="font-semibold text-[17px] leading-[1.35]">The new app starts here</h2>
          <p className="hint">This page only shows the look. The sidebar and your pages come in the next steps.</p>
        </div>
        <label className="grid gap-1.5">
          <span className="font-medium text-sm">A field</span>
          <Input size="lg" placeholder="Type something" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button>Main</Button>
          <Button variant="outline">Standard</Button>
          <Button variant="ghost">Quiet</Button>
          <Button variant="destructive-outline">Delete</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge data-tone="ok">Ready</Badge>
          <Badge data-tone="info">Refined</Badge>
          <Badge data-tone="plain">Draft</Badge>
        </div>
      </section>

      <section className="panel grid gap-2 p-4">
        <h2 className="font-semibold text-[17px] leading-[1.35]">Text</h2>
        <p className="text-base">Reading text is 16px. Accented names: Łukasz, Zoë, Đorđe, Çağla. 中文也可以顯示。</p>
        <p className="hint">Hints are 14px and a little heavier, so grey text stays sharp.</p>
        <p className="small">The smallest notes are 13px.</p>
        <p><code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-sm">npm run dev</code></p>
      </section>
    </main>
  );
}
