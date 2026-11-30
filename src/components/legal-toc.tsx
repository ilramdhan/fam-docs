"use client";

import { useEffect, useState } from "react";

/** "On this page" list with scroll-spy: highlights the last section whose heading has scrolled past the sticky header. */
export function LegalToc({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const onScroll = () => {
      const past = els.filter((e) => e.getBoundingClientRect().top <= 120);
      setActive((past.at(-1) ?? els[0])?.id);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [items]);
  return (
    <ol className="flex flex-col gap-1 border-l border-border text-sm text-muted-foreground">
      {items.map(({ id, label }) => (
        <li key={id}>
          <a href={`#${id}`} aria-current={active === id ? "location" : undefined}
            className="-ml-px block border-l border-transparent py-1 pl-4 hover:border-foreground hover:text-foreground aria-[current]:border-foreground aria-[current]:font-medium aria-[current]:text-foreground">
            {label}
          </a>
        </li>
      ))}
    </ol>
  );
}
