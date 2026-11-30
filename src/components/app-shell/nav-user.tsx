"use client";

import { ChevronsUpDown, Languages, LogOut, Monitor, Moon, Sun, UserCog } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { routing } from "@/i18n/routing";
import { authClient } from "@/lib/auth-client";
import * as vault from "@/lib/crypto/session";
import { initials, type SidebarUser } from "./types";

export function NavUser({ user }: { user: SidebarUser }) {
  const t = useTranslations("Nav");
  const tt = useTranslations("Theme");
  const tl = useTranslations("Legal");
  const locale = useLocale();
  const router = useRouter();
  const path = usePathname();
  const { theme, setTheme } = useTheme();
  const { isMobile } = useSidebar();
  const [busy, setBusy] = useState(false);
  const next = routing.locales.find((l) => l !== locale) ?? locale;
  const signOut = async () => {
    setBusy(true);
    vault.lock();
    await authClient.signOut().catch(() => undefined);
    router.replace(`/${locale}/sign-in`);
    router.refresh();
  };
  const who = (
    <>
      <Avatar className="size-8 rounded-lg"><AvatarFallback className="rounded-lg">{initials(user.name)}</AvatarFallback></Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{user.name}</span>
        <span className="truncate text-xs">{user.email}</span>
      </div>
    </>
  );
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground" aria-label={t("account")}>
              {who}<ChevronsUpDown className="ml-auto" aria-hidden />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="end" sideOffset={4}>
            <DropdownMenuLabel className="p-0 font-normal"><div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">{who}</div></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild><Link href={`/${locale}/settings`}><UserCog aria-hidden />{t("settings")}</Link></DropdownMenuItem>
              {/* Same path, other locale; client router keeps the in-memory vault unlocked. */}
              <DropdownMenuItem onClick={() => router.push(path.replace(new RegExp(`^/${locale}(?=/|$)`), `/${next}`))}>
                <Languages aria-hidden />{t("language")}: {next.toUpperCase()}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{t("theme")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="light"><Sun aria-hidden />{tt("light")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark"><Moon aria-hidden />{tt("dark")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system"><Monitor aria-hidden />{tt("system")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild><Link href={`/${locale}/privacy`}>{tl("privacy")}</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href={`/${locale}/terms`}>{tl("terms")}</Link></DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={busy} onClick={signOut}><LogOut aria-hidden />{t("signOut")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
