"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Centred card used by every auth/vault screen. Borderless under sm so 320px keeps its width for fields. */
export function AuthCard({ title, description, children, footer, className }: {
  title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string;
}) {
  return (
    <>
      <Card className={cn("gap-6 max-sm:border-0 max-sm:bg-transparent max-sm:py-0 max-sm:shadow-none", className)}>
        <CardHeader className="gap-1.5 max-sm:px-0">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
          {description && <CardDescription className="text-pretty">{description}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-6 max-sm:px-0">{children}</CardContent>
      </Card>
      {footer && <div className="flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-muted-foreground print:hidden">{footer}</div>}
    </>
  );
}

/** Form-level error (live region stays mounted so screen readers announce changes). */
export const FormError = ({ msg }: { msg: string }) => (
  <p role="alert" aria-live="assertive" className="text-sm text-destructive empty:hidden print:hidden">{msg}</p>
);

export function PasswordInput({ className, ...props }: ComponentProps<typeof Input>) {
  const t = useTranslations("Auth");
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn("pr-12", className)} />
      <Button type="button" variant="ghost" size="icon" className="absolute inset-y-0 right-0 rounded-l-none text-muted-foreground"
        aria-label={t(show ? "password.hide" : "password.show")} aria-pressed={show} aria-controls={props.id}
        onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
}

/** Label + input + optional hint + optional error (sets aria-invalid / aria-describedby). */
export function TextField({ id, label, hint, error, aside, password, ...props }: {
  id: string; label: string; hint?: ReactNode; error?: string; aside?: ReactNode; password?: boolean;
} & ComponentProps<typeof Input>) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`, props["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  const input = { id, name: id, required: true, ...props, "aria-invalid": error ? true : props["aria-invalid"], "aria-describedby": describedBy };
  return (
    <Field data-invalid={error ? true : undefined} className="gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {aside}
      </div>
      {password ? <PasswordInput {...input} /> : <Input {...input} />}
      {hint && <FieldDescription id={`${id}-hint`} className="text-xs">{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

/** Native checkbox with a 44px label row. */
export function CheckField({ id, label, ...props }: { id: string; label: ReactNode } & ComponentProps<"input">) {
  return (
    <div className="flex items-start gap-3">
      <input id={id} name={id} type="checkbox" className="mt-3 size-5 shrink-0 accent-primary" {...props} />
      <label htmlFor={id} className="min-h-11 flex-1 py-2.5 text-sm leading-snug">{label}</label>
    </div>
  );
}

export function SubmitButton({ busy, children, className, ...props }: { busy: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button type="submit" className={cn("w-full", className)} aria-busy={busy || undefined} {...props}>
      {busy && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}

export const OrSeparator = ({ label }: { label: string }) => (
  <FieldSeparator className="my-0 *:data-[slot=field-separator-content]:bg-card max-sm:*:data-[slot=field-separator-content]:bg-background">{label}</FieldSeparator>
);

export const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-4">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
  </svg>
);

/** Turnstile is a fixed 300px iframe: centre it, and shrink it slightly below 360px so 320px screens don't scroll. */
export const CaptchaSlot = ({ children }: { children: ReactNode }) => (
  <div className="flex justify-center max-[359px]:scale-90">{children}</div>
);
