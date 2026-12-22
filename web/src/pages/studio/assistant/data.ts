// What the Assistant gets from the server and keeps in the browser, and how an answer is read. The storage keys are the released app's.
export type Exchange = {
  id: string;
  ts: number;
  prompt: string;
  response: string;
  model?: { provider?: string; name?: string };
  partial?: boolean;
  proposal?: { text: string; status?: "open" | "applied" | "dismissed" } | null;
  /** Only in this page: history is switched off, or a stopped answer the server does not keep. */
  unsaved?: boolean;
};
export type Chat = { saving: boolean; exchanges: Exchange[] };
export type Provider = { id: string; label: string; kind: "local" | "remote"; host: string; reachable: boolean; models: string[] };
export type Providers = { providers: Provider[]; default: { provider: string; model: string } | null };
export type Model = { provider: string; name: string };
export type Include = "auto" | "on" | "off";

export const KEY_OPEN = "flowlystack-assistant-open", KEY_MODEL = "flowlystack-assistant-model", KEY_INCLUDE = "flowlystack-assistant-include";
export const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* a convenience only */ } };

// The answer as people see it: the model's sentences, with its <<<PROMPT ... PROMPT>>> block cut out (it becomes the Proposed edit card).
// Same rule as backend/assistant/prompting.py `parse_proposal`; the saved answer and the export keep the raw text.
export const BLOCK = /<<<PROMPT[ \t]*\r?\n/;
const CLOSE = /\r?\n?[ \t]*PROMPT[<>]{2,3}/;
export const tidy = (t: string) => t.replace(/\n{3,}/g, "\n\n").trim();
export function shown(e: { response: string; proposal?: { text: string } | null }) {
  const text = e.response || "", m = BLOCK.exec(text);
  if (!m) return tidy(text);
  const before = text.slice(0, m.index), rest = text.slice(m.index + m[0].length), c = CLOSE.exec(rest);
  if (e.proposal) return tidy(before + (c ? rest.slice(c.index + c[0].length) : ""));   // the card has it
  return tidy(before + (c ? rest.slice(0, c.index) + rest.slice(c.index + c[0].length) : rest.replace(/\s*(?:PROMPT)?[<>]{2,3}\s*$/, "")));   // no card: only the marker lines go
}

/** The prompt inside an answer, as a person would copy it: a ``` code block; else a quoted paragraph; else the answer without an opening
 *  line that ends in a colon and a closing question. Nothing found means the whole answer. */
export function extractPrompt(answer: string) {
  const t = answer.trim();
  const fence = /```[^\n]*\n([\s\S]*?)```/.exec(t);
  if (fence && fence[1].trim()) return fence[1].trim();
  const quoted = /(?:^|\n\n)[“"]([\s\S]+?)[”"](?=\n\n|\s*$)/.exec(t);
  if (quoted && quoted[1].trim().length >= 20) return quoted[1].trim();
  const paras = t.split(/\n{2,}/);
  if (paras.length > 1 && /:\s*$/.test(paras[0])) paras.shift();
  if (paras.length > 1 && /\?\s*$/.test(paras[paras.length - 1])) paras.pop();
  return paras.join("\n\n").trim() || t;
}

export const isOpenProposal = (e: Exchange) => !!e.proposal?.text && (e.proposal.status || "open") === "open";
