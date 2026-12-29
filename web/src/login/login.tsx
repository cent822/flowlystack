// The login page: what the server says it is (GET /api/auth/state) decides which of three states shows. Nothing is shown before it answers.
import { MoonIcon, SunIcon, LockKeyholeIcon, SparklesIcon, PlugZapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { LOGO, LOGO_NAME } from "@/lib/logo";
import { setMode as setTheme, useDark } from "@/lib/theme";
import { goOn, nextPath, post, readState, tabMarked } from "./auth-calls";
import { Card, type Values } from "./card";
import { CodeStep } from "./code";
import { NO_SERVER, POINTS, WORDS, checkCode, checkForm, codeRefused, refused, type Mode } from "./login-rules";

const EMPTY: Values = { user: "", password: "", repeat: "" };
const POINT_ICONS = [LockKeyholeIcon, SparklesIcon, PlugZapIcon];

function ThemeButton() {
  const dark = useDark(), label = dark ? "Switch to day mode" : "Switch to night mode";
  return (
    <Button variant="ghost" size="icon" className="fixed top-3 right-3" aria-label={label} title={label} onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

export function Login() {
  const [mode, setMode] = useState<Mode | null>(null);          // null: the server has not answered yet
  const [values, setValues] = useState(EMPTY);
  const [ticket, setTicket] = useState(""), [code, setCode] = useState(""), [backup, setBackup] = useState(false);   // held here only: never stored, never sent anywhere but the server
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null), codeField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    readState().then((s) => {
      if (!s.enabled || (s.signed_in && tabMarked())) return location.replace(nextPath());   // login is off, or this tab has signed in already: a new tab asks again
      setMode(s.needs_setup ? "signup" : "login");
    }).catch(() => { setMode("login"); setError(NO_SERVER); });
  }, []);
  useEffect(() => { if (mode) document.title = WORDS[mode].title; }, [mode]);
  useEffect(() => { (mode === "code" ? codeField : first).current?.focus(); }, [mode]);

  const reach = (e: unknown) => { setError(NO_SERVER); void e; };

  async function sendPassword() {
    if (mode !== "signup" && mode !== "login") return;
    const own = checkForm(mode, values.user, values.password, values.repeat);
    if (own) return setError(own);
    setError(""); setBusy(true);
    try {
      const r = await post(mode === "signup" ? "signup" : "login", { username: values.user.trim(), password: values.password });
      if (r.ok && r.data.twostep) { setTicket(r.data.ticket ?? ""); setValues((v) => ({ ...v, password: "", repeat: "" })); setBackup(false); setCode(""); setMode("code"); return setBusy(false); }
      if (r.ok) return goOn();
      setError(refused(r.status, r.detail, r.retry));
    } catch (e) { reach(e); }
    setBusy(false);
  }

  async function sendCode() {
    const own = checkCode(backup, code);
    if (own) return setError(own);
    setError(""); setBusy(true);
    try {
      const r = await post("login/code", { ticket, code: code.trim() });
      if (r.ok) return goOn();
      const why = codeRefused(backup, r.status, r.detail, r.retry);
      if (why.expired) { setTicket(""); setCode(""); setMode("login"); setError(why.text); }   // too many tries or too slow: the password again
      else { setError(why.text); setTimeout(() => codeField.current?.select(), 0); }
    } catch (e) { reach(e); }
    setBusy(false);
  }

  const toggle = () => { setBackup(!backup); setCode(""); setError(""); codeField.current?.focus(); };
  const back = () => { setTicket(""); setCode(""); setValues((v) => ({ ...v, password: "", repeat: "" })); setError(""); setMode("login"); };

  return (
    <>
      <ThemeButton />
      {mode && (
        <div className="absolute top-4 left-4 flex items-center gap-2.5 text-(--text) sm:left-6">
          <svg viewBox="0 0 64 64" className="size-9 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO }} />
          <svg viewBox="1.4 -23.4 171.5 30.2" className="h-5 w-28 shrink-0" role="img" aria-label="FlowlyStack"><path d={LOGO_NAME} style={{ fill: "var(--logo-ink)" }} /></svg>
        </div>
      )}
      {mode && (
        <main className="grid min-h-dvh min-[860px]:grid-cols-[3fr_2fr]">
          <section className="flex flex-col justify-end gap-6 px-4 pt-20 pb-6 min-[860px]:justify-center min-[860px]:py-20 min-[860px]:pr-10 min-[860px]:pl-[clamp(32px,8vw,128px)]">
            <div className="grid max-w-[520px] gap-2">
              <h1 className="font-semibold text-3xl tracking-tight min-[860px]:text-4xl">{WORDS[mode].welcome}</h1>
              <p className="hidden text-(--soft) min-[860px]:block">{WORDS[mode].intro}</p>
            </div>
            <ul className="hidden max-w-[520px] gap-2.5 text-(--soft) text-sm min-[860px]:grid">
              {POINTS.map((p, i) => { const Icon = POINT_ICONS[i]; return <li key={p} className="flex items-center gap-2.5"><Icon className="size-4 shrink-0" aria-hidden="true" />{p}</li>; })}
            </ul>
          </section>
          <section className="flex flex-col items-center gap-4 px-4 pb-10 min-[860px]:justify-center min-[860px]:px-10 min-[860px]:pt-20 min-[860px]:pb-20">
            <div className="grid w-full max-w-[420px] gap-4">
              {mode === "code"
                ? <CodeStep code={code} setCode={setCode} backup={backup} toggle={toggle} back={back} error={error} busy={busy} submit={sendCode} field={codeField} />
                : <Card key={mode} mode={mode} values={values} set={(v) => setValues((o) => ({ ...o, ...v }))} error={error} busy={busy} submit={sendPassword} first={first} />}
              <p className="text-center text-(--soft) text-sm">FlowlyStack runs on your own machine.</p>
            </div>
          </section>
        </main>
      )}
    </>
  );
}
