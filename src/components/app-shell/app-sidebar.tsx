"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail, useSidebar } from "@/components/ui/sidebar";
import { FamilySwitcher } from "./family-switcher";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { familyIdFromPath, type SidebarFamily, type SidebarUser } from "./types";

const LAST = "famdocs.lastFamily";
const noop = () => () => {};
const readLast = () => { try { return localStorage.getItem(LAST); } catch { return null; } };

/** Collapsible shell sidebar: family switcher (header), nav (content), user menu (footer). Render inside <SidebarProvider>. */
export function AppSidebar({ user, families }: { user: SidebarUser; families: SidebarFamily[] }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [path, setOpenMobile]); // close the mobile sheet after navigating
  const fid = familyIdFromPath(path);
  const last = useSyncExternalStore(noop, readLast, () => null);
  useEffect(() => { if (fid && families.some((f) => f.id === fid)) try { localStorage.setItem(LAST, fid); } catch { /* storage blocked: fall back to first family */ } }, [fid, families]);
  // Stable sidebar: URL family > last visited (validated) > first; no-family menu only when the user has none.
  const active = families.find((f) => f.id === fid) ?? families.find((f) => f.id === last) ?? families[0];
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader><FamilySwitcher families={families} current={active} /></SidebarHeader>
      <SidebarContent><NavMain family={active} /></SidebarContent>
      <SidebarFooter><NavUser user={user} /></SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
