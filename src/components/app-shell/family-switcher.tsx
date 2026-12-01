"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CreateFamilyDialog } from "@/components/family/create-family";
import { Logo } from "@/components/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { DEMO } from "@/lib/demo";
import type { SidebarFamily } from "./types";

export function FamilySwitcher({ families, current }: { families: SidebarFamily[]; current?: SidebarFamily }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const { isMobile } = useSidebar();
  const [create, setCreate] = useState(false);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground" aria-label={t("switchFamily")}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Logo size={20} /></div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{current?.name ?? "FamDocs"}</span>
                <span className="truncate text-xs">{current ? "FamDocs" : t("noFamily")}</span>
              </div>
              <ChevronsUpDown className="ml-auto" aria-hidden />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" align="start" side={isMobile ? "bottom" : "right"} sideOffset={4}>
            <DropdownMenuLabel className="text-xs text-muted-foreground">{t("families")}</DropdownMenuLabel>
            <DropdownMenuGroup>
              {families.map((f) => (
                <DropdownMenuItem key={f.id} asChild>
                  <Link href={`/${locale}/family/${f.id}/dashboard`}>
                    <span className="flex-1 truncate">{f.name}</span>
                    {f.id === current?.id && <Check aria-hidden />}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            {!DEMO && <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setCreate(true)}><Plus aria-hidden />{t("createFamily")}</DropdownMenuItem>
            </DropdownMenuGroup>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
        <CreateFamilyDialog open={create} onOpenChange={setCreate} />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
