import { createServer, type Server } from "node:http";

export type AgentHealthState = "starting" | "healthy" | "degraded";

export interface AgentHealthSnapshot {
  service: string;
  state: AgentHealthState;
  updatedAt: string;
  lastSuccessAt?: string;
  issue?: "provider-credit" | "rate-limited" | "provider-error" | "invalid-response";
}

/** Holds only safe operational state: never keys, prompts, or provider bodies. */
export class AgentHealth {
  private snapshot: AgentHealthSnapshot;

  constructor(service: string) {
    this.snapshot = { service, state: "starting", updatedAt: new Date().toISOString() };
  }

  markHealthy(): void {
    const now = new Date().toISOString();
    this.snapshot = { ...this.snapshot, state: "healthy", updatedAt: now, lastSuccessAt: now, issue: undefined };
  }

  markFailure(error: unknown): void {
    const status = (error as { status?: number }).status;
    const message = error instanceof Error ? error.message : "";
    const issue =
      status === 402 ? "provider-credit" : status === 429 ? "rate-limited" : message.includes("no usable") ? "invalid-response" : "provider-error";
    this.snapshot = { ...this.snapshot, state: "degraded", updatedAt: new Date().toISOString(), issue };
  }

  get(): AgentHealthSnapshot {
    return this.snapshot;
  }
}

/** Minimal CORS-enabled endpoint for a public operational dashboard. */
export function startAgentHealthServer(port: number, health: AgentHealth): Server | null {
  if (port <= 0) return null;
  const server = createServer((req, res) => {
    if (req.url !== "/health") {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    });
    res.end(JSON.stringify(health.get()));
  });
  server.listen(port);
  return server;
}
