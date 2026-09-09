// Local, per-process persistence for the (vote, salt) a signal service has
// committed but not yet revealed. This is NOT the source of truth — the chain
// commitment is — it exists only so a process restart between commit and
// reveal doesn't strand a window (the service would otherwise have committed
// a hash it can no longer open). Each service gets its own file; this is
// deliberately dumb (one JSON file, no DB — see docs/database.md) and never
// shared across services or signer keys.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { PendingReveal, WindowId } from "./types.js";

export class PendingRevealStore {
  constructor(private readonly filePath: string) {}

  private readAll(): Record<string, PendingReveal> {
    if (!existsSync(this.filePath)) return {};
    try {
      return JSON.parse(readFileSync(this.filePath, "utf8"), (key, value) => {
        // Revive the one bigint field (committedAtBlock) from its string form.
        if (key === "committedAtBlock" && typeof value === "string") return BigInt(value);
        return value;
      });
    } catch {
      // Corrupt/partial file — treat as empty rather than crash the service;
      // worst case is a duplicate on-chain commit attempt, which reverts
      // harmlessly (`AlreadyCommitted`) and is caught by the caller.
      return {};
    }
  }

  private writeAll(all: Record<string, PendingReveal>): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const serializable = Object.fromEntries(
      Object.entries(all).map(([k, v]) => [
        k,
        { ...v, committedAtBlock: v.committedAtBlock !== undefined ? v.committedAtBlock.toString() : undefined },
      ]),
    );
    writeFileSync(this.filePath, JSON.stringify(serializable, null, 2));
  }

  get(windowId: WindowId): PendingReveal | undefined {
    return this.readAll()[windowId];
  }

  set(entry: PendingReveal): void {
    const all = this.readAll();
    all[entry.windowId] = entry;
    this.writeAll(all);
  }

  delete(windowId: WindowId): void {
    const all = this.readAll();
    delete all[windowId];
    this.writeAll(all);
  }

  all(): PendingReveal[] {
    return Object.values(this.readAll());
  }
}
