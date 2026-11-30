"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Fragment } from "react";
import { familyIdFromPath, type SidebarFamily } from "./types";
import { VaultStatus } from "@/components/vault-forms";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

const UUID = /^[0-9a-f-]{36}$/i;
const KNOWN = ["dashboard", "documents", "people", "tree", "audit", "settings", "new"] as const;

/** Sticky top bar: sidebar toggle, breadcrumb derived from the pathname, vault lock state on the right. */
export function SiteHeader({ families }: { families: SidebarFamily[] }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const path = usePathname();
  const segs = path.split("/").filter(Boolean).slice(1); // drop locale
  const fid = familyIdFromPath(path);
  const label = (s: string, i: number) => {
    if ((KNOWN as readonly string[]).includes(s)) return t(s as (typeof KNOWN)[number]);
    if (s === "family") return t("families");
    if (UUID.test(s)) return segs[i - 1] === "family" ? (families.find((f) => f.id === fid)?.name ?? t("family")) : t("detail");
    return s;
  };
  const crumbs = segs.map((s, i) => ({ s, text: label(s, i), href: `/${locale}/${segs.slice(0, i + 1).join("/")}` }));
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 lg:px-6">
      <SidebarTrigger className="-ml-1 size-11 md:size-7" aria-label={t("toggleSidebar")} />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
      <Breadcrumb className="min-w-0 flex-1" aria-label={t("breadcrumb")}>
        <BreadcrumbList className="flex-nowrap">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <Fragment key={c.href}>
                {i > 0 && <BreadcrumbSeparator className={last ? undefined : "max-sm:hidden"} />}
                <BreadcrumbItem className={last ? "min-w-0" : "max-sm:hidden"}>
                  {last ? <BreadcrumbPage className="truncate">{c.text}</BreadcrumbPage> : <BreadcrumbLink asChild><Link href={c.href}>{c.text}</Link></BreadcrumbLink>}
                </BreadcrumbItem>
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <VaultStatus />
    </header>
  );
}
