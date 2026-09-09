// Local, per-process bookkeeping only — NOT the source of truth (chain state
// is; see architecture.md §5 and docs/database.md). Tracks the last block
// scanned for `Resolved` events (so a restart doesn't rescan from genesis
// every time) and which windowIds this process has already attempted to
// execute (so a restart doesn't redundantly retry one whose on-chain
// `recordExecution` already succeeded — the contract's own `AlreadyExecuted`
// guard is the real backstop; this just avoids a wasted redundant call).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

interface StoreShape {
  lastBlock: string; // bigint, string-encoded
  processedWindows: string[];
}

export class ExecutorStore {
  constructor(private readonly filePath: string) {}

  private read(): StoreShape {
    if (!existsSync(this.filePath)) return { lastBlock: "0", processedWindows: [] };
    try {
      return JSON.parse(readFileSync(this.filePath, "utf8"));
    } catch {
      return { lastBlock: "0", processedWindows: [] };
    }
  }

  private write(s: StoreShape): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(s, null, 2));
  }

  getLastBlock(): bigint {
    return BigInt(this.read().lastBlock);
  }

  setLastBlock(block: bigint): void {
    const s = this.read();
    s.lastBlock = block.toString();
    this.write(s);
  }

  isProcessed(windowId: string): boolean {
    return this.read().processedWindows.includes(windowId);
  }

  markProcessed(windowId: string): void {
    const s = this.read();
    if (!s.processedWindows.includes(windowId)) s.processedWindows.push(windowId);
    this.write(s);
  }
}
