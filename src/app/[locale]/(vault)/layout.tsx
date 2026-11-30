import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth-shell";

export default async function VaultLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  return <AuthShell locale={(await params).locale}>{children}</AuthShell>;
}
