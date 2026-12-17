// TEMPORARY, on the Settings page until stage 0 step 9: the Day / Night / System choice and samples of the look, for trying and for tests/.
import { useQuery } from "@tanstack/react-query";
import { MoonIcon, RefreshCwIcon, SunIcon, SunMoonIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { api } from "@/lib/api";
import { type Mode, setMode, useMode } from "@/lib/theme";

const MODES: { id: Mode; label: string; icon: typeof SunIcon }[] = [
  { id: "system", label: "System", icon: SunMoonIcon },
  { id: "light", label: "Day", icon: SunIcon },
  { id: "dark", label: "Night", icon: MoonIcon },
];
type List = { items: unknown[] };

export function Samples() {
  const current = useMode();
  const data = useQuery({
    queryKey: ["counts"],
    queryFn: async () => {
      const [library, studio] = await Promise.all([api<List>("prompts"), api<List>("studio")]);
      return { library: library.items.length, studio: studio.items.length };
    },
  });
  return (
    <div className="grid max-w-2xl gap-4">
      <section className="panel grid gap-4 p-4">
        <div>
          <h2 className="font-semibold text-[17px] leading-[1.35]">For testing only</h2>
          <p className="hint">This part goes away at the end of the foundation.</p>
        </div>
        <SegmentedControl size="sm" role="group" aria-label="Day or night" className="justify-self-start">
          {MODES.map(({ id, label, icon: Icon }) => (
            <SegmentedControlItem key={id} className="sm:text-xs" aria-pressed={current === id} data-pressed={current === id ? "" : undefined} onClick={() => setMode(id)}>
              <Icon />{label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {data.isError
            ? <p className="font-medium text-(--bad) text-sm" role="alert">Couldn't load your prompts. {data.error.message}</p>
            : <p className="hint num">{data.data ? `${data.data.library} prompts in the Library, ${data.data.studio} in Prompt Studio` : "Loading"}</p>}
          <Button variant="outline" loading={data.isFetching} onClick={() => data.refetch()}><RefreshCwIcon />Load again</Button>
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
    </div>
  );
}
