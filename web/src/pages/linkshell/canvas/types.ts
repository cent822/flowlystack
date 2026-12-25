// What the server holds of a Linkshell project (GET linkshell/<id>). Step 3 sends the whole graph back on every save, so a block is always copied, never rebuilt from the fields the canvas draws.
export type Side = "t" | "r" | "b" | "l";
export type BlockType = "prompt" | "spec" | "reference" | "note" | "start";
export type Status = "done" | "skipped" | "ready" | "todo";

export type Block = {
  id: string; type: BlockType; title: string; x: number; y: number; w: number; h: number; frame: string;
  status?: string; agent?: string; chip?: string;
  /** A Reference's files and web links: the older single `asset` and `url` and the lists. */
  asset?: string; assets?: string[]; url?: string; urls?: string[];
  /** Fields the canvas does not draw but the server keeps: they go back as they came. */
  note?: string; context_off?: string[]; status_at?: number; file_notes?: Record<string, string>; derived_from?: unknown;
};
export type Frame = { id: string; title: string; x: number; y: number; w: number; h: number; collapsed?: boolean };
/** Every saved link is read as `order` (the released canvas has one kind); `fs` and `ts` are the sides it leaves and enters. */
export type Link = { id: string; from: string; to: string; kind?: string; fs?: Side; ts?: Side };
export type Plan = { blocks: Block[]; frames: Frame[]; links: Link[] };
export type View = { x: number; y: number; k: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Project = { id: string; name: string; default_agent?: string };
/** The whole answer of GET linkshell/<id>. */
export type Loaded = { project: Project; graph: Plan & { rev: number; viewport?: Partial<View> | null }; /** The text of every block that has one (block id to text). Only Duplicate reads it in this step. */ texts?: Record<string, string> };
