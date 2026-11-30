import { redirect } from "next/navigation";
import { z } from "zod";

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ renew?: string }> };

/** Legacy route: creating/renewing now happens in a dialog. `?renew=<id>` lands on that document's detail page. */
export default async function Page({ params, searchParams }: P) {
  const [{ locale, id }, { renew }] = await Promise.all([params, searchParams]);
  const base = `/${encodeURIComponent(locale)}/family/${encodeURIComponent(id)}/documents`;
  redirect(renew && z.uuid().safeParse(renew).success ? `${base}/${renew}` : `${base}?new=1`);
}
