import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One header pattern for every (app) page: optional back link, title, description, actions right (stacked on mobile). */
export function PageHeader({ title, description, actions, back }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string };
}) {
  return (
    <header className="flex flex-col gap-3 border-b pb-6">
      {back && (
        <Link href={back.href} className="tap -ml-1 gap-1 self-start rounded-lg pr-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />{back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{title}</h1>
          {description && <p className="max-w-prose text-base text-pretty text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2 max-sm:*:flex-1">{actions}</div>}
      </div>
    </header>
  );
}

/** Bordered content section with an h2; the app's one card style. */
export function Panel({ title, description, action, children, id, className, tone }: {
  title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; id?: string; className?: string; tone?: "danger";
}) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section aria-labelledby={title ? hid : undefined} className={cn("flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 shadow-xs sm:p-6", tone === "danger" && "border-destructive/40", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            {title && <h2 id={hid} className={cn("text-lg font-semibold tracking-tight", tone === "danger" && "text-destructive")}>{title}</h2>}
            {description && <p className="text-sm text-pretty text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
