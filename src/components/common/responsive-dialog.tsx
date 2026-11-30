"use client";

import type { ReactNode } from "react";
import { restoreFocus } from "@/components/common/restore-focus";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";

type Props = {
  open?: boolean; onOpenChange?: (o: boolean) => void;
  trigger?: ReactNode; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode;
};

// Body scrolls, header/footer stay put. Forms that own their buttons mark them with <FormActions>, pinned here.
const body = "min-h-0 flex-1 overflow-y-auto [&_[data-slot=form-actions]]:sticky [&_[data-slot=form-actions]]:bottom-0 [&_[data-slot=form-actions]]:z-10 [&_[data-slot=form-actions]]:border-t [&_[data-slot=form-actions]]:bg-background [&_[data-slot=form-actions]]:py-3";

/** Dialog on md+, bottom Drawer on mobile. Title is always rendered (a11y). */
export function ResponsiveDialog({ open, onOpenChange, trigger, title, description, children, footer }: Props) {
  const desktop = useMediaQuery("(min-width: 768px)");
  return desktop ? (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="flex max-h-[90dvh] flex-col" onCloseAutoFocus={restoreFocus}>
        <DialogHeader className="shrink-0">
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        <div className={`${body} -mx-6 px-6`}>{children}</div>
        {footer && <DialogFooter className="shrink-0">{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  ) : (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {trigger && <DrawerTrigger asChild>{trigger}</DrawerTrigger>}
      <DrawerContent onCloseAutoFocus={restoreFocus}>
        <DrawerHeader className="shrink-0 text-left">
          <DrawerTitle>{title}</DrawerTitle>
          {description ? <DrawerDescription>{description}</DrawerDescription> : <DrawerDescription className="sr-only">{title}</DrawerDescription>}
        </DrawerHeader>
        <div className={`${body} px-4`}>{children}</div>
        {footer && <DrawerFooter className="shrink-0">{footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  );
}
