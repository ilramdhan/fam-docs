"use client";

import { Cake, Flower2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { usePeople, type PersonRow } from "@/components/documents/shared";
import { useFamilyKey } from "@/components/family-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ANNIVERSARY_KINDS, upcoming, wantedMonthDay, type AnniversaryKind } from "@/lib/anniversaries";
import type { GrantB64 } from "@/lib/crypto/keys";
import { DEMO } from "@/lib/demo";
import { utcToday } from "@/lib/reminders";
import { setPersonReminder } from "@/server/actions/documents";

type Stored = { personId: string; kind: AnniversaryKind; monthDay: string };

/**
 * People page card: next 30 days of birthdays / death anniversaries, computed here from decrypted profiles (zero server
 * data). Managers can opt a person in to email reminders; only MM-DD + kind is sent. Stored rows that no longer match
 * the profile (date edited / person died) are corrected or removed when a manager opens this page.
 */
export function UpcomingDates({ familyId, grant, rows, stored, manage }: {
  familyId: string; grant: GrantB64; rows: PersonRow[]; stored: Stored[]; manage: boolean;
}) {
  const t = useTranslations("Reminders.anniversary");
  const locale = useLocale();
  const router = useRouter();
  const { key } = useFamilyKey(familyId, grant); // the table above renders the grant gate, if any
  const decrypted = usePeople(key, rows);
  const people = useMemo(() => (decrypted ?? []).filter((x) => !x.deleted && x.p), [decrypted]);
  const today = utcToday();
  const list = useMemo(() => upcoming(people, today), [people, today]);
  const on = useMemo(() => new Map(stored.map((s) => [`${s.personId}|${s.kind}`, s.monthDay])), [stored]);
  const [busy, setBusy] = useState("");
  const canEmail = manage && !DEMO;

  const save = async (personId: string, kind: AnniversaryKind, monthDay: string | null) => {
    setBusy(`${personId}|${kind}`);
    try {
      const r = await setPersonReminder({ familyId, personId, kind, monthDay });
      if ("error" in r) throw new Error(r.error);
      toast.success(t("saved"));
      router.refresh();
    } catch { toast.error(t("error")); } finally { setBusy(""); }
  };

  // Self-heal stale month-days (profile edited since opt-in, or person died → no birthday). Only touches existing
  // opt-in rows; never creates one. Silent: the manager already opted in.
  useEffect(() => {
    if (!canEmail || !decrypted) return;
    const byId = new Map(decrypted.map((x) => [x.id, x]));
    const fixes = stored.flatMap((s) => {
      const x = byId.get(s.personId);
      if (!x || x.deleted || !x.p) return []; // deleted: server drops the row; unreadable here: leave it alone
      const want = wantedMonthDay(x.p, s.kind);
      return want === s.monthDay ? [] : [setPersonReminder({ familyId, personId: s.personId, kind: s.kind, monthDay: want })];
    });
    // refresh only on success: a refused fix must not loop (refresh → new `stored` → effect again)
    if (fixes.length) void Promise.allSettled(fixes).then((r) => { if (r.some((x) => x.status === "fulfilled" && "ok" in x.value)) router.refresh(); });
  }, [decrypted, stored, canEmail, familyId, router]);

  if (!key || !decrypted) return null;
  const name = (id: string) => people.find((x) => x.id === id)?.p?.name ?? "";
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const toggles = people.flatMap((x) => ANNIVERSARY_KINDS.map((kind) => ({ x, kind, md: wantedMonthDay(x.p, kind) })))
    .filter((r) => r.md !== null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {list.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : (
          <ul className="flex flex-col divide-y text-sm">
            {list.map((u) => {
              const Icon = u.kind === "birthday" ? Cake : Flower2;
              return (
                <li key={`${u.id}|${u.kind}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{name(u.id)}</span>
                      <span className="text-muted-foreground"> · {t(u.kind)}{u.years > 0 && ` · ${u.kind === "birthday" ? t("turns", { n: u.years }) : t("since", { n: u.years })}`}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <time dateTime={u.on} className="text-xs text-muted-foreground tabular-nums">{day.format(new Date(`${u.on}T00:00:00Z`))}</time>
                    <Badge variant={u.days === 0 ? "brand" : "neutral"}>{u.days === 0 ? t("today") : t("inDays", { n: u.days })}</Badge>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {canEmail && toggles.length > 0 && (
          <details className="rounded-lg border p-3 text-sm">
            <summary className="tap flex cursor-pointer items-center font-medium">{t("emailTitle")}</summary>
            <p className="mt-2 text-muted-foreground">{t("emailIntro")}</p>
            <ul className="mt-3 flex flex-col gap-1">
              {toggles.map(({ x, kind, md }) => {
                const k = `${x.id}|${kind}`, sid = `rem-${x.id}-${kind}`;
                return (
                  <li key={k} className="flex min-h-11 items-center justify-between gap-3">
                    <Label htmlFor={sid} className="min-h-11 min-w-0 flex-1 font-normal">
                      <span className="truncate">{x.p!.name}</span>
                      <span className="text-muted-foreground"> · {t(kind)}</span>
                    </Label>
                    <Switch id={sid} checked={on.has(k)} disabled={busy === k} aria-label={t("emailFor", { kind: t(kind), name: x.p!.name })}
                      onCheckedChange={(c) => void save(x.id, kind, c ? md : null)} />
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
