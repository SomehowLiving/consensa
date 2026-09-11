import Link from "next/link";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

const SIGNAL = {
  quant: "#F2B84A",
  aiA: "#4FA3FF",
  aiB: "#F2665A",
};

const STEPS = [
  {
    n: "1",
    title: "Market data",
    body: "All readers look at the same market and time window.",
    icon: <StackIcon />,
  },
  {
    n: "2",
    title: "Independent computation",
    body: "Three different methods compute separately.",
    icon: <BranchIcon />,
  },
  {
    n: "3",
    title: "Commit (blind)",
    body: "Each seals a hash on-chain. No one sees the others.",
    icon: <LockIcon />,
  },
  {
    n: "4",
    title: "Reveal & tally",
    body: "All reveal. The contract verifies and tallies.",
    icon: <CheckIcon />,
  },
  {
    n: "5",
    title: "Execute or record",
    body: "2 of 3 agree → trade. Otherwise → no trade, recorded either way.",
    icon: <BoltIcon />,
  },
];

const SIGNALS = [
  {
    color: SIGNAL.quant,
    name: "Quant signal",
    subtitle: "Deterministic formula",
    bullets: ["Strike / momentum calculation.", "Same inputs produce the same answer.", "Can't lie — it's math."],
  },
  {
    color: SIGNAL.aiA,
    name: "AI reader A",
    subtitle: "Momentum perspective",
    bullets: ["Independent LLM call.", "Instructed to argue the momentum case.", "Never sees B's answer first."],
  },
  {
    color: SIGNAL.aiB,
    name: "AI reader B",
    subtitle: "Mean-reversion perspective",
    bullets: ["Independent LLM call, different provider.", "Instructed to argue mean-reversion.", "Never sees A's answer first."],
  },
];

