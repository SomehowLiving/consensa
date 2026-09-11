"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * One IntersectionObserver per section, not one per element — "eyebrow
 * fades, then heading, then description, then the visualization" is real
 * choreography, but it's driven by a single visibility trigger and pure CSS
 * transition-delay on the children (RevealItem), not five independent
 * observers. Fires once and disconnects; scrolling back up doesn't replay it.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-state={visible ? "visible" : "hidden"} className={`group/reveal ${className ?? ""}`}>
      {children}
    </div>
  );
}

/** A single choreographed step inside a `Reveal` group — stagger with `delayMs`. */
export function RevealItem({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  return (
    <div
      className={`translate-y-[15px] opacity-0 transition-all duration-[600ms] ease-out group-data-[state=visible]/reveal:translate-y-0 group-data-[state=visible]/reveal:opacity-100 ${className ?? ""}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
}
