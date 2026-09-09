"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/format";

interface CountdownTimerProps {
  /** unix seconds this phase closes at */
  targetUnixSeconds: number;
  label: string;
}

export function CountdownTimer({ targetUnixSeconds, label }: CountdownTimerProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const remaining = targetUnixSeconds - Math.floor(now / 1000);
  const isClosing = remaining <= 30 && remaining > 0;
  const isClosed = remaining <= 0;

  return (
    <div className="flex flex-col">
      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-400">{label}</span>
      <span
        className={[
          "font-mono text-3xl font-semibold tabular-nums",
          isClosed ? "text-ink-400" : isClosing ? "text-amber-400" : "text-ink-100",
        ].join(" ")}
      >
        {isClosed ? "closed" : formatCountdown(remaining)}
      </span>
    </div>
  );
}
