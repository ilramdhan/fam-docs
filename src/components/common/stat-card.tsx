import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** KPI tile: label, big value, optional icon + hint + children (e.g. Progress). `href` makes the whole card a link; `tone` colors the value. */
export function StatCard({ label, value, hint, icon: Icon, href, tone, children }: {
  label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; href?: string; tone?: "warning" | "danger"; children?: ReactNode;
}) {
  const color = tone === "danger" ? "text-destructive" : tone === "warning" ? "text-warning" : undefined;
  const card = (
    <Card className={cn("h-full", href && "transition-colors duration-150 hover:bg-accent", tone === "danger" && "border-destructive/40", tone === "warning" && "border-warning/40")}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        {Icon && <Icon className={cn("size-4 text-muted-foreground", color)} aria-hidden />}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className={cn("text-3xl font-semibold tracking-tight tabular-nums", color)}>{value}</div>
        {children}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">{card}</Link> : card;
}
