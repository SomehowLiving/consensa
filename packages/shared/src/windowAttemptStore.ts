import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { WindowId } from "./types.js";

interface WindowAttempt {
  attempts: number;
  nextAttemptAt: number;
}

/** Limits paid LLM attempts for one signal and one market window. */
export class WindowAttemptStore {
  constructor(private readonly filePath: string) {}

  private readAll(): Record<string, WindowAttempt> {
    if (!existsSync(this.filePath)) return {};
    try {
      return JSON.parse(readFileSync(this.filePath, "utf8")) as Record<string, WindowAttempt>;
    } catch {
      return {};
    }
  }

  private writeAll(entries: Record<string, WindowAttempt>): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(entries, null, 2));
  }

  canAttempt(windowId: WindowId, now: number, maxAttempts: number): boolean {
    const entry = this.readAll()[windowId];
    return !entry || (entry.attempts < maxAttempts && now >= entry.nextAttemptAt);
  }

  recordAttempt(windowId: WindowId, now: number, backoffMs: number): void {
    const entries = this.readAll();
    const previous = entries[windowId];
    entries[windowId] = { attempts: (previous?.attempts ?? 0) + 1, nextAttemptAt: now + backoffMs };
    this.writeAll(entries);
  }

  clear(windowId: WindowId): void {
    const entries = this.readAll();
    delete entries[windowId];
    this.writeAll(entries);
  }
}
