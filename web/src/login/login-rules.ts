// The rules of the login page, with no React in them (node checks them: tests/login-pure.mjs). The words are today's, kept as they are;
// the server decides everything else and its own sentence is shown as it comes.

export type Mode = "signup" | "login" | "code";

/** The tab's title, the heading above the card, the card's heading and its sentence, for each of the three states. */
export const WORDS: Record<Mode, { title: string; welcome: string; intro: string; heading: string; sub: string; button: string }> = {
  signup: {
    title: "FlowlyStack: create your account",
    welcome: "Let’s get you set up",
    intro: "FlowlyStack keeps your prompts, collections and Claude Code usage in one workspace that runs on your own machine. Create the owner account to get started.",
    heading: "Create your account",
    sub: "This is the only account on this server: the owner.",
    button: "Create account",
  },
  login: {
    title: "FlowlyStack: log in",
    welcome: "Welcome back",
    intro: "Your prompts, collections and Claude Code or Codex activity, kept on your own machine. Log in to open your workspace.",
    heading: "Log in",
    sub: "Enter your username and password.",
    button: "Log in",
  },
  code: {
    title: "FlowlyStack: two-step verification",
    welcome: "One more step",
    intro: "Your password was right. Open your authenticator app and type the code it shows for FlowlyStack.",
    heading: "Two-step verification",
    sub: "Enter the 6-digit code from your authenticator app.",
    button: "Verify",
  },
};

export const POINTS = [
  "Local first: your files stay on your computer",
  "LLM ready: use local and open models or frontier models, your choice",
  "Agent ready: connect Claude Code, Codex and any MCP agent",
];

export const NO_SERVER = "Could not reach the server.";
const SOMETHING = "Something went wrong. Try again.";
const CLOCK = "Wrong code. Check that the clock on your phone is right.";   // the server's sentence for a wrong code
export const BACKUP_SUB = "Enter one of the backup codes you saved. Each one works only once.";
export const BACKUP_FAILED = "That backup code did not work. Each one works only once.";   // repair L10-R1: a clock is not the cause of a wrong backup code

/** The path to go to after a sign-in: a path on this site only, its hash kept. Anything else (another site, "//host", a backslash, a tab or
 *  line break that the browser would drop, the login page itself) becomes "/". */
export function safeNext(raw: string | null | undefined): string {
  const n = raw || "/";
  if (!n.startsWith("/") || n.startsWith("//") || n.startsWith("/\\") || n.startsWith("/login")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(n)) return "/";   // "/<tab>/host" would become "//host" in the browser
  return n;
}

/** The page's own checks, before anything is sent, in this order. The empty string means all is well. */
export function checkForm(mode: Mode, user: string, password: string, repeat: string): string {
  if (!user.trim() || !password) return mode === "signup" ? "Choose a username and a password." : "Enter your username and password.";
  if (mode === "signup") {
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password !== repeat) return "The two passwords differ.";
  }
  return "";
}

export const checkCode = (backup: boolean, code: string) => (code.trim() ? "" : backup ? "Enter a backup code." : "Enter the 6-digit code.");

/** The sentence for a refused call. A 429 is the page's own sentence, built from the seconds the server asked for; the server's other sentences are shown as they are. */
export function refused(status: number, detail: string, retryAfter: number): string {
  if (status === 429) return `Too many attempts. Try again in ${retryAfter || 60} seconds.`;
  return detail || SOMETHING;
}

/** What a failed code shows, and whether the ticket is over (the password is asked for again, with the server's words). */
export function codeRefused(backup: boolean, status: number, detail: string, retryAfter: number): { text: string; expired: boolean } {
  if (status === 401 && /expired/i.test(detail)) return { text: detail, expired: true };
  if (backup && status === 401 && detail === CLOCK) return { text: BACKUP_FAILED, expired: false };
  return { text: refused(status, detail, retryAfter), expired: false };
}

export type Field = "user" | "password" | "repeat";
/** Which fields a message is about, so only those turn red (the others of the state are all of them: the message is about the sign-in as a whole). */
export function badFields(mode: Exclude<Mode, "code">, message: string): Field[] {
  if (!message) return [];
  if (message.startsWith("Username:")) return ["user"];
  if (message === "The two passwords differ.") return ["repeat"];
  if (message.startsWith("Password must be")) return ["password"];
  return mode === "signup" ? ["user", "password", "repeat"] : ["user", "password"];
}
