// The Account section: picture, name, password, two-step login and sign out, with today's words (../frontend/js/settings.js). Each change
// happens at once in its own dialog, never through the page's Save. What is typed in a dialog (passwords, codes, the setup key, the backup
// codes) lives only in that dialog and is dropped when it has gone: never in the query cache, the address, browser storage or a log.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { stillSignedIn, useSession } from "@/lib/session";
import { toast } from "@/lib/toast";
import { Avatar } from "@/shell/account-menu";
import { askSignOut } from "@/shell/sign-out";
import { CopyButton } from "@/shared/copy-button";
import { PasswordField, TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";

export type AccountKind = "picture" | "name" | "password" | "twostep" | "signout";
type Pair = [ReactNode, ReactNode];   // the control at the right edge, and a line under the row's text

const SESSION = ["session"], TWOSTEP = ["twostep"];
const OFF = <p key="u" className="hint">Login is turned off on this server (FLOWLYSTACK_AUTH=off).</p>;
const OFF_PROFILE = <p key="u" className="hint">Login is turned off on this server (FLOWLYSTACK_AUTH=off), so there is no owner profile.</p>;

/** The server's own reason. A 401 may mean that the session has ended while the dialog was open: then the browser goes to the login page. */
export async function why(e: unknown) {
  if (!(e instanceof ApiError)) return "Couldn't reach FlowlyStack. Check that it is running.";
  if (e.status === 401) await stillSignedIn().catch(() => true);   // a wrong code is a 401 as well: then it is still signed in, and says so
  return e.message;
}
/** After a refusal: the field to type again, selected (S6). */
export const pick = (el: HTMLInputElement | null) => { el?.focus(); el?.select(); };
/** The button that opened the dialog is gone: the section title takes the focus (S2). */
const toTitle = () => document.getElementById("set-title")?.focus({ preventScroll: true });   // at once: the title is always there

export function AccountRow({ kind }: { kind: AccountKind }): Pair {
  const me = useSession().data!;
  if (!me.enabled) return [null, kind === "picture" || kind === "name" ? OFF_PROFILE : OFF];
  if (kind === "picture") return PictureRow(me.username, me.avatar);
  if (kind === "name") return NameRow(me.username);
  if (kind === "password") return PasswordRow();
  if (kind === "twostep") return TwoStepRow(me.username);
  return [<Button key="c" variant="outline" size="sm" onClick={askSignOut}>Sign out</Button>, null];
}

// ---- picture: PNG, JPG or WebP up to 20 MB, cut to a square from the middle and made 256 px here (the server accepts nothing else)
const PX = 256;
async function pngFrom(file: File) {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { throw new Error("The browser could not read that file as a picture."); }
  const side = Math.min(bmp.width, bmp.height), c = document.createElement("canvas");
  c.width = c.height = PX;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, PX, PX);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  if (!blob) throw new Error("Could not prepare the picture.");
  return blob;
}

function PictureRow(name: string, avatar?: number | null): Pair {
  const client = useQueryClient(), file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>(), [open, setOpen] = useState(false), [error, setError] = useState("");
  const chosen = async () => {
    const f = file.current?.files?.[0];
    if (file.current) file.current.value = "";   // the same file can be chosen again
    if (!f) return;
    try {
      if (f.size > 20e6) throw new Error("That file is too large. Pick a picture under 20 MB.");
      const blob = await pngFrom(f);
      setPreview({ blob, url: URL.createObjectURL(blob) }); setError(""); setOpen(true);
    } catch (e) { toast({ message: (e as Error).message }); }
  };
  const use = async () => {
    try {
      await api("profile/avatar", { method: "PUT", body: preview!.blob });
      await client.refetchQueries({ queryKey: SESSION });   // the sidebar and the menu show it at once
      setOpen(false);
      toast({ message: "Profile picture changed." });
    } catch (e) { setError(await why(e)); }
  };
  const remove = async () => {
    try {
      await api("profile/avatar", { method: "DELETE" });
      await client.refetchQueries({ queryKey: SESSION });
      toast({ message: "Profile picture removed." });
      toTitle();
    } catch (e) { toast({ message: await why(e) }); }
  };
  return [
    <div key="c" className="flex flex-wrap items-center gap-2">
      <Avatar name={name} version={avatar} className="size-10 text-base" />
      <Button variant="outline" size="sm" onClick={() => file.current?.click()}>{avatar ? "Change picture" : "Choose picture"}</Button>
      {avatar ? <Button variant="destructive-outline" size="sm" onClick={remove}>Remove</Button> : null}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden tabIndex={-1} aria-hidden="true" onChange={chosen} />
      <FormDialog
        open={open} onCancel={() => setOpen(false)} onGone={() => { if (preview) URL.revokeObjectURL(preview.url); setPreview(undefined); }}
        title="Profile picture" confirm="Use this picture" submit={use} error={error}
      >
        <div className="grid gap-3">
          {preview && <img src={preview.url} alt="Preview of your profile picture" className="size-[clamp(96px,30dvh,160px)] justify-self-center rounded-full border object-cover" />}
          <p className="hint">Cropped to a square from the middle. It stays on this computer.</p>
        </div>
      </FormDialog>
    </div>,
    null,
  ];
}

