"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

/** Horizontal bars, one hue (highlight). A visually hidden list mirrors the data for screen readers. */
export function CategoryChart({ data, label }: { data: { name: string; n: number }[]; label: string }) {
  const config = { n: { label, color: "var(--highlight)" } } satisfies ChartConfig;
  return (
    <>
      <ChartContainer config={config} className="w-full" style={{ height: Math.max(160, data.length * 36 + 24) }} aria-hidden>
        <BarChart accessibilityLayer={false} data={data} layout="vertical" margin={{ left: 0, right: 8 }}>
          <CartesianGrid horizontal={false} />
          <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={110} />
          <XAxis type="number" allowDecimals={false} hide />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
          <Bar dataKey="n" fill="var(--color-n)" radius={4} />
        </BarChart>
      </ChartContainer>
      <ul className="sr-only">{data.map((d) => <li key={d.name}>{d.name}: {d.n}</li>)}</ul>
    </>
  );
}
