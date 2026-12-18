// The fields of a dialog: a name above, the field, a hint under it. A password field has an eye that shows what was typed.
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, type Ref, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

type FieldProps = Omit<ComponentProps<"input">, "size" | "ref"> & { label: string; hint?: ReactNode; inputRef?: Ref<HTMLInputElement> };

export function TextField({ label, hint, inputRef, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium text-sm">{label}</label>
      <Input ref={inputRef} id={id} aria-describedby={hint ? `${id}-hint` : undefined} spellCheck={false} {...input} />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

/** The eye shows and hides what was typed, and gives the focus back to the field (the same as the login page). */
export function PasswordField({ label, hint, inputRef, what = "password", ...input }: FieldProps & { what?: string }) {
  const id = useId(), [shown, setShown] = useState(false), own = useRef<HTMLInputElement>(null);
  const ref = (el: HTMLInputElement | null) => {
    own.current = el;
    if (typeof inputRef === "function") inputRef(el);
    else if (inputRef) inputRef.current = el;
  };
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium text-sm">{label}</label>
      <InputGroup>
        <InputGroupInput ref={ref} id={id} type={shown ? "text" : "password"} maxLength={256} spellCheck={false} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        <InputGroupAddon align="inline-end">
          <Button
            type="button" variant="ghost" size="icon-xs" aria-label={`${shown ? "Hide" : "Show"} ${what}`}
            onClick={() => { setShown(!shown); own.current?.focus(); }}
          >{shown ? <EyeOffIcon /> : <EyeIcon />}</Button>
        </InputGroupAddon>
      </InputGroup>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}