// ---- name: the login name. Needs the password; nothing happens when it is unchanged; this browser stays signed in
const NAME = /^[A-Za-z0-9][A-Za-z0-9._@+-]{2,63}$/;
function NameRow(name: string): Pair {
  const client = useQueryClient(), [open, setOpen] = useState(false), [error, setError] = useState("");
  const [value, setValue] = useState(""), [password, setPassword] = useState("");
  const nameField = useRef<HTMLInputElement>(null), pwField = useRef<HTMLInputElement>(null);
  useEffect(() => { client.refetchQueries({ queryKey: SESSION }); }, [client]);   // the name may have changed in another window
  const start = () => { setValue(name); setPassword(""); setError(""); setOpen(true); };
  const submit = async () => {
    const next = value.trim();
    if (!NAME.test(next)) { setError("3 to 64 characters: letters, digits and . _ @ + - only, starting with a letter or digit."); pick(nameField.current); return; }
    if (!password) { setError("Type your current password."); pick(pwField.current); return; }
    if (next === name) { setOpen(false); return; }
    try {
      await api("auth/username", { method: "POST", body: { new: next, password } });
      await client.refetchQueries({ queryKey: SESSION });
      setOpen(false);
      toast({ message: "Name changed. You log in with the new name now." });
    } catch (e) {
      setError(await why(e));
      pick(e instanceof ApiError && e.status === 400 ? nameField.current : e instanceof ApiError && e.status === 403 ? pwField.current : null);
    }
  };
  return [
    <div key="c" className="flex flex-wrap items-center gap-3">
      <b className="font-semibold [overflow-wrap:anywhere]">{name}</b>
      <Button variant="outline" size="sm" onClick={start}>Change name</Button>
      <FormDialog open={open} onCancel={() => setOpen(false)} onGone={() => setPassword("")} title="Change name" confirm="Change name" submit={submit} error={error}>
        <TextField inputRef={nameField} label="New name" autoComplete="username" maxLength={64} value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.currentTarget.select()}
          hint="3 to 64 characters: letters, digits and . _ @ + - only. It is also the name you log in with." />
        <PasswordField inputRef={pwField} label="Current password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </FormDialog>
    </div>,
    null,
  ];
}

// ---- password: the old one, the new one twice. Other browsers are signed out, this one stays
function PasswordRow(): Pair {
  const [open, setOpen] = useState(false), [error, setError] = useState("");
  const [old, setOld] = useState(""), [next, setNext] = useState(""), [again, setAgain] = useState("");
  const oldField = useRef<HTMLInputElement>(null), newField = useRef<HTMLInputElement>(null), againField = useRef<HTMLInputElement>(null);
  const forget = () => { setOld(""); setNext(""); setAgain(""); };
  const submit = async () => {
    if (!old) { setError("Type your current password."); pick(oldField.current); return; }
    if (next.length < 8) { setError("The new password must be at least 8 characters."); pick(newField.current); return; }
    if (next !== again) { setError("The two new passwords differ."); pick(againField.current); return; }
    try {
      await api("auth/password", { method: "POST", body: { old, new: next } });
      setOpen(false);
      toast({ message: "Password changed. Other browsers are signed out." });
    } catch (e) {
      setError(await why(e));
      pick(e instanceof ApiError && e.status === 403 ? oldField.current : e instanceof ApiError && e.status === 400 ? newField.current : null);
    }
  };
  return [
    <div key="c">
      <Button variant="outline" size="sm" onClick={() => { forget(); setError(""); setOpen(true); }}>Change password</Button>
      <FormDialog open={open} onCancel={() => setOpen(false)} onGone={forget} title="Change password" confirm="Change password" submit={submit} error={error}>
        <PasswordField inputRef={oldField} label="Current password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} />
        <PasswordField inputRef={newField} label="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint="At least 8 characters." />
        <PasswordField inputRef={againField} label="Repeat new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </FormDialog>
    </div>,
    null,
  ];
}