export default function HowItWorksPage() {
  return (
    <div className="relative">
      <AmbientBackdrop />

      <header className="border-b border-line/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 sm:px-10">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <span className="border-b border-accent pb-0.5 text-sm font-medium text-ink">How it works</span>
            <Link href="/proof" className="text-sm text-ink-muted hover:text-ink">
              Proof
            </Link>
            <Link
              href="/console"
              className="inline-flex items-center gap-1.5 rounded-pill border border-accent/50 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/10"
            >
              Launch console →
            </Link>
          </nav>
        </div>
      </header>

      {/* First viewport — the visual explanation */}
      <section className="mx-auto flex min-h-[calc(100vh-57px)] max-w-6xl flex-col justify-center px-6 py-16 sm:px-10">
        <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">How it works</span>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Three independent signals. One on-chain decision.
        </h1>

        <div className="mt-12 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/how-it-works-flow.png"
            alt="Quant, AI reader A, and AI reader B commit independently; 2 of 3 must agree before the contract trades, otherwise the window is recorded as no trade."
            className="mx-auto block w-full max-w-5xl"
            style={{
              maskImage: "radial-gradient(ellipse 50% 50% at center, black 66%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(ellipse 50% 50% at center, black 66%, transparent 100%)",
            }}
          />
        </div>

        <div className="mt-8 flex flex-col items-center gap-1.5 text-ink-faint">
          <ChevronDownIcon />
          <span className="text-2xs font-medium uppercase tracking-wide">Scroll to see the process</span>
        </div>
      </section>

      {/* Section 1 — The process */}
      <section className="mx-auto max-w-6xl px-6 py-28 sm:px-10">
        <div className="text-center">
          <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">The process</span>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            From market data to on-chain action.
          </h2>
          <p className="mt-2 text-sm text-ink-muted">Five steps. Fully on-chain. Nothing hidden.</p>
        </div>

        <div className="mt-20">
          <div className="relative hidden sm:block">
            <div className="absolute left-[10%] right-[10%] top-4 h-px bg-line-2" />
            <div className="relative grid grid-cols-5">
              {STEPS.map((step) => (
                <div key={step.n} className="flex justify-center">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line-2 bg-canvas font-mono text-xs text-ink-muted">
                    {step.n}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-10 sm:grid-cols-5 sm:gap-6">
            {STEPS.map((step) => (
              <div key={step.n} className="text-center">
                <div className="flex items-center justify-center gap-2 text-ink-faint sm:hidden">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line-2 font-mono text-2xs">
                    {step.n}
                  </span>
                </div>
                <div className="mt-2 flex justify-center text-ink-faint">{step.icon}</div>
                <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-[180px] text-sm leading-relaxed text-ink-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2 — Three independent signals */}
      <section className="mx-auto max-w-6xl px-6 py-28 sm:px-10">
        <div className="text-center">
          <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">
            Three independent signals
          </span>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Not three copies of one model.
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Each signal reads the same market differently, so agreement and disagreement both mean something.
          </p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {SIGNALS.map((s) => (
            <div
              key={s.name}
              className="rounded-card border border-line/70 bg-surface/70 p-6 shadow-card backdrop-blur-sm"
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
                style={{ backgroundColor: `${s.color}1f`, color: s.color }}
              >
                ●
              </span>
              <h3 className="mt-4 text-sm font-semibold text-ink">{s.name}</h3>
              <p className="mt-0.5 text-xs italic text-ink-muted">{s.subtitle}</p>
              <ul className="mt-4 space-y-2 border-t border-line/70 pt-4">
                {s.bullets.map((b) => (
                  <li key={b} className="flex gap-2 text-xs leading-relaxed text-ink-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3 — The outcome */}
      <section className="mx-auto max-w-6xl px-6 py-28 sm:px-10">
        <div className="text-center">
          <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">The outcome</span>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">A verifiable decision.</h2>
          <p className="mt-2 text-sm text-ink-muted">Every result is recorded on-chain — whether it trades or not.</p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-up/25 bg-up/[0.06] p-7 shadow-card">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-up/15 text-up">
                <ArrowUpRightIcon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold uppercase tracking-wide text-up">Trade</span>
            </div>
            <div className="mt-4 space-y-1.5 border-t border-up/15 pt-4 text-sm leading-relaxed text-ink-muted">
              <p>2 of 3 agree.</p>
              <p>Executor places the trade on DreamDEX.</p>
              <p>Result is logged on-chain.</p>
            </div>
          </div>
          <div className="rounded-card border border-line-2 bg-surface/70 p-7 shadow-card backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface2 text-ink-muted">
                <CloseIcon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold uppercase tracking-wide text-ink-muted">No trade</span>
            </div>
            <div className="mt-4 space-y-1.5 border-t border-line/70 pt-4 text-sm leading-relaxed text-ink-muted">
              <p>Below threshold.</p>
              <p>No trade is executed.</p>
              <p>The result is still recorded on-chain.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Final section */}
      <section className="mx-auto max-w-6xl px-6 py-28 text-center sm:px-10">
        <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Same market.
          <br />
          Clearer outcomes.
        </h2>
        <p className="mt-3 text-xs uppercase tracking-wide text-ink-faint">
          Blind inputs. On-chain consensus. Real outcomes.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/proof"
            className="rounded-pill border border-line-2 px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
          >
            View proof →
          </Link>
          <Link
            href="/console"
            className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
          >
            Launch console →
          </Link>
        </div>
      </section>

      <footer className="border-t border-line/60 px-6 py-10 sm:px-10">
        <div className="mx-auto max-w-6xl text-sm text-ink-faint">
          Consensa — event consensus infrastructure for DreamDEX Event Contracts.
        </div>
      </footer>
    </div>
  );
}

function StackIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <ellipse cx="8" cy="4" rx="5.5" ry="2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2.5 4v3.5c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V4" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2.5 7.5V11c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V7.5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function BranchIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <circle cx="3" cy="3" r="1.4" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="3" cy="13" r="1.4" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="13" cy="8" r="1.4" stroke="currentColor" strokeWidth="1.2" />
      <path d="M4.2 3.6L11.8 7.5M4.2 12.4L11.8 8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <rect x="3" y="7" width="10" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 7V4.8a3 3 0 0 1 6 0V7" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5.5 8.2L7.2 9.9L10.5 6.3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <path d="M8.5 2L4 9h3.2L6.5 14L12 6.5H8.8L8.5 2Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
      <path d="M4 6.5L8 10.5L12 6.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowUpRightIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M5 11L11 5M11 5H6.5M11 5V9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
