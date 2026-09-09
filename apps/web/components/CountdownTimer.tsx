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
    <div className="flex flex-col gap-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-ink-faint">{label}</span>
      <span
        className={[
          "font-mono text-2xl font-medium tabular-nums",
          isClosed ? "text-ink-faint" : isClosing ? "text-live" : "text-ink",
        ].join(" ")}
      >
        {isClosed ? "Closed" : formatCountdown(remaining)}
      </span>
    </div>
  );
}
