"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { formatAddress } from "@/lib/format";

/**
 * Deliberately minimal — see lib/wagmi.ts's header comment. This dashboard's
 * core function needs no wallet at all; this button exists purely as
 * groundwork for a later "set your allocation" flow (Phase 2+/stretch).
 */
export function WalletConnectButton() {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();

  if (isConnected && address) {
    return (
      <button
        onClick={() => disconnect()}
        className="rounded border border-ink-600 bg-ink-800 px-3 py-1.5 font-mono text-xs text-teal-300 transition hover:border-teal-500 hover:text-teal-200"
        title="Disconnect wallet"
      >
        {formatAddress(address)}
      </button>
    );
  }

  const injectedConnector = connectors[0];

  return (
    <button
      onClick={() => injectedConnector && connect({ connector: injectedConnector })}
      disabled={!injectedConnector || isPending}
      className="rounded border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-ink-200 transition hover:border-amber-500 hover:text-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isPending ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
