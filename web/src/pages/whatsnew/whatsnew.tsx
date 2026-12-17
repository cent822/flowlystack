// What's new: the release notes that come with the app, the newest first, with the running version marked. For reading only.
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";
import { type Release, ReleaseNotes } from "@/shared/release";

export default function WhatsNew() {
  const title = useRef<HTMLHeadingElement>(null), failed = useRef(false);
  const notes = useQuery({ queryKey: ["about", "changelog"], queryFn: () => api<{ version: string; releases: Release[] }>("about/changelog") });
  if (notes.data || notes.isError) failed.current = !notes.data;   // stays true while "Try again" is asking
  const version = notes.data?.version === "unknown" ? "" : notes.data?.version;
  const again = async () => { if ((await notes.refetch()).data) title.current?.focus(); };   // the button that had it is gone
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6 max-sm:p-4">
      <PageHead title="What's new" titleRef={title}>
        {notes.data && `${version ? `You are on version ${version}. ` : ""}Each release lists what is new, what got better and what was fixed.`}
      </PageHead>
      {!notes.data ? (failed.current ? <Failed retry={again}>Could not load the release notes.</Failed> : <Loading />)
        : !notes.data.releases.length ? <Empty>No release notes are bundled with this copy.</Empty>
        : (
          <div className="grid max-w-215 grid-cols-[minmax(0,1fr)] gap-4">
            {notes.data.releases.map((r, i) => (
              <article key={i} className="panel grid grid-cols-[minmax(0,1fr)] gap-3 p-4" aria-labelledby={`release-${i}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <h2 id={`release-${i}`} className="num font-semibold text-[17px] leading-[1.35] [overflow-wrap:anywhere]">v{r.version}</h2>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {version && r.version === version && <Badge data-tone="info">You are here</Badge>}
                    {r.date && <span className="hint num">{r.date}</span>}
                  </div>
                </div>
                <ReleaseNotes release={r} />
              </article>
            ))}
          </div>
        )}
    </div>
  );
}
