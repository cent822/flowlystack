// The sidebar's groups and pages, with the app's own icons and logo (the same drawings as in ../frontend/index.html).
import type { PageId } from "@/lib/route";

/** `keywords`: more words that find the page in ⌘K. */
type Item = { id: PageId; keywords: string; icon: string };
export const NAV: { title: string; items: Item[] }[] = [
  { title: "Overview", items: [
    { id: "dashboard", keywords: "overview home usage tokens context cost", icon: `<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>` },
  ] },
  { title: "Workspace", items: [
    { id: "prompts", keywords: "prompts history saved tags versions", icon: `<path d="M12 3l9 4.2-9 4.2-9-4.2z"/><path d="M3 12l9 4.2 9-4.2"/><path d="M3 16.8l9 4.2 9-4.2"/>` },
    { id: "studio", keywords: "studio write author reusable refine draft final variables templates", icon: `<path d="M19.5 7V6A3.5 3.5 0 0 0 16 2.5H6A3.5 3.5 0 0 0 2.5 6v12A3.5 3.5 0 0 0 6 21.5h10a3.5 3.5 0 0 0 3.5-3.5v-.4"/><path d="M6 6.5h8.5M6 10h8.5M6 13.5h4.5"/><path d="M14.6 17.8l-2.8.5.5-2.8 7-7.6a1.7 1.7 0 0 1 2.4 2.4z"/><path d="M18 9.6l2.2 2.2"/>` },
    { id: "linkshell", keywords: "plan project canvas flow map steps spec blocks", icon: `<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="8" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M8 6.4l8 1.1M7.2 8l3.6 8M16.9 10l-3.7 6.2"/>` },
    { id: "trash", keywords: "bin deleted restore", icon: `<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>` },
  ] },
  { title: "Knowledge", items: [
    { id: "collections", keywords: "knowledge rag documents embeddings pdf markdown chat vector search sources", icon: `<path d="M9 3.5h6M7 7h10"/><path d="M7 10.5h10a2 2 0 0 1 2 2.2l-.8 6.8a2 2 0 0 1-2 1.7H7.8a2 2 0 0 1-2-1.7L5 12.7a2 2 0 0 1 2-2.2z"/>` },
    { id: "gallery", keywords: "patterns charts insights dashboard vocabulary structure repeats words map pulse lifecycle visualize", icon: `<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><circle cx="14" cy="17" r="3.5"/><circle cx="6" cy="17" r="1.5"/>` },
    { id: "lattice", keywords: "lattice knowledge graph connections relationships entities network links related nodes", icon: `<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><path d="M8 6h8M8 18h8M6 8v8M18 8v8M7.4 7.4l3.2 3.2M13.4 13.4l3.2 3.2M16.6 7.4l-3.2 3.2M10.6 13.4l-3.2 3.2"/>` },
  ] },
];

