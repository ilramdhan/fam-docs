"use client";

import { ChevronRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { CreateFamilyDialog } from "@/components/family/create-family";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { initials } from "@/components/app-shell/types";
import { DEMO } from "@/lib/demo";
import type { Role } from "@/lib/rbac";

export function FamilyList({ items }: { items: { id: string; name: string; role: Role; status: string }[] }) {
  const t = useTranslations("Family");
  const locale = useLocale();
  const create = !DEMO && (
    <CreateFamilyDialog trigger={<Button><Plus data-icon="inline-start" aria-hidden />{t("create.submit")}</Button>} />
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("list.title")} description={t("list.intro")} actions={items.length > 0 ? create : undefined} />
      {items.length === 0 ? (
        <EmptyState icon={Users} title={t("list.emptyTitle")} description={t("list.empty")} action={create} />
      ) : (
        <ul className="grid gap-4 @xl/main:grid-cols-2 @5xl/main:grid-cols-3">
          {items.map((x) => (
            <li key={x.id}>
              <Card className="relative h-full transition-colors duration-150 has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50 hover:bg-accent/50">
                <CardHeader className="grid-cols-[auto_1fr_auto] items-center gap-x-3">
                  <Avatar size="lg" className="row-span-2"><AvatarFallback>{initials(x.name)}</AvatarFallback></Avatar>
                  <CardTitle className="col-start-2 truncate">
                    {/* Stretched link: whole card is clickable, one tab stop. Pending members land on their fingerprint screen. */}
                    <Link href={x.status === "pending_key" ? `/${locale}/family/${x.id}` : `/${locale}/family/${x.id}/dashboard`} className="outline-none after:absolute after:inset-0">{x.name}</Link>
                  </CardTitle>
                  <CardDescription className="col-start-2 flex flex-wrap gap-1.5">
                    <Badge variant="brand">{t(`roles.${x.role}`)}</Badge>
                    <Badge variant={x.status === "pending_key" ? "warning" : "success"}>{t(`status.${x.status === "pending_key" ? "pending_key" : "active"}`)}</Badge>
                  </CardDescription>
                  <CardAction className="col-start-3 row-span-2 self-center"><ChevronRight className="size-4 text-muted-foreground" aria-hidden /></CardAction>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
