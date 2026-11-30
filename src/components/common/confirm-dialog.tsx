"use client";

import type { ReactNode } from "react";
import { restoreFocus } from "@/components/common/restore-focus";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

/** Replaces window.confirm. `onConfirm` runs on confirm; dialog then closes. */
export function ConfirmDialog({ trigger, title, description, confirmLabel, cancelLabel, destructive, onConfirm, open, onOpenChange }: {
  trigger?: ReactNode; title: ReactNode; description?: ReactNode; confirmLabel: ReactNode; cancelLabel: ReactNode;
  destructive?: boolean; onConfirm: () => void; open?: boolean; onOpenChange?: (o: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent onCloseAutoFocus={restoreFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