// ---- two-step login: the password, then the QR code and the first code, then the backup codes (shown once). Turn off and new backup codes
// ask for the password and a code. Closing before the first code changes nothing.
type Step =
  | { step: "ask"; doing: "setup" | "off" | "backup" }
  | { step: "scan"; secret: string; svg: string }
  | { step: "codes"; codes: string[]; after?: string };
type Status = { enabled: boolean; backup_left: number };

async function drawQR(uri: string) {
  try {
    const qrcode = (await import("qrcode-generator")).default;   // loaded only when it is needed (C3)
    const q = qrcode(0, "M");
    q.addData(uri); q.make();
    const svg = q.createSvgTag as (o: object) => string;   // the library knows "alt"; its type file does not
    return svg({ cellSize: 4, margin: 4, scalable: true, alt: "QR code to scan with your authenticator app" });
  } catch { return ""; }   // the setup key is shown as text instead
}

const ASK = {
  setup: { title: "Set up two-step login", confirm: "Continue", intro: "Type your password to continue." },
  off: { title: "Turn off two-step login", confirm: "Turn off", intro: "This asks for your password and a current code. Other browsers are signed out." },
  backup: { title: "New backup codes", confirm: "Make new codes", intro: "The old backup codes stop working. This asks for your password and a current code; other browsers are signed out." },
};

