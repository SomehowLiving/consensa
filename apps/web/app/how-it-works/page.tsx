import Link from "next/link";
import type { CSSProperties } from "react";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { Reveal, RevealItem } from "@/components/Reveal";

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
    body: "Each signal hashes on-chain. No one sees the others.",
    icon: <LockIcon />,
  },
  {
    n: "4",
    title: "Reveal & tally",
    body: "All reveal, contract verifies and tallies.",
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
    description: "A pricing formula, not AI. Reused, tested strike/momentum math from DreamDEX's bot kit.",
    bullets: ["Deterministic", "Same inputs, same answer", "Can't lie"],
  },
  {
    color: SIGNAL.aiA,
    name: "AI reader A",
    description: "Independent LLM call, instructed to argue the momentum case.",
    bullets: ["Different provider", "Momentum perspective", "No access to other signals before commit"],
  },
  {
    color: SIGNAL.aiB,
    name: "AI reader B",
    description: "Independent LLM call, instructed to argue the mean-reversion case.",
    bullets: ["Different provider", "Mean-reversion perspective", "No access to other signals before commit"],
  },
];

const CONTAINER = "mx-auto max-w-7xl px-6 sm:px-10 lg:px-16";

export default function HowItWorksPage() {
  return (
    <div className="relative">
      <AmbientBackdrop />

      <header className="relative z-10">
        <div className={`flex items-center justify-between py-5 ${CONTAINER}`}>
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <Link href="/documentation" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              Documentation
            </Link>
            <span className="hidden border-b border-accent pb-0.5 text-sm font-medium text-ink sm:inline">
              How it works
            </span>
            <Link href="/proof" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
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

      {/* 1 — Hero / consensus visualization. Top-anchored: the copy sits
          right under the nav, the diagram fills the remaining space and its
          own bottom edge approaches the section's bottom, so nothing here
          reads as centered-with-empty-margins on either side. */}
      <section className="relative">
        <span className="absolute right-6 top-0 hidden text-right text-2xs leading-relaxed tracking-wide text-ink-faint sm:right-10 sm:block lg:right-16">
          EVENT CONSENSUS
          <br />
          INFRASTRUCTURE
          <br />
          FOR DREAMDEX
        </span>

        <Reveal className={`flex min-h-[70vh] flex-col sm:min-h-[88vh] ${CONTAINER}`}>
          <RevealItem delayMs={0}>
            <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">How it works</span>
          </RevealItem>
          <RevealItem delayMs={90}>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
              Different signals.
              <br />
              One decision.
            </h1>
          </RevealItem>
          <RevealItem delayMs={180}>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-muted">
              Three independent readings of the same market, committed blind on-chain. Two must agree before
              anything trades.
            </p>
          </RevealItem>

          <RevealItem delayMs={280} className="flex flex-1 items-center justify-center py-6 sm:items-end sm:pt-4">
            {/* Mobile: the wide diagram shrinks to illegible icons, so this is
                a genuinely different, vertically-stacked representation of
                the same flow — not the desktop image scaled down. */}
            <div className="flex w-full max-w-xs flex-col items-center gap-2.5 sm:hidden">
              <SignalPill color={SIGNAL.quant} label="Quant" />
              <SignalPill color={SIGNAL.aiA} label="AI reader A" />
              <SignalPill color={SIGNAL.aiB} label="AI reader B" />
              <ChevronDownIcon className="my-0.5 h-3.5 w-3.5 text-ink-faint" />
              <span className="rounded-pill border border-accent/40 bg-accent/10 px-4 py-2 text-xs font-semibold tracking-wide text-ink">
                2 OF 3 AGREE
              </span>
              <ChevronDownIcon className="my-0.5 h-3.5 w-3.5 text-ink-faint" />
              <div className="flex gap-2">
                <span className="rounded-pill bg-up/15 px-3.5 py-1.5 text-2xs font-semibold uppercase tracking-wide text-up">
                  Trade
                </span>
                <span className="rounded-pill bg-surface2 px-3.5 py-1.5 text-2xs font-semibold uppercase tracking-wide text-ink-muted">
                  No trade
                </span>
              </div>
            </div>

            {/* Desktop: the real diagram, cropped to its own content band
                (the source artwork has a lot of dark negative space
                top/bottom by design) so it reads as dense content right
                below the description, not more empty space that happens to
                be part of an image. */}
            <div
              className="hidden w-full max-w-5xl overflow-hidden sm:block"
              style={{
                aspectRatio: "1536 / 760",
                maskImage: "radial-gradient(ellipse 50% 50% at center, black 60%, transparent 100%)",
                WebkitMaskImage: "radial-gradient(ellipse 50% 50% at center, black 60%, transparent 100%)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/how-it-works-flow.png"
                alt="Quant, AI reader A, and AI reader B commit independently; 2 of 3 must agree before the contract trades, otherwise the window is recorded as no trade."
                className="h-full w-full object-cover"
                style={{ objectPosition: "center 42%" }}
              />
            </div>
          </RevealItem>

          <div className="mt-6 grid grid-cols-3 items-center pb-6">
            <span />
            <div className="flex flex-col items-center gap-1.5 text-ink-faint">
              <ChevronDownIcon />
              <span className="text-2xs font-medium uppercase tracking-wide">Scroll to see the process</span>
            </div>
            <span className="hidden justify-self-end text-right text-2xs leading-relaxed tracking-wide text-ink-faint sm:block">
              BLIND INPUTS
              <br />
              ON-CHAIN CONSENSUS
              <br />
              REAL OUTCOMES
            </span>
          </div>
        </Reveal>
      </section>

      {/* 2 — The process */}
      <section className="relative flex flex-col justify-center py-14 sm:min-h-[76vh] sm:py-0">
        <Reveal className={CONTAINER}>
          <div className="text-center">
            <RevealItem delayMs={0}>
              <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">The process</span>
            </RevealItem>
            <RevealItem delayMs={90}>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                From market data to on-chain action.
              </h2>
            </RevealItem>
            <RevealItem delayMs={180}>
              <p className="mt-2 text-sm text-ink-muted">Five steps. Fully on-chain. Nothing hidden.</p>
            </RevealItem>
          </div>

          <RevealItem delayMs={280} className="mt-14">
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
          </RevealItem>
        </Reveal>
      </section>

      {/* 3 — Three independent signals */}
      <section className="relative flex flex-col justify-center py-14 sm:min-h-[80vh] sm:py-0">
        <Reveal className={CONTAINER}>
          <div className="text-center">
            <RevealItem delayMs={0}>
              <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">
                Three independent signals
              </span>
            </RevealItem>
            <RevealItem delayMs={90}>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                Not three copies of one model.
              </h2>
            </RevealItem>
            <RevealItem delayMs={180}>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
                Each signal is a genuinely different method, so agreement and disagreement both mean something.
              </p>
            </RevealItem>
          </div>

          <RevealItem delayMs={280} className="mx-auto mt-14 grid max-w-5xl gap-6 sm:grid-cols-3">
            {SIGNALS.map((s) => (
              <div
                key={s.name}
                className="rounded-card border border-line/70 bg-surface/70 p-6 shadow-card backdrop-blur-sm"
              >
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold"
                  style={{ backgroundColor: `${s.color}1f`, color: s.color }}
                >
                  ●
                </span>
                <h3 className="mt-4 text-sm font-semibold text-ink">{s.name}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{s.description}</p>
                <ul className="mt-4 space-y-2 border-t border-line/70 pt-4">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
                      <CheckMarkIcon className="mt-0.5 h-3 w-3 shrink-0" style={{ color: s.color }} />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </RevealItem>
        </Reveal>
      </section>

      {/* 4 — The outcome + closing (footer folds into this section, not a
          fifth block of its own). */}
      <section className="relative flex flex-col justify-center py-14 sm:min-h-[72vh] sm:py-0">
        <Reveal className={CONTAINER}>
          <div className="text-center">
            <RevealItem delayMs={0}>
              <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">The outcome</span>
            </RevealItem>
            <RevealItem delayMs={90}>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                A verifiable decision.
              </h2>
            </RevealItem>
            <RevealItem delayMs={180}>
              <p className="mt-2 text-sm text-ink-muted">
                Every result is recorded on-chain — whether it trades or not.
              </p>
            </RevealItem>
          </div>

          <RevealItem delayMs={280} className="mx-auto mt-12 grid max-w-3xl gap-6 sm:grid-cols-2">
            <div className="rounded-card border border-up/25 bg-up/[0.06] p-7 shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-up/15 text-up">
                  <ArrowUpRightIcon className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold uppercase tracking-wide text-up">Trade</span>
              </div>
              <div className="mt-4 space-y-1.5 border-t border-up/15 pt-4 text-sm leading-relaxed text-ink-muted">
                <p>2 or 3 agree.</p>
                <p>Executor places the trade on DreamDEX. Logged on-chain.</p>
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
                <p>Recorded on-chain as a valid, intentional outcome.</p>
              </div>
            </div>
          </RevealItem>

          <RevealItem delayMs={360} className="mt-12 text-center">
            <h3 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Same market. Clearer outcomes.
            </h3>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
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
          </RevealItem>

          <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-line/30 pt-6 text-sm text-ink-faint">
            <span>Consensa — event consensus infrastructure for DreamDEX Event Contracts.</span>
            <span className="hidden text-right text-2xs leading-relaxed tracking-wide sm:block">
              BLIND INPUTS
              <br />
              ON-CHAIN CONSENSUS
              <br />
              REAL OUTCOMES
            </span>
          </div>
        </Reveal>
      </section>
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

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className ?? "h-3.5 w-3.5"} aria-hidden="true">
      <path d="M4 6.5L8 10.5L12 6.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SignalPill({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex w-full items-center gap-2.5 rounded-pill border border-line/70 bg-surface/70 px-4 py-2">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-xs font-medium text-ink">{label}</span>
    </div>
  );
}

function ArrowUpRightIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M5 11L11 5M11 5H6.5M11 5V9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckMarkIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} style={style} aria-hidden="true">
      <path d="M3.5 8.2L6.2 10.9L12.5 4.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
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
