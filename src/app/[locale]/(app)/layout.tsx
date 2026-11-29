import Link from "next/link";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { VaultStatus } from "@/components/vault-forms";

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params; // validated by the [locale] layout (notFound otherwise)
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4">
      <header className="flex items-center justify-between gap-2 py-4">
        <Link href={`/${locale}`} className="font-semibold">FamDocs</Link>
        <div className="flex items-center gap-2"><VaultStatus /><LocaleSwitcher /><ThemeToggle /></div>
      </header>
      <main className="flex-1 pb-12">{children}</main>
    </div>
  );
}
