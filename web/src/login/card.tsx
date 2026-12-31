// The first two states: Create your account (the first visit) and Log in. The server's words and the page's own checks are shown in one line above the button.
import { CircleAlertIcon } from "lucide-react";
import type { FormEvent, Ref } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/shared/fields";
import { Forgot } from "./forgot";
import { WORDS, badFields, type Mode } from "./login-rules";

export type Values = { user: string; password: string; repeat: string };

export function ErrorLine({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 font-medium text-(--bad) text-sm empty:hidden">
      {text && <><CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{text}</span></>}
    </p>
  );
}

type Props = { mode: Exclude<Mode, "code">; values: Values; set: (v: Partial<Values>) => void; error: string; busy: boolean; submit: () => void; first: Ref<HTMLInputElement> };

export function Card({ mode, values, set, error, busy, submit, first }: Props) {
  const signup = mode === "signup", wrong = badFields(mode, error), bad = (f: "user" | "password" | "repeat") => (wrong.includes(f) ? true : undefined);
  const go = (e: FormEvent) => { e.preventDefault(); submit(); };
  return (
    <form onSubmit={go} noValidate aria-labelledby="card-heading" className="panel grid gap-4 p-6">
      <div className="grid gap-1">
        <h2 id="card-heading" className="font-semibold text-xl">{WORDS[mode].heading}</h2>
        <p className="text-(--soft)">{WORDS[mode].sub}</p>
      </div>
      <TextField label="Username" name="username" autoComplete="username" autoCapitalize="none" maxLength={64} aria-invalid={bad("user")} inputRef={first}
        value={values.user} onChange={(e) => set({ user: e.target.value })} />
      <PasswordField label={signup ? "Create password" : "Password"} name="password" autoComplete={signup ? "new-password" : "current-password"} aria-invalid={bad("password")}
        hint={signup ? "At least 8 characters." : undefined} value={values.password} onChange={(e) => set({ password: e.target.value })} />
      {signup && <PasswordField label="Repeat password" name="repeat" autoComplete="new-password" aria-invalid={bad("repeat")} value={values.repeat} onChange={(e) => set({ repeat: e.target.value })} />}
      <ErrorLine id="login-error" text={error} />
      <Button type="submit" size="lg" loading={busy} className="w-full">{WORDS[mode].button}</Button>
      {!signup && <Forgot />}
    </form>
  );
}
