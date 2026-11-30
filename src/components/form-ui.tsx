import type { ComponentProps, ReactNode } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** App form kit. One field = label (sm/medium) + control (44px) + optional helper (sm/muted) 8px apart; 20px between fields. */
export const FormStack = ({ className, ...p }: ComponentProps<"form">) => <form className={cn("flex flex-col gap-5", className)} {...p} />;

const Wrap = ({ id, label, hint, children }: { id: string; label: ReactNode; hint?: ReactNode; children: ReactNode }) => (
  <div className="flex flex-col gap-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint && <p id={`${id}-hint`} className="text-sm text-muted-foreground">{hint}</p>}
  </div>
);
const d = (id: string, hint: ReactNode) => (hint ? `${id}-hint` : undefined);

export function Field({ id, label, hint, ...p }: { id: string; label: ReactNode; hint?: ReactNode } & ComponentProps<typeof Input>) {
  return <Wrap id={id} label={label} hint={hint}><Input id={id} name={id} aria-describedby={d(id, hint)} {...p} /></Wrap>;
}

export function SelectField({ id, label, hint, ...p }: { id: string; label: ReactNode; hint?: ReactNode } & ComponentProps<typeof Select>) {
  return <Wrap id={id} label={label} hint={hint}><Select id={id} name={id} aria-describedby={d(id, hint)} {...p} /></Wrap>;
}

export function TextareaField({ id, label, hint, ...p }: { id: string; label: ReactNode; hint?: ReactNode } & ComponentProps<typeof Textarea>) {
  return <Wrap id={id} label={label} hint={hint}><Textarea id={id} name={id} aria-describedby={d(id, hint)} {...p} /></Wrap>;
}

export function CheckField({ id, label, hint, ...p }: { id: string; label: ReactNode; hint?: ReactNode } & ComponentProps<"input">) {
  return (
    <div className="flex items-start gap-3">
      <input id={id} name={id} type="checkbox" aria-describedby={d(id, hint)} className="mt-3.5 size-5 shrink-0 rounded-md accent-primary" {...p} />
      <div className="flex flex-1 flex-col">
        <Label htmlFor={id} className="min-h-11 py-3 leading-snug font-normal">{label}</Label>
        {hint && <p id={`${id}-hint`} className="-mt-1.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

/** Primary first (left / top on mobile), cancel or secondary beside it. Full-width stack under sm. */
export const FormActions = ({ className, ...p }: ComponentProps<"div">) => (
  <div data-slot="form-actions" className={cn("flex flex-col gap-2 pt-1 sm:flex-row sm:items-center *:max-sm:w-full", className)} {...p} />
);

/** Error text style: sm, destructive, live region always mounted so changes are announced. */
export const FormAlert = ({ msg }: { msg: string }) => <p role="alert" aria-live="assertive" className="text-sm text-destructive empty:hidden">{msg}</p>;