function TwoStepRow(user: string): Pair {
  const client = useQueryClient(), status = useQuery({ queryKey: TWOSTEP, queryFn: () => api<Status>("auth/twostep") });
  const [step, setStep] = useState<Step>(), [open, setOpen] = useState(false), [error, setError] = useState(""), [asking, setAsking] = useState(false);
  const [password, setPassword] = useState(""), [code, setCode] = useState("");
  const pwField = useRef<HTMLInputElement>(null), codeField = useRef<HTMLInputElement>(null);
  const begin = (doing: "setup" | "off" | "backup") => { setPassword(""); setCode(""); setError(""); setStep({ step: "ask", doing }); setOpen(true); };
  const done = (message?: string) => { setOpen(false); if (message) toast({ message }); };
  const refresh = () => client.refetchQueries({ queryKey: TWOSTEP });

  const submit = async () => {
    if (!step) return;
    if (step.step === "codes") { done(step.after); return; }
    if (step.step === "scan") {
      if (code.trim().length < 6) { setError("Type the 6-digit code from the app."); pick(codeField.current); return; }
      try {
        const out = await api<{ backup_codes: string[] }>("auth/twostep/confirm", { method: "POST", body: { code: code.trim() } });
        await refresh();
        setCode(""); setError("");
        setStep({ step: "codes", codes: out.backup_codes, after: "Two-step login is on. Other browsers are signed out." });
      } catch (e) {
        const reason = await why(e);
        if (e instanceof ApiError && e.status === 410) { done(reason); return; }   // setup took too long: start again
        setError(reason); pick(codeField.current);
      }
      return;
    }
    const withCode = step.doing !== "setup";
    if (!password) { setError("Type your password."); pick(pwField.current); return; }
    if (withCode && !code.trim()) { setError("Type a code."); pick(codeField.current); return; }
    try {
      if (step.doing === "setup") {
        const start = await api<{ secret: string; uri: string }>("auth/twostep/start", { method: "POST", body: { password } });
        const svg = await drawQR(start.uri);
        setPassword(""); setCode(""); setError("");
        setStep({ step: "scan", secret: start.secret, svg });
      } else if (step.doing === "off") {
        await api("auth/twostep/disable", { method: "POST", body: { password, code: code.trim() } });
        await refresh();
        done("Two-step login is off.");
      } else {
        const out = await api<{ backup_codes: string[] }>("auth/twostep/backup", { method: "POST", body: { password, code: code.trim() } });
        await refresh();
        setPassword(""); setCode(""); setError("");
        setStep({ step: "codes", codes: out.backup_codes });
      }
    } catch (e) {
      setError(await why(e));
      pick(e instanceof ApiError && e.status === 401 && withCode ? codeField.current : e instanceof ApiError && e.status === 403 ? pwField.current : null);
    }
  };

  let control: ReactNode = null, under: ReactNode = null;
  if (status.data?.enabled) {
    const n = status.data.backup_left;
    control = (
      <>
        <p className="hint"><b className="font-semibold text-(--text)">On.</b> {n} backup code{n === 1 ? "" : "s"} left.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => begin("backup")}>New backup codes</Button>
          <Button variant="outline" size="sm" onClick={() => begin("off")}>Turn off</Button>
        </div>
      </>
    );
  } else if (status.data) control = <Button variant="outline" size="sm" onClick={() => begin("setup")}>Set up</Button>;
  else if (status.isError) {
    const again = async () => { setAsking(true); await status.refetch(); setAsking(false); };
    control = <Button variant="outline" size="sm" loading={asking} onClick={again}>Try again</Button>;
    under = <p key="u" role="alert" className="hint text-(--bad)">Could not read the two-step login status.</p>;
  }

  const head = !step ? null : step.step === "ask" ? ASK[step.doing] : step.step === "scan" ? { title: "Set up two-step login", confirm: "Turn on", intro: undefined } : { title: "Your backup codes", confirm: "I saved them", intro: "If you lose your phone, each of these codes lets you log in once instead of the 6-digit code. They are shown only now: save them before you continue." };
  const codesText = step?.step === "codes" ? `FlowlyStack backup codes${user ? ` for ${user}` : ""}\nEach code works once. Keep them somewhere safe.\n\n${step.codes.join("\n")}\n` : "";
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([codesText], { type: "text/plain" }));
    a.download = "flowlystack-backup-codes.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return [
    <div key="c" className="flex flex-col items-start gap-2 @2xl:items-end">
      {control}
      <FormDialog
        open={open} onCancel={() => setOpen(false)} onGone={() => { setStep(undefined); setPassword(""); setCode(""); }}
        title={head?.title ?? ""} intro={head?.intro} confirm={head?.confirm ?? ""} submit={submit} error={error}
        cancel={step?.step === "codes" ? null : "Cancel"}
        extra={step?.step === "codes" && <><CopyButton text={codesText} autoFocus /><Button type="button" variant="outline" size="sm" onClick={download}>Download</Button></>}
      >
        {step?.step === "ask" && (
          <>
            <PasswordField key={`pw-${step.doing}`} inputRef={pwField} label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {step.doing !== "setup" && <TextField inputRef={codeField} label="6-digit code or a backup code" autoComplete="one-time-code" maxLength={32} value={code} onChange={(e) => setCode(e.target.value)} />}
          </>
        )}
        {step?.step === "scan" && (
          <>
            <p className="hint">1. Scan this QR code with your authenticator app.</p>
            {step.svg
              ? <div className="size-[clamp(120px,32dvh,184px)] justify-self-center rounded-lg bg-white p-1 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: step.svg }} />
              : <p className="text-sm">The QR code could not be drawn. Use the setup key below.</p>}
            <p className="hint">Cannot scan? In the app choose to enter a setup key, and type this (time-based, 6 digits):</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="num rounded-md bg-(--sunken) px-2 py-1 font-mono text-sm [overflow-wrap:anywhere]">{step.secret.match(/.{1,4}/g)!.join(" ")}</code>
              <CopyButton text={step.secret} />
            </div>
            <TextField
              inputRef={codeField} autoFocus label="2. Type the 6-digit code the app shows" inputMode="numeric" autoComplete="one-time-code" maxLength={12}
              value={code} onChange={(e) => setCode(e.target.value)}
            />
          </>
        )}
        {step?.step === "codes" && (
          <ul aria-label="Backup codes" className="grid grid-cols-2 gap-x-6 gap-y-1.5 justify-self-start">
            {step.codes.map((c) => <li key={c}><code className="num font-mono text-[15px]">{c}</code></li>)}
          </ul>
        )}
      </FormDialog>
    </div>,
    under,
  ];
}
