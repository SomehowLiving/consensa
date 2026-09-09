"use client";

import { ASSETS, type AssetSymbol } from "@/lib/config";

interface AssetSelectorProps {
  value: AssetSymbol;
  onChange: (asset: AssetSymbol) => void;
}

export function AssetSelector({ value, onChange }: AssetSelectorProps) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface2 p-0.5">
      {ASSETS.map((asset) => {
        const active = asset.symbol === value;
        return (
          <button
            key={asset.symbol}
            disabled={!asset.enabled}
            onClick={() => asset.enabled && onChange(asset.symbol)}
            title={asset.enabled ? undefined : `${asset.label} — ${asset.note}`}
            className={[
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              active ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink",
              !asset.enabled && "cursor-not-allowed text-ink-faint hover:text-ink-faint",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {asset.label}
            {!asset.enabled && <span className="ml-1 text-2xs text-ink-faint">soon</span>}
          </button>
        );
      })}
    </div>
  );
}
