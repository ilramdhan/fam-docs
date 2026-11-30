"use client";

import "@xyflow/react/dist/style.css";
import {
  Controls, getNodesBounds, getViewportForBounds, Handle, Panel, Position, ReactFlow, useReactFlow,
  type Edge, type Node, type NodeProps, type NodeTypes,
} from "@xyflow/react";
import { ImageDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { memo, useMemo, useState } from "react";
import { initials } from "@/components/app-shell/types";
import type { Person } from "@/components/documents/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { layoutTree, years } from "@/lib/tree-layout";
import { cn } from "@/lib/utils";

type PersonData = { id: string; name: string; years: string; photo?: string; selected: boolean; label: string; onSelect: (id: string) => void };
type PersonNodeT = Node<PersonData, "person">;

const hidden = "pointer-events-none !size-0 !min-h-0 !min-w-0 !border-0 !opacity-0";

const PersonNode = memo(function PersonNode({ data }: NodeProps<PersonNodeT>) {
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className={hidden} />
      <button type="button" aria-label={data.label} aria-current={data.selected ? "true" : undefined} onClick={() => data.onSelect(data.id)}
        className={cn("pointer-events-auto flex h-full w-full items-center gap-2 rounded-xl border bg-card p-2 text-left text-card-foreground shadow-xs transition-colors duration-150 hover:bg-accent",
          data.selected && "border-primary ring-2 ring-primary")}>
        <Avatar>{data.photo && <AvatarImage src={data.photo} alt="" />}<AvatarFallback>{initials(data.name)}</AvatarFallback></Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{data.name}</span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">{data.years || " "}</span>
        </span>
      </button>
      <Handle type="source" position={Position.Bottom} isConnectable={false} className={hidden} />
    </>
  );
});

const UnionNode = memo(function UnionNode() {
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className={hidden} />
      <Handle type="source" position={Position.Bottom} isConnectable={false} className={hidden} />
    </>
  );
});

const nodeTypes: NodeTypes = { person: PersonNode, union: UnionNode };

function ExportPng({ label, error }: { label: string; error: string }) {
  const { getNodes } = useReactFlow();
  const [state, setState] = useState<"idle" | "busy" | "fail">("idle");
  const run = async () => {
    const el = document.querySelector<HTMLElement>(".react-flow__viewport");
    const nodes = getNodes();
    if (!el || nodes.length === 0) return;
    setState("busy");
    try {
      const { toPng } = await import("html-to-image"); // only loaded on click
      const b = getNodesBounds(nodes);
      const w = Math.round(b.width + 80), h = Math.round(b.height + 80);
      const vp = getViewportForBounds(b, w, h, 0.5, 2, 0.05);
      const url = await toPng(el, {
        width: w, height: h, pixelRatio: 2,
        backgroundColor: getComputedStyle(el.closest(".react-flow")!).backgroundColor,
        style: { width: `${w}px`, height: `${h}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
      });
      const a = document.createElement("a");
      a.download = "family-tree.png"; a.href = url; a.click();
      setState("idle");
    } catch { setState("fail"); }
  };
  return (
    <Panel position="top-left" className="flex flex-col gap-1">
      <Button type="button" variant="outline" className="h-11 bg-card" disabled={state === "busy"} onClick={() => void run()}>
        <ImageDown data-icon="inline-start" aria-hidden />{label}
      </Button>
      <p role="alert" className="rounded bg-card px-2 text-sm text-destructive empty:hidden">{state === "fail" ? error : ""}</p>
    </Panel>
  );
}

export default function TreeGraph({ people, selectedId, onSelect }: { people: Person[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const t = useTranslations("Tree");
  const td = useTranslations("Docs");
  const { resolvedTheme } = useTheme();
  const layout = useMemo(() => layoutTree(people), [people]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const nodes = useMemo<Node[]>(() => layout.nodes.map((n) => {
    if (n.type === "union") return { ...n, selectable: false, focusable: false, draggable: false };
    const p = byId.get(n.id);
    const name = p?.p?.name ?? td("list.locked"), y = years(p?.p);
    return { ...n, draggable: false, focusable: false, data: { id: n.id, name, years: y, photo: p?.p?.photo, selected: n.id === selectedId, onSelect, label: t("nodeLabel", { name, years: y || "—" }) } satisfies PersonData };
  }), [layout, byId, selectedId, onSelect, t, td]);
  const edges = useMemo<Edge[]>(() => layout.edges.map((e) => ({ ...e, type: "smoothstep", focusable: false, selectable: false })), [layout]);
  const sig = layout.nodes.map((n) => `${n.id}${n.position.x}${n.position.y}`).join("|");
  return (
    <ReactFlow key={sig} nodes={nodes} edges={edges} nodeTypes={nodeTypes} forceColorMode={resolvedTheme === "dark" ? "dark" : "light"}
      fitView fitViewOptions={{ padding: 0.2, minZoom: 0.62, maxZoom: 1 }} minZoom={0.1} maxZoom={2}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}
      aria-label={t("graphLabel")} style={{ backgroundColor: "var(--card)" }}
      ariaLabelConfig={{
        "controls.ariaLabel": t("controls"), "controls.zoomIn.ariaLabel": t("zoomIn"), "controls.zoomOut.ariaLabel": t("zoomOut"), "controls.fitView.ariaLabel": t("fit"),
      }}>
      <Controls showInteractive={false} className="[&_button]:size-11! [&_svg]:size-5! [&_svg]:max-w-none!" />
      <ExportPng label={t("exportPng")} error={t("exportFailed")} />
    </ReactFlow>
  );
}
