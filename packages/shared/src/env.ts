// A small, fail-fast env loader built on zod. Every service defines its own
// schema (see each service's src/config.ts) composed from the primitives
// here, then calls `loadEnv(schema, process.env)` once at startup. A missing
// or malformed required var throws immediately with a readable message —
// never a silent `undefined` propagating into a signer or an RPC call.

import { z } from "zod";
import type { Address, Hex } from "viem";

// Each schema below transforms into viem's own branded template-literal type
// (`Address`/`Hex`), not plain `string` — zod's `.regex()` alone keeps the
// inferred type as `string`, which forces an `as` cast at every call site
// that hands a config value to viem/ConsensusVotingSigner/etc. Doing the cast
// once here, right where the shape is validated, means every consumer gets
// the correctly-typed value for free.

/// A 0x-prefixed EVM address. Does not checksum-validate — viem does that
/// downstream when the address is actually used.
export const addressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "expected a 0x-prefixed 20-byte address")
  .transform((v) => v as Address);

/// A 0x-prefixed 32-byte private key.
export const privateKeySchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "expected a 0x-prefixed 32-byte private key")
  .transform((v) => v as Hex);

/// A 0x-prefixed 32-byte value (windowId, tx hash, salt, ...).
export const hex32Schema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "expected a 0x-prefixed 32-byte hex value")
  .transform((v) => v as Hex);

export const somniaNetworkSchema = z.enum(["testnet", "mainnet"]);

/// Parses `raw` (normally `process.env`) against `schema`. On failure, throws
/// a single readable Error listing every problem field — fail closed, fail
/// loud, at startup rather than mid-window.
export function loadEnv<T extends z.ZodTypeAny>(schema: T, raw: Record<string, string | undefined>): z.infer<T> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\n\nCheck this service's .env against its .env.example.`);
  }
  return result.data;
}

/// Convenience: an optional numeric env var with a default, already coerced.
/// zod's `z.coerce.number()` on an empty-string env var throws; use this
/// instead of hand-rolling `Number(process.env.X ?? fallback)` everywhere.
export const numWithDefault = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? fallback : Number(v)))
    .refine((n) => Number.isFinite(n), { message: "must be a finite number" });

export const boolWithDefault = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? fallback : v === "true" || v === "1"));
