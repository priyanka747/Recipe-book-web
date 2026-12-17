// Cloudflare replacement for `@hatch/space-sdk` (server side).
//
// The Muse build uses the real SDK; the Cloudflare build aliases the
// package name to this file (see cloudflare/vite.config.ts and
// scripts/build-cloudflare.mjs), so server/src/actions.ts runs unchanged
// on Cloudflare Pages Functions + D1. Only the surface actions.ts uses is
// implemented: defineAction, z, and the Ctx/ActionsModule types.
import { z } from "zod";
import type { DrizzleD1Database } from "drizzle-orm/d1";

export { z };
export const ACTION_BRAND = "@hatch/space-sdk/action/v1" as const;

/** Per-invocation context supplied by cloudflare/worker.ts. */
export interface Ctx {
  readonly slug: string;
  readonly invocationId: string;
  /** Drizzle database accessor: ctx.db<typeof schema>() -> D1-backed db. */
  db<TSchema extends Record<string, unknown> = Record<string, never>>(): DrizzleD1Database<TSchema>;
  /** Cloudflare environment bindings (DB, Stripe keys, …). */
  readonly env?: Record<string, unknown>;
  invalidateQueries(invalidation?: unknown): void;
  emit(data: unknown): void;
  // Present for type compatibility; MatchMyFridge actions do not use them.
  readonly agent?: unknown;
  readonly inference?: unknown;
  readonly tool?: unknown;
  readonly blobs?: unknown;
  readonly viewer?: unknown;
}

export interface ActionDefinition<Req extends z.ZodType = z.ZodType, Res extends z.ZodType = z.ZodType> {
  readonly __brand: typeof ACTION_BRAND;
  readonly request: Req;
  readonly response: Res;
  readonly description?: string;
  readonly handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}

export function defineAction<Req extends z.ZodType, Res extends z.ZodType>(spec: {
  request: Req;
  response: Res;
  description?: string;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}): ActionDefinition<Req, Res> {
  return {
    __brand: ACTION_BRAND,
    request: spec.request,
    response: spec.response,
    ...(spec.description !== undefined ? { description: spec.description } : {}),
    handler: spec.handler,
  };
}

export type ActionsModule = Record<string, {
  readonly __brand: typeof ACTION_BRAND;
  readonly request: z.ZodType;
  readonly response: z.ZodType;
  readonly description?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly handler: (ctx: Ctx, args: any) => Promise<any>;
}>;
