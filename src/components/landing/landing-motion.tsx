"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * All landing motion, driven by data attributes in the (server-rendered) page. Renders nothing.
 * Initial states are set here, never in CSS, so no-JS and reduced-motion users see everything.
 * Lenis + every ScrollTrigger live inside one matchMedia, so reverting it tears all of it down.
 */
export function LandingMotion({ locale }: { locale: string }) {
  useEffect(() => {
    const q = <T extends HTMLElement>(s: string) => gsap.utils.toArray<T>(s);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const lenis = new Lenis({ lerp: 0.1 });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (t: number) => lenis.raf(t * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      // Hero: words rise + fade on load, the rest fades up behind them.
      q("[data-hero-title]").forEach((el) =>
        SplitText.create(el, { type: "lines,words", mask: "lines", autoSplit: true,
          onSplit: (s) => gsap.from(s.words, { yPercent: 110, autoAlpha: 0, duration: 1, ease: "power4.out", stagger: 0.07 }) }));
      gsap.from(q("[data-hero-fade]"), { y: 24, autoAlpha: 0, duration: 0.9, ease: "power3.out", stagger: 0.12, delay: 0.35 });

      // Hero photo: inset reveal, then shrinks slightly as it scrolls out.
      q("[data-hero-photo]").forEach((el) => {
        gsap.fromTo(el, { clipPath: "inset(12% 12% 12% 12% round 28px)" },
          { clipPath: "inset(0% 0% 0% 0% round 28px)", duration: 1.3, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 92%", once: true } });
        gsap.to(el, { scale: 0.92, ease: "none", scrollTrigger: { trigger: el, start: "bottom 70%", end: "bottom top", scrub: true } });
      });

      // Photo parallax (inner box is taller than its frame).
      q("[data-parallax]").forEach((el) =>
        gsap.fromTo(el, { yPercent: -8 }, { yPercent: 8, ease: "none",
          scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } }));

      // Section headings: words rise out of a line mask.
      q("[data-split]").forEach((el) =>
        SplitText.create(el, { type: "lines,words", mask: "lines", autoSplit: true,
          onSplit: (s) => gsap.from(s.words, { yPercent: 110, duration: 0.9, ease: "power4.out", stagger: 0.05,
            scrollTrigger: { trigger: el, start: "top 88%", once: true } }) }));

      // Bento tiles: arrive in rows, ~60ms apart.
      ScrollTrigger.batch(q("[data-tile]"), {
        start: "top 92%", once: true, interval: 0.1,
        onEnter: (els) => gsap.fromTo(els, { y: 28, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out", stagger: 0.06, clearProps: "transform,opacity,visibility" }),
      });
      q("[data-tile]").forEach((el) => { if (el.getBoundingClientRect().top > innerHeight * 0.92) gsap.set(el, { autoAlpha: 0, y: 28 }); });

      // Statement: faded -> full ink with scroll.
      q("[data-fill]").forEach((el) =>
        SplitText.create(el, { type: "words", autoSplit: true,
          onSplit: (s) => gsap.fromTo(s.words, { opacity: 0.18 }, { opacity: 1, ease: "none", stagger: 0.1,
            scrollTrigger: { trigger: el, start: "top 80%", end: "bottom 45%", scrub: true } }) }));

      // Count-up (true values are in the markup already).
      q("[data-count]").forEach((el) => {
        const end = Number(el.dataset.count), o = { v: 0 };
        const fmt = new Intl.NumberFormat(locale);
        el.textContent = fmt.format(0);
        gsap.to(o, { v: end, duration: 1.8, ease: "power2.out", onUpdate: () => { el.textContent = fmt.format(Math.round(o.v)); },
          scrollTrigger: { trigger: el, start: "top 90%", once: true } });
      });

      // Footer wordmark rises into place.
      q("[data-rise]").forEach((el) =>
        gsap.fromTo(el, { yPercent: 40 }, { yPercent: 0, ease: "none",
          scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom bottom", scrub: true } }));

      return () => { gsap.ticker.remove(tick); lenis.destroy(); };
    });
    return () => mm.revert();
  }, [locale]);
  return null;
}
