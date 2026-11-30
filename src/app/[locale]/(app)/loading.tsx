import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";

// Instant feedback on navigation: mirrors PageHeader + stat row + two cards of the dashboard layout.
export default async function Loading() {
  const t = await getTranslations("Dashboard");
  return (
    <div className="flex flex-col gap-6" role="status" aria-busy="true">
      <span className="sr-only">{t("loading")}</span>
      <div className="flex flex-col gap-2 border-b pb-6"><Skeleton className="h-8 w-56" /><Skeleton className="h-5 w-80 max-w-full" /></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></div>
    </div>
  );
}
