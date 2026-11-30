import type { Role } from "@/lib/rbac";

export type SidebarFamily = { id: string; name: string; role: Role };
export type SidebarUser = { name: string; email: string };

/** Family id taken from the URL (undefined outside /family/<id>). Shared by sidebar + breadcrumb. */
export const familyIdFromPath = (path: string) => path.match(/\/family\/([0-9a-f-]{36})(?:\/|$)/i)?.[1];

export const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
