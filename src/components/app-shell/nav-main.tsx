"use client";

import { FileText, Home, Network, ScrollText, Settings, Users, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { can } from "@/lib/rbac";
import type { SidebarFamily } from "./types";

export function NavMain({ family }: { family?: SidebarFamily }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const path = usePathname();
  const base = `/${locale}`;
  const fam = family ? `${base}/family/${family.id}` : null;
  type Item = { href: string; label: string; Icon: LucideIcon; active: boolean };
  const familyItems: Item[] = fam ? [
    { href: `${fam}/dashboard`, label: t("dashboard"), Icon: Home, active: path === `${fam}/dashboard` },
    { href: `${fam}/documents`, label: t("documents"), Icon: FileText, active: path.startsWith(`${fam}/documents`) },
    { href: `${fam}/people`, label: t("people"), Icon: UsersRound, active: path.startsWith(`${fam}/people`) },
    { href: `${fam}/tree`, label: t("tree"), Icon: Network, active: path.startsWith(`${fam}/tree`) },
    { href: fam, label: t("members"), Icon: Users, active: path === fam },
    ...(can(family!.role, "audit.read") ? [{ href: `${fam}/audit`, label: t("audit"), Icon: ScrollText, active: path.startsWith(`${fam}/audit`) }] : []),
  ] : [
    { href: `${base}/dashboard`, label: t("dashboard"), Icon: Home, active: path.startsWith(`${base}/dashboard`) },
    { href: `${base}/family`, label: t("families"), Icon: Users, active: path === `${base}/family` },
  ];
  const general: Item[] = [{ href: `${base}/settings`, label: t("settings"), Icon: Settings, active: path.startsWith(`${base}/settings`) }];
  const group = (label: string, items: Item[]) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map(({ href, label: l, Icon, active }) => (
          <SidebarMenuItem key={href}>
            <SidebarMenuButton asChild isActive={active} tooltip={l} className="max-md:h-11">
              <Link href={href} aria-current={active ? "page" : undefined}><Icon aria-hidden /><span>{l}</span></Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
  return (
    <nav aria-label={t("label")} className="flex flex-col">
      {group(family?.name ?? t("platform"), familyItems)}
      {group(t("account"), general)}
    </nav>
  );
}
