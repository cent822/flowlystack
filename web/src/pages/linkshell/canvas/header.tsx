// The header of a project: Back, the name with its numbers, the tabs Canvas, Follow and Outline, Project settings and Export.
import { ArrowLeftIcon, DownloadIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { homeOf } from "@/lib/backhome";
import { cn } from "@/lib/utils";
import { EXPORTS, download, hrefOf, plural } from "../data";
import { ProjectSettings } from "./project-settings";
import type { SaveState } from "./save";
import type { Store } from "./store";
import type { Plan, Project } from "./types";

export type View = "canvas" | "follow" | "outline";
const TABS: [View, string, string][] = [["canvas", "Canvas", ""], ["follow", "Follow", "/follow"], ["outline", "Outline", "/outline"]];

/** "8 blocks · 1 / 4 done · saved": the Prompts are the steps; the last word is the state of the autosave. */
export function numbers(plan: Plan, save: SaveState = "saved") {
  const steps = plan.blocks.filter((b) => b.type === "prompt"), done = steps.filter((b) => b.status === "done").length;
  return `${plural(plan.blocks.length, "block")} · ${steps.length ? `${done} / ${steps.length} done` : "no prompts yet"} · ${save}`;
}

export function Header({ store, project, plan, view, save }: { store: Store; project: Project; plan: Plan; view: View; save: SaveState }) {
  const [settings, setSettings] = useState(false);
  const canvas = hrefOf(project.id), back = view === "canvas" ? homeOf("#/linkshell") ?? "#/linkshell" : canvas;
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-(--card) px-4 py-2 max-sm:px-3">
      <Button variant="outline" size="icon-sm" aria-label="Back" title={view === "canvas" ? "Back to all projects" : "Back to the canvas"} render={<a href={back} />}><ArrowLeftIcon /></Button>
      <div className="flex min-w-0 flex-1 basis-48 items-baseline gap-2 max-sm:flex-col max-sm:gap-0">
        <h1 data-project-name="" className="min-w-0 max-w-full truncate font-semibold text-[17px] leading-[1.35]">{project.name}</h1>
        <p data-meta="" data-save={save} className="hint num min-w-0 truncate"><span aria-hidden="true" className="max-sm:hidden">· </span>{numbers(plan, save)}</p>
      </div>
      <nav aria-label="View" className="flex items-center gap-5 max-sm:order-last max-sm:w-full max-sm:gap-6">
        {TABS.map(([v, label, tail]) => (
          <a key={v} href={canvas + tail} aria-current={view === v ? "page" : undefined}
            className={cn("relative inline-flex h-9 items-center rounded-sm font-medium text-[14px] text-(--soft) after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full hover:text-(--text) aria-[current=page]:text-(--text) aria-[current=page]:after:bg-(--mark)")}>{label}</a>
        ))}
      </nav>
      <Button variant="outline" className="h-8" data-project-settings="" aria-label="Project settings" title="Project settings" onClick={() => setSettings(true)}><SettingsIcon /><span className="max-sm:sr-only">Project settings</span></Button>
      <ProjectSettings store={store} project={project} open={settings} onClose={() => setSettings(false)} />
      <Menu modal={false}>
        <MenuTrigger render={<Button variant="outline" className="h-8" aria-label="Export" title="Export" />}><DownloadIcon /><span className="max-sm:sr-only">Export</span></MenuTrigger>
        <MenuPopup align="end" className="w-55">
          {EXPORTS.map(([format, name, title]) => <MenuItem key={format} title={title} className="cursor-pointer gap-2.5 px-2.5" onClick={() => download(project.id, format)}><DownloadIcon />{name}</MenuItem>)}
        </MenuPopup>
      </Menu>
    </header>
  );
}
