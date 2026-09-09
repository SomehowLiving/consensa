"use client";

import { ASSETS, type AssetSymbol } from "@/lib/config";

interface AssetSelectorProps {
  value: AssetSymbol;
  onChange: (asset: AssetSymbol) => void;
}

export function AssetSelector({ value, onChange }: AssetSelectorProps) {
  return (
    <div className="flex items-center gap-1 rounded border border-ink-700 bg-ink-900 p-1">
      {ASSETS.map((asset) => {
        const active = asset.symbol === value;
        return (
          <button
            key={asset.symbol}
            disabled={!asset.enabled}
            onClick={() => asset.enabled && onChange(asset.symbol)}
            title={asset.enabled ? undefined : `${asset.label} — ${asset.note}`}
            className={[
              "rounded px-3 py-1 font-mono text-xs font-medium transition",
              active ? "bg-teal-600 text-ink-950" : "text-ink-300 hover:text-ink-100",
              !asset.enabled && "cursor-not-allowed text-ink-500 hover:text-ink-500",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {asset.label}
            {!asset.enabled && <span className="ml-1 text-[9px] uppercase text-ink-500">soon</span>}
          </button>
        );
      })}
    </div>
  );
}
