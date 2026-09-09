import Link from "next/link";
import type { DemoScenario } from "@/lib/demo/loader";

const SCENARIOS: { key: DemoScenario; label: string }[] = [
  { key: "live", label: "In progress" },
  { key: "consensus", label: "Consensus reached" },
  { key: "disagreement", label: "Genuine disagreement" },
];

export function DemoBanner({ scenario }: { scenario: DemoScenario }) {
  return (
    <div className="border-b border-amber-600/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <span className="font-mono">
          <strong className="font-semibold">DEMO MODE</strong> — fixture data, not a live contract read. See
          docs/frontend.md for the fixture schema.
        </span>
        <div className="flex items-center gap-1">
          {SCENARIOS.map((s) => (
            <Link
              key={s.key}
              href={`/?demo=1&scenario=${s.key}`}
              className={[
                "rounded px-2 py-1 font-mono text-[11px] transition",
                s.key === scenario ? "bg-amber-500 text-ink-950" : "border border-amber-600/50 text-amber-300 hover:bg-amber-500/20",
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
