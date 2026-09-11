"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Fades + lifts content in the first time it crosses into view, then leaves
 * it alone — a documentation page shouldn't re-animate every time someone
 * scrolls back up past a section. Disconnects its observer once triggered.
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
    <div
      ref={ref}
      className={`transition-all duration-700 ease-out ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"} ${className ?? ""}`}
    >
      {children}
    </div>
  );
}
