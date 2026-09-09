export function truncateHex(value: string, lead = 6, tail = 4): string {
  if (value.length <= lead + tail + 2) return value;
  return `${value.slice(0, lead + 2)}…${value.slice(-tail)}`;
}

export function formatAddress(address?: string | null): string {
  if (!address) return "—";
  return truncateHex(address, 4, 4);
}

export function formatTxHash(hash?: string | null): string {
  if (!hash) return "—";
  return truncateHex(hash, 6, 6);
}

export function formatUnixSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  return new Date(seconds * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** mm:ss (or hh:mm:ss beyond an hour) countdown string. Never negative. */
export function formatCountdown(secondsRemaining: number): string {
  const s = Math.max(0, Math.floor(secondsRemaining));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatConfidence(confidence?: number): string {
  if (confidence === undefined) return "—";
  return `${Math.round(confidence * 100)}%`;
}
