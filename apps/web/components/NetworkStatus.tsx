import { isContractConfigured } from "@/lib/config";

/** A quiet, always-visible signal of what the dashboard is actually reading
 * from — live chain state or nothing yet — so the top bar never implies
 * connectivity it doesn't have. */
export function NetworkStatus() {
  return (
    <div className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs text-ink-muted sm:flex">
      <span
        className={`h-1.5 w-1.5 rounded-full ${isContractConfigured ? "live-dot bg-up" : "bg-ink-faint"}`}
        aria-hidden="true"
      />
      Somnia Shannon Testnet
    </div>
  );
}
