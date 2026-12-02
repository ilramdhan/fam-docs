"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { cropRect, MAX_ZOOM } from "@/lib/crop";

const V = 256; // viewport CSS px
const STEP = 16; // keyboard pan, viewport px

/** Square crop step: drag / arrow keys pan, range zooms. onApply gets the crop rect in image pixels; zoom 1 + no pan = centered square. */
export function PhotoCrop({ bitmap, labels, onApply, onCancel }: {
  bitmap: ImageBitmap;
  labels: { title: string; hint: string; zoom: string; apply: string; cancel: string };
  onApply: (c: { x: number; y: number; size: number }) => void;
  onCancel: () => void;
}) {
  const { width: w, height: h } = bitmap;
  const [zoom, setZoom] = useState(1);
  const [ctr, setCtr] = useState({ x: w / 2, y: h / 2 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const crop = cropRect(w, h, zoom, ctr.x, ctr.y);

  useEffect(() => {
    const ctx = cv.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, V, V);
    ctx.drawImage(bitmap, crop.x, crop.y, crop.size, crop.size, 0, 0, V, V);
  }, [bitmap, crop.x, crop.y, crop.size]);

  const pan = (dx: number, dy: number) => { // viewport px → image px
    const k = crop.size / V;
    setCtr({ x: crop.x + crop.size / 2 - dx * k, y: crop.y + crop.size / 2 - dy * k });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag.current) return;
    pan(e.clientX - drag.current.x, e.clientY - drag.current.y);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onKey = (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    pan(d[0]!, d[1]!);
  };

  return (
    <div className="flex flex-col items-center gap-4" role="group" aria-label={labels.title}>
      <div tabIndex={0} role="application" aria-label={labels.hint} onKeyDown={onKey}
        className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <canvas ref={cv} width={V} height={V} style={{ width: V, height: V, touchAction: "none" }}
          className="max-w-full cursor-grab rounded-lg border bg-muted active:cursor-grabbing"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
          onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
      </div>
      <p className="text-sm text-muted-foreground">{labels.hint}</p>
      <label className="flex w-full max-w-64 flex-col gap-1 text-sm font-medium">
        {labels.zoom}
        <input type="range" min={1} max={MAX_ZOOM} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="h-11 w-full accent-primary" />
      </label>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>{labels.cancel}</Button>
        <Button type="button" onClick={() => onApply(crop)}>{labels.apply}</Button>
      </div>
    </div>
  );
}
