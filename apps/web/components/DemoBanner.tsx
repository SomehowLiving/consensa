import Link from "next/link";
import type { DemoScenario } from "@/lib/demo/loader";

const SCENARIOS: { key: DemoScenario; label: string }[] = [
  { key: "live", label: "In progress" },
  { key: "consensus", label: "Consensus reached" },
  { key: "disagreement", label: "Genuine disagreement" },
];

export function DemoBanner({ scenario }: { scenario: DemoScenario }) {
  return (
    <div className="border-b border-live/20 bg-live/[0.06] px-6 py-2.5 text-xs text-live">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="font-semibold">Demo mode</strong> — fixture data, not a live contract read.
        </span>
        <div className="flex items-center gap-1">
          {SCENARIOS.map((s) => (
            <Link
              key={s.key}
              href={`/console?demo=1&scenario=${s.key}`}
              className={[
                "rounded-md px-2 py-1 text-2xs font-medium transition-colors",
                s.key === scenario ? "bg-live text-surface" : "border border-live/25 text-live hover:bg-live/10",
              ].join(" ")}
            >
              {s.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
