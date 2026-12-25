// What the server holds of a Linkshell project (GET linkshell/<id>), as far as the canvas reads it. Step 2 only reads; nothing here is sent back but the view.
export type Side = "t" | "r" | "b" | "l";
export type BlockType = "prompt" | "spec" | "reference" | "note" | "start";
export type Status = "done" | "skipped" | "ready" | "todo";

export type Block = {
  id: string; type: BlockType; title: string; x: number; y: number; w: number; h: number; frame: string;
  status?: string; agent?: string; chip?: string;
  /** A Reference's files and web links: the older single `asset` and `url` and the lists. */
  asset?: string; assets?: string[]; url?: string; urls?: string[];
};
export type Frame = { id: string; title: string; x: number; y: number; w: number; h: number; collapsed?: boolean };
/** Every saved link is read as `order` (the released canvas has one kind); `fs` and `ts` are the sides it leaves and enters. */
export type Link = { id: string; from: string; to: string; kind?: string; fs?: Side; ts?: Side };
export type Plan = { blocks: Block[]; frames: Frame[]; links: Link[] };
export type View = { x: number; y: number; k: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Project = { id: string; name: string; default_agent?: string };
/** The whole answer of GET linkshell/<id>. */
export type Loaded = { project: Project; graph: Plan & { rev: number; viewport?: Partial<View> | null } };
