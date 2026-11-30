"use client";

import { FilePlus2, FileText, Home, Settings, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { SignOut } from "@/components/sign-out";
import { cn } from "@/lib/utils";

/** Dokumen/Tambah need a family: take it from the URL, else fall back to the /dashboard family picker. */
export function AppNav({ variant }: { variant: "bar" | "side" }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const path = usePathname();
  const fid = path.match(/\/family\/([0-9a-f-]{36})(?:\/|$)/i)?.[1];
  const base = `/${locale}`;
  const fam = fid ? `${base}/family/${fid}` : null;
  const items: { href: string; label: string; Icon: LucideIcon; active: boolean }[] = [
    { href: `${base}/dashboard`, label: t("dashboard"), Icon: Home, active: path.startsWith(`${base}/dashboard`) || (!!fam && path === `${fam}/dashboard`) },
    { href: fam ? `${fam}/documents` : `${base}/dashboard`, label: t("documents"), Icon: FileText, active: !!fam && path.startsWith(`${fam}/documents`) && !path.endsWith("/documents/new") },
    { href: fam ? `${fam}/documents/new` : `${base}/dashboard`, label: t("add"), Icon: FilePlus2, active: !!fam && path.endsWith("/documents/new") },
    { href: `${base}/family`, label: t("family"), Icon: Users, active: path === `${base}/family` || (!!fam && (path === fam || path.startsWith(`${fam}/people`) || path.startsWith(`${fam}/audit`))) },
    { href: `${base}/settings`, label: t("settings"), Icon: Settings, active: path.startsWith(`${base}/settings`) },
  ];
  const bar = variant === "bar";
  return (
    <nav aria-label={t("label")}
      className={bar
        ? "fixed inset-x-0 bottom-0 z-40 border-t bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
        : "sticky top-16 hidden h-[calc(100dvh-4rem)] w-56 shrink-0 flex-col gap-1 border-r py-8 pr-3 pl-4 md:flex lg:w-60"}>
      <ul className={bar ? "grid grid-cols-5" : "flex flex-col gap-1"}>
        {items.map(({ href, label, Icon, active }) => (
          <li key={label}>
            <Link href={href} aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center rounded-lg transition-colors duration-150",
                bar ? "min-h-14 flex-col justify-center gap-0.5 text-[11px] leading-tight" : "min-h-11 flex-row gap-3 px-3 text-sm hover:bg-accent/70",
                active ? cn("font-medium text-primary", !bar && "bg-accent shadow-[inset_3px_0_0_var(--color-highlight)]") : "text-muted-foreground hover:text-foreground",
              )}>
              <Icon className="size-6 md:size-5" strokeWidth={1.5} aria-hidden />
              <span className={bar ? "max-w-full truncate px-0.5" : undefined}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!bar && <SignOut full className="mt-auto w-full justify-start gap-3 px-3 text-muted-foreground" />}
    </nav>
  );
}
