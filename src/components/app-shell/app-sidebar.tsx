"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail, useSidebar } from "@/components/ui/sidebar";
import { FamilySwitcher } from "./family-switcher";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { familyIdFromPath, type SidebarFamily, type SidebarUser } from "./types";

/** Collapsible shell sidebar: family switcher (header), nav (content), user menu (footer). Render inside <SidebarProvider>. */
export function AppSidebar({ user, families }: { user: SidebarUser; families: SidebarFamily[] }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [path, setOpenMobile]); // close the mobile sheet after navigating
  const fid = familyIdFromPath(path);
  const active = fid ? families.find((f) => f.id === fid) : undefined;
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader><FamilySwitcher families={families} current={active ?? families[0]} /></SidebarHeader>
      <SidebarContent><NavMain family={active} /></SidebarContent>
      <SidebarFooter><NavUser user={user} /></SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
