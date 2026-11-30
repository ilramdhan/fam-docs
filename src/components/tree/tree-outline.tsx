"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { Person } from "@/components/documents/shared";
import { graph } from "@/lib/person";
import { years } from "@/lib/tree-layout";

/** Screen-reader (and print) alternative to the graph: people grouped by generation, same selection as the graph. */
export function TreeOutline({ people, onSelect, selectedId, interactive = true }: {
  people: Person[]; onSelect: (id: string) => void; selectedId: string | null; interactive?: boolean;
}) {
  const t = useTranslations("Tree");
  const td = useTranslations("Docs");
  const live = useMemo(() => people.filter((p) => !p.deleted), [people]);
  const { groups, name, g } = useMemo(() => {
    const g = graph(live);
    const byId = new Map(live.map((p) => [p.id, p]));
    const groups = new Map<number, Person[]>();
    for (const p of live) groups.set(g.generations.get(p.id) ?? 0, [...(groups.get(g.generations.get(p.id) ?? 0) ?? []), p]);
    return { g, groups: [...groups].sort(([a], [b]) => a - b), name: (id: string) => byId.get(id)?.p?.name ?? td("list.locked") };
  }, [live, td]);
  const rel = (id: string) => {
    const bits = [
      [t("parents"), g.parents.get(id)], [t("spouses"), g.spouses.get(id)], [t("children"), g.children.get(id)],
    ].flatMap(([label, ids]) => (ids as string[]).length ? [`${label as string}: ${(ids as string[]).map(name).join(", ")}`] : []);
    return bits.join(" · ");
  };
  return (
    <div className="flex flex-col gap-6">
      {groups.map(([n, list]) => (
        <section key={n} aria-labelledby={`gen-${n}`} className="flex flex-col gap-2">
          <h2 id={`gen-${n}`} className="text-lg font-semibold tracking-tight">{t("generation", { n: n + 1 })}</h2>
          <ul className="flex flex-col gap-2">
            {list.map((p) => {
              const y = years(p.p), r = rel(p.id);
              const body = (
                <>
                  <span className="font-medium">{p.p?.name ?? td("list.locked")}{y && <span className="font-normal text-muted-foreground tabular-nums"> ({y})</span>}</span>
                  {r && <span className="block text-sm text-muted-foreground print:text-black">{r}</span>}
                </>
              );
              return (
                <li key={p.id}>
                  {interactive ? (
                    <button type="button" onClick={() => onSelect(p.id)} aria-current={selectedId === p.id ? "true" : undefined}
                      className="min-h-11 w-full rounded-lg border bg-card px-4 py-2 text-left transition-colors duration-150 hover:bg-accent aria-[current=true]:border-primary aria-[current=true]:bg-accent">
                      {body}
                    </button>
                  ) : <div className="rounded-lg border px-4 py-2">{body}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
