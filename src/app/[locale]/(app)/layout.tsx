import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { SiteHeader } from "@/components/app-shell/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { myFamilies } from "@/server/family";
import { getSession } from "@/server/session";

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params; // validated by the [locale] layout (notFound otherwise)
  // SPEC §9: policy version bumped since sign-up → re-consent first. Signed-out users are left to the pages' own requireSession.
  const s = await getSession();
  if (s && s.user.pdpConsentVersion !== PDP_CONSENT_VERSION) redirect(`/${locale}/consent`);
  const t = await getTranslations({ locale, namespace: "Nav" });
  const families = s ? (await myFamilies(s.user.id)).map(({ id, name, role }) => ({ id, name, role })) : [];
  return (
    <SidebarProvider>
      <a href="#main" className="sr-only z-50 rounded-lg bg-background p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("skip")}</a>
      <AppSidebar user={{ name: s?.user.name ?? "", email: s?.user.email ?? "" }} families={families} />
      <SidebarInset>
        <SiteHeader families={families} />
        <main id="main" tabIndex={-1} className="@container/main flex-1 scroll-mt-16 px-4 py-6 outline-none lg:px-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
