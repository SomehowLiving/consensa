/**
 * A deliberately small, hand-drawn icon set — no icon library dependency.
 * Every icon here is a single simple stroke path, sized to sit inline with
 * text at its own font-size (uses `1em` so it scales with the surrounding
 * type rather than needing per-context sizing classes).
 */

type IconProps = { className?: string };

export function ArrowUpRightIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className ?? "h-3.5 w-3.5"} aria-hidden="true">
      <path d="M5 11L11 5M11 5H6.5M11 5V9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function WalletIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className ?? "h-3.5 w-3.5"} aria-hidden="true">
      <path
        d="M2.5 5.5A1.5 1.5 0 0 1 4 4h8a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 12 12H4a1.5 1.5 0 0 1-1.5-1.5v-5Z"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M2.5 6.5h11" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="10" cy="9" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function DownloadIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className ?? "h-3.5 w-3.5"} aria-hidden="true">
      <path d="M8 2.5V10M8 10L5.2 7.2M8 10l2.8-2.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 12.5h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
