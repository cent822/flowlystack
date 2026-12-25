// Linkshell: one project, #/linkshell/<id>. The canvas (read-only in this step), with Follow and Outline as stand-ins under the same header. Opening a project writes
// nothing but the view. An id the server does not know goes back to the list with a message.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { ApiError, api } from "@/lib/api";
import { homeOf } from "@/lib/backhome";
import { projectTail, useTail } from "@/lib/crumbs";
import { useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { Failed, Loading } from "@/shared/page";
import { Canvas } from "./canvas/canvas";
import { type Store, createStore, useStore } from "./canvas/store";
import type { Loaded } from "./canvas/types";
import { Header, type View } from "./canvas/header";

const viewOf = (second?: string): View => (second === "follow" || second === "outline" ? second : "canvas");

/** The header and what is under it, once the project is here. The store is made once and kept while the page is open, so a visit to Follow and back finds the view as it was. */
function Opened({ data, view }: { data: Loaded; view: View }) {
  const store = useMemo(() => createStore(data), [data.project.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // the view is sent when the tab is hidden or closed, and when this page goes
    const hide = () => { if (document.visibilityState === "hidden") store.flush(true); }, close = () => store.flush(true);
    addEventListener("pagehide", close); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("pagehide", close); document.removeEventListener("visibilitychange", hide); store.flush(false); };
  }, [store]);
  useTail(projectTail({ id: store.id, name: data.project.name }, view));
  return <Page store={store} view={view} />;
}

function Page({ store, view }: { store: Store; view: View }) {
  const { plan, project } = useStore(store);
  return (
    <div className="flex h-full min-h-120 flex-col" data-linkshell-project={project.id}>
      <Header project={project} plan={plan} view={view} />
      {view === "canvas" ? <Canvas store={store} /> : (
        <div className="p-6 max-sm:p-4"><div className="panel grid gap-1 p-4"><p className="font-[450] text-(--soft)">This page is not rebuilt yet. Use the released app for it.</p></div></div>
      )}
    </div>
  );
}

export default function Project() {
  const { parts } = useAddress(), id = parts[0] ?? "", view = viewOf(parts[1]);
  const project = useQuery({
    queryKey: ["linkshell", "project", id], queryFn: ({ signal }) => api<Loaded>("linkshell/" + encodeURIComponent(id), { signal }),
    gcTime: 0, staleTime: Infinity,   // each visit asks again; while it is open the picture is never replaced by a later answer
  });
  const gone = project.error instanceof ApiError && (project.error.status === 404 || project.error.status === 400);
  useEffect(() => {
    if (!gone) return;
    toast({ message: "That project no longer exists.", ms: 3000 });
    location.replace(homeOf("#/linkshell") ?? "#/linkshell");
  }, [gone]);
  if (project.data) return <Opened key={id} data={project.data} view={view} />;
  if (project.isError && !gone) return <div className="p-6 max-sm:p-4"><Failed retry={() => project.refetch()}>Could not load the project.</Failed></div>;
  return <div className="p-6 max-sm:p-4"><Loading /></div>;
}
