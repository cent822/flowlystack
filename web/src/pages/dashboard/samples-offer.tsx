// The offer to try sample content, under the Dashboard's intro (today's card, ../frontend/js/samples.js). Shown only when the server says the app is empty
// and nothing was chosen yet. It asks the server again each time the Dashboard opens, and shows nothing while it waits or when the call failed.
// Nothing is added here without the question that names what is added (lib/samples.ts).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { askAddSamples, dismissSamples, SAMPLES, type SamplesState } from "@/lib/samples";

/** 26px at every width, 13px text (Theme 02, small button). */
const SMALL = "h-6.5 px-2.25 text-[13px] sm:h-6.5 sm:text-[13px]";

export function SamplesOffer() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: SAMPLES, queryFn: () => api<SamplesState>("samples"), staleTime: Infinity, refetchOnMount: "always" });
  if (q.isFetching || q.isError || !q.data?.can_offer) return null;
  return (
    <section aria-label="Sample content" className="panel flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4" style={{ borderColor: "var(--line-strong)" }}>
      <div className="grid min-w-0 flex-1 basis-80 gap-1">
        <h2 className="font-semibold text-[17px] leading-[1.35]">New here? Try some samples</h2>
        <p className="hint">Add a few example prompts, a project plan and short documents to look around. They work offline, adding them sends nothing anywhere, and you can remove them in one step.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className={SMALL} onClick={() => askAddSamples(client)}>Add samples</Button>
        <Button variant="ghost" size="sm" className={SMALL} onClick={() => dismissSamples(client)}>No thanks</Button>
      </div>
    </section>
  );
}
