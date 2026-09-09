"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { formatAddress } from "@/lib/format";
import { WalletIcon } from "./icons";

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
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-2"
        title="Disconnect wallet"
      >
        <WalletIcon className="h-3.5 w-3.5 text-ink-faint" />
        {formatAddress(address)}
      </button>
    );
  }

  const injectedConnector = connectors[0];

  return (
    <button
      onClick={() => injectedConnector && connect({ connector: injectedConnector })}
      disabled={!injectedConnector || isPending}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
    >
      <WalletIcon className="h-3.5 w-3.5" />
      {isPending ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
