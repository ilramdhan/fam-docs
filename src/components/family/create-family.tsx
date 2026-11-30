"use client";

import { useLocale } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { BusyLabel, useRun, vaultOrThrow } from "@/components/family-forms";
import { FormActions, FormAlert } from "@/components/form-ui";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toBase64 } from "@/lib/crypto/codec";
import { newVaultKey } from "@/lib/crypto/keys";
import { createFamily } from "@/server/actions/family";

/** Name + require-2FA fields, shared by "create family" and family settings. */
export function FamilyFields({ prefix, name, require2fa }: { prefix: string; name?: string; require2fa: boolean }) {
  const f = useRun();
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor={`${prefix}-name`}>{f.t("fields.name")}</FieldLabel>
        <Input id={`${prefix}-name`} name="name" required maxLength={100} defaultValue={name}
          placeholder={f.t("create.placeholder")} aria-describedby={`${prefix}-name-hint`} />
        <FieldDescription id={`${prefix}-name-hint`}>{f.t("create.nameHint")}</FieldDescription>
      </Field>
      <Field orientation="horizontal">
        <FieldContent><FieldLabel htmlFor={`${prefix}-2fa`}>{f.t("fields.require2fa")}</FieldLabel></FieldContent>
        <Switch id={`${prefix}-2fa`} name="require2fa" defaultChecked={require2fa} />
      </Field>
    </FieldGroup>
  );
}

/** "Create family" in a dialog/drawer. Opens via `trigger`, or controlled with `open`/`onOpenChange`. */
export function CreateFamilyDialog({ trigger, open, onOpenChange }: { trigger?: ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const f = useRun();
  const locale = useLocale();
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const setOpen = (o: boolean) => { if (!o) f.setError(""); (onOpenChange ?? setOwn)(o); };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? ""), require2fa = fd.get("require2fa") === "on";
    void f.run(async () => {
      const id = crypto.randomUUID(); // must exist before wrapping: it is bound into the OAEP label
      const { wrapped, signature } = await newVaultKey(vaultOrThrow(), id, 1);
      const r = await createFamily({ id, name, require2fa, wrappedVaultKey: toBase64(wrapped), signature: toBase64(signature) });
      if ("error" in r) return r;
      setOpen(false);
      f.router.push(`/${locale}/family/${r.id}`);
    }, { ok: f.t("create.done") });
  };
  return (
    <ResponsiveDialog open={isOpen} onOpenChange={setOpen} trigger={trigger} title={f.t("create.title")} description={f.t("create.intro")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <FamilyFields prefix="create-family" require2fa={false} />
        <FormAlert msg={f.error} />
        <FormActions className="md:justify-end"><Button type="submit" disabled={f.busy}><BusyLabel busy={f.busy}>{f.t("create.submit")}</BusyLabel></Button></FormActions>
      </form>
    </ResponsiveDialog>
  );
}
