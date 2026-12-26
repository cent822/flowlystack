// The third state: the code from the authenticator app, or one of the backup codes. The ticket from the password step never reaches this file.
import type { FormEvent, Ref } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/shared/fields";
import { ErrorLine } from "./card";
import { BACKUP_SUB, WORDS } from "./login-rules";

type Props = { code: string; setCode: (v: string) => void; backup: boolean; toggle: () => void; back: () => void; error: string; busy: boolean; submit: () => void; field: Ref<HTMLInputElement> };

export function CodeStep({ code, setCode, backup, toggle, back, error, busy, submit, field }: Props) {
  const go = (e: FormEvent) => { e.preventDefault(); submit(); };
  return (
    <form onSubmit={go} noValidate aria-labelledby="card-heading" className="panel grid gap-4 p-6">
      <div className="grid gap-1">
        <h2 id="card-heading" className="font-semibold text-xl">{WORDS.code.heading}</h2>
        <p className="text-(--soft)">{backup ? BACKUP_SUB : WORDS.code.sub}</p>
      </div>
      <TextField label={backup ? "Backup code" : "6-digit code"} name="code" inputRef={field} autoComplete="one-time-code" autoCapitalize="none" maxLength={32}
        inputMode={backup ? "text" : "numeric"} aria-invalid={error ? true : undefined} style={{ letterSpacing: backup ? ".08em" : ".3em" }}
        value={code} onChange={(e) => setCode(e.target.value)} />
      <ErrorLine id="login-error" text={error} />
      <Button type="submit" size="lg" loading={busy} className="w-full">{WORDS.code.button}</Button>
      <div className="grid justify-items-start gap-1">
        <Button type="button" variant="link" size="xs" className="-mx-1 h-auto px-1 text-(--soft)" onClick={toggle}>{backup ? "Use the authenticator app instead" : "Use a backup code instead"}</Button>
        <Button type="button" variant="link" size="xs" className="-mx-1 h-auto px-1 text-(--soft)" onClick={back}>Back to log in</Button>
      </div>
    </form>
  );
}
