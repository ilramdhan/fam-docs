"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import gsap from "gsap";

/**
 * Seamless infinite marquee: two identical groups, track slides by exactly one group.
 * Without JS / under reduced motion it is a plain wrapped list (CSS in globals.css, keyed on data-live).
 * The duplicate group is aria-hidden + inert, so it is never read or focusable.
 */
export function Marquee({ items, reverse = false, seconds = 50, label, pauseLabel, repeat = 1 }: {
  items: ReactNode[]; reverse?: boolean; seconds?: number; label: string; pauseLabel: string;
  /** Times the list is repeated inside one group, so a short list still fills the row (extra copies are hidden from AT). */
  repeat?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false); // hover / focus-within
  const [anim, setAnim] = useState<Animation | null>(null);

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const el = root.current!, t = track.current!;
      el.dataset.live = "1";
      // Track = two identical groups; sliding exactly one group (-50%) loops seamlessly. Both ends of the path
      // show a whole group from the left edge, so the row starts full as long as one group is wider than the box.
      const a = t.animate({ transform: ["translateX(0)", "translateX(-50%)"] },
        { duration: seconds * 1000, iterations: Infinity, easing: "linear", direction: reverse ? "reverse" : "normal" });
      setAnim(a);
      let timer: number;
      const onScroll = () => { // a little faster while the page scrolls
        gsap.to(a, { playbackRate: 2.4, duration: 0.3, overwrite: true });
        clearTimeout(timer);
        timer = window.setTimeout(() => gsap.to(a, { playbackRate: 1, duration: 1, overwrite: true }), 140);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => { window.removeEventListener("scroll", onScroll); clearTimeout(timer); gsap.killTweensOf(a); a.cancel(); setAnim(null); delete el.dataset.live; };
    });
    return () => mm.revert();
  }, [reverse, seconds]);

  useEffect(() => { if (!anim) return; if (paused || held) anim.pause(); else anim.play(); }, [anim, paused, held]);

  const hold = (v: boolean) => () => setHeld(v);
  const toggle = () => setPaused((p) => !p);

  return (
    <div ref={root} className="marquee" onPointerEnter={hold(true)} onPointerLeave={hold(false)} onFocus={hold(true)} onBlur={hold(false)}>
      <div className="marquee-mask">
        <div ref={track} className="marquee-track">
          <ul aria-label={label} className="marquee-group">
            {items.map((n, i) => <li key={i}>{n}</li>)}
            {Array.from({ length: repeat - 1 }, (_, r) => items.map((n, i) => <li key={`${r}-${i}`} aria-hidden inert data-extra>{n}</li>))}
          </ul>
          <ul aria-hidden inert data-dup className="marquee-group">
            {Array.from({ length: repeat }, (_, r) => items.map((n, i) => <li key={`${r}-${i}`}>{n}</li>))}
          </ul>
        </div>
      </div>
      <div><button type="button" aria-pressed={paused} onClick={toggle}
        className="marquee-btn tap press mt-4 gap-2 rounded-full bg-secondary px-4 text-sm font-medium text-secondary-foreground">
        {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
        {pauseLabel}
      </button></div>
    </div>
  );
}
