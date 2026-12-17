// MatchMyFridge on Cloudflare Pages (advanced mode: dist/_worker.js).
//
// One worker serves everything:
//   POST /api/actions          typed action RPC used by the web client
//                              ({action, args} -> result, same contract as
//                              the Muse space; auth/visibility enforced in
//                              server/src/actions.ts)
//   GET  /api/v1/…             Developer API (Bearer API key, quotas/scopes)
//   GET  /api/billing/config   publishable key + display prices (no secrets)
//   POST /api/billing/checkout Stripe Checkout session (disabled until
//                              STRIPE_* env vars are set; test mode first)
//   POST /api/billing/portal   Stripe billing portal session
//   POST /api/billing/webhook  Stripe webhook (signature-verified, idempotent)
//   GET  /api/health           liveness + DB + payments mode
//   everything else            static assets from dist/, SPA fallback to
//                              index.html, security headers on every reply
//
// Database: Cloudflare D1 binding `DB` (see wrangler.toml), schema from
// drizzle/*.sql migrations. Secrets live ONLY in Cloudflare env vars.
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { Actions } from "../server/src/actions";
import * as schema from "../server/src/schema";
import {
  billingConfig, stripeProvider, subscriptionFromStripe, type BillingEnv,
} from "../server/src/billing";
import type { Ctx } from "./shims/space-sdk";

export interface Env extends BillingEnv {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_URL?: string;
}

const APP_VERSION = "1.4.0-beta";

function securityHeaders(extra: Record<string, string> = {}): Headers {
  const h = new Headers(extra);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // Fonts come from Google Fonts (theme.css); recipe photos are data: URLs
  // or https; Stripe checkout is a top-level redirect, not an embed.
  h.set("Content-Security-Policy", [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
    "frame-ancestors 'self'",
  ].join("; "));
  return h;
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  const h = securityHeaders({ "Content-Type": "application/json; charset=utf-8", ...extra });
  return new Response(JSON.stringify(body), { status, headers: h });
}

function makeCtx(env: Env): Ctx {
  const db = drizzle(env.DB, { schema });
  return {
    slug: "matchmyfridge",
    invocationId: crypto.randomUUID(),
    db: (() => db) as Ctx["db"],
    env: env as unknown as Record<string, unknown>,
    invalidateQueries: () => undefined,
    emit: () => undefined,
  };
}

type ActionDef = {
  request: { safeParse: (v: unknown) => { success: boolean; data?: unknown; error?: { issues: unknown[] } } };
  response: { safeParse: (v: unknown) => { success: boolean; data?: unknown } };
  handler: (ctx: Ctx, args: never) => Promise<unknown>;
};

async function runAction(env: Env, name: string, args: unknown): Promise<{ status: number; body: unknown }> {
  const def = (Actions as Record<string, ActionDef>)[name];
  if (!def) return { status: 404, body: { error: `Unknown action "${name}".` } };
  const parsed = def.request.safeParse(args ?? {});
  if (!parsed.success) {
    const issues = (parsed.error?.issues ?? []) as { path?: unknown[]; message?: string }[];
    const first = issues[0];
    const label = Array.isArray(first?.path) && first.path.length ? `${first.path.join(".")}: ` : "";
    return {
      status: 400,
      body: { error: `${label}${first?.message ?? "Please check the form and try again."}`, issues },
    };
  }
  try {
    const result = await def.handler(makeCtx(env), parsed.data as never);
    const checked = def.response.safeParse(result);
    return { status: 200, body: checked.success ? checked.data : result };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Something went wrong — please try again.";
    const status = /sign in again|session has ended/i.test(message) ? 401 : 400;
    return { status, body: { error: message } };
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Resolve the account behind a session token (billing endpoints). */
async function accountForToken(env: Env, token: string) {
  if (!token) return null;
  const db = drizzle(env.DB, { schema });
  const [session] = await db.select().from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, await sha256Hex(token))).limit(1);
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  const [account] = await db.select().from(schema.accounts)
    .where(eq(schema.accounts.id, session.accountId)).limit(1);
  return account ?? null;
}

async function handleBilling(request: Request, env: Env, url: URL): Promise<Response> {
  const cfg = billingConfig(env);
  if (url.pathname === "/api/billing/config" && request.method === "GET") {
    // Publishable key + display prices only — safe for the browser.
    return json({
      paymentsEnabled: cfg.paymentsEnabled, mode: cfg.mode,
      publishableKey: cfg.publishableKey,
      priceMonthlyDisplay: cfg.priceMonthlyDisplay,
      priceYearlyDisplay: cfg.priceYearlyDisplay,
      hasMonthlyPrice: cfg.hasMonthlyPrice, hasYearlyPrice: cfg.hasYearlyPrice,
      trialDays: cfg.trialDays,
    });
  }
  if (url.pathname === "/api/billing/webhook" && request.method === "POST") {
    if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "Webhook not configured." }, 503);
    const raw = await request.text();
    let event;
    try {
      event = await stripeProvider.verifyWebhook(env, raw, request.headers.get("stripe-signature"));
    } catch {
      return json({ error: "Invalid webhook signature." }, 400);
    }
    const db = drizzle(env.DB, { schema });
    const [seen] = await db.select().from(schema.billingEvents)
      .where(eq(schema.billingEvents.providerEventId, event.id)).limit(1);
    if (seen) return json({ received: true, duplicate: true });
    const obj = event.data.object;
    let accountId: number | null = null;
    try {
      if (event.type.startsWith("customer.subscription.") || event.type === "checkout.session.completed") {
        const meta = (obj.metadata ?? {}) as Record<string, string>;
        const subMeta = ((obj.subscription_data as { metadata?: Record<string, string> } | undefined)?.metadata) ?? {};
        accountId = Number(meta.account_id ?? subMeta.account_id ?? obj.client_reference_id ?? 0) || null;
        if (!accountId && typeof obj.customer === "string" && obj.customer) {
          const [byCustomer] = await db.select().from(schema.subscriptions)
            .where(eq(schema.subscriptions.providerCustomerId, obj.customer)).limit(1);
          accountId = byCustomer?.accountId ?? null;
        }
        if (accountId && event.type.startsWith("customer.subscription.")) {
          const mapped = subscriptionFromStripe(obj, env);
          const [existing] = await db.select().from(schema.subscriptions)
            .where(eq(schema.subscriptions.accountId, accountId)).limit(1);
          const values = { ...mapped, accountId, updatedAt: new Date() };
          if (existing) {
            await db.update(schema.subscriptions).set(values)
              .where(eq(schema.subscriptions.id, existing.id));
          } else {
            await db.insert(schema.subscriptions).values(values);
          }
          const premium = ["trialing", "active", "past_due"].includes(mapped.status)
            || (mapped.status === "canceled" && mapped.currentPeriodEnd !== null
              && mapped.currentPeriodEnd.getTime() > Date.now());
          await db.update(schema.accounts)
            .set({ plan: premium ? "premium" : "free" })
            .where(eq(schema.accounts.id, accountId));
        }
        if (accountId && event.type === "checkout.session.completed" && typeof obj.customer === "string") {
          const [existing] = await db.select().from(schema.subscriptions)
            .where(eq(schema.subscriptions.accountId, accountId)).limit(1);
          if (!existing) {
            await db.insert(schema.subscriptions).values({
              accountId, plan: "premium", status: "incomplete", provider: "stripe",
              providerCustomerId: obj.customer,
              providerSubscriptionId: String(obj.subscription ?? ""),
            });
          } else if (!existing.providerCustomerId) {
            await db.update(schema.subscriptions)
              .set({ providerCustomerId: obj.customer, updatedAt: new Date() })
              .where(eq(schema.subscriptions.id, existing.id));
          }
        }
      }
      await db.insert(schema.billingEvents).values({
        provider: "stripe", providerEventId: event.id, type: event.type, accountId,
      });
    } catch (e) {
      // Let Stripe retry on transient DB errors; the event id ledger keeps
      // a successful retry from double-applying.
      console.error("billing webhook failed", event.type, e instanceof Error ? e.message : e);
      return json({ error: "Webhook processing failed; please retry." }, 500);
    }
    return json({ received: true });
  }
  if ((url.pathname === "/api/billing/checkout" || url.pathname === "/api/billing/portal")
    && request.method === "POST") {
    if (!cfg.paymentsEnabled) {
      return json({
        error: "Premium payments are not switched on yet — no payment is taken. They enable at launch with Stripe test mode first.",
      }, 503);
    }
    const body = (await request.json().catch(() => ({}))) as { token?: string; interval?: string };
    const account = await accountForToken(env, body.token ?? "");
    if (!account) return json({ error: "Please sign in again — your session has ended." }, 401);
    const origin = env.SITE_URL?.replace(/\/$/, "") || url.origin;
    try {
      if (url.pathname === "/api/billing/checkout") {
        const db = drizzle(env.DB, { schema });
        const [sub] = await db.select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.accountId, account.id)).limit(1);
        const session = await stripeProvider.createCheckoutSession(env, {
          accountId: account.id, email: account.email,
          interval: body.interval === "yearly" ? "yearly" : "monthly",
          origin, customerId: sub?.providerCustomerId || undefined,
        });
        return json({ url: session.url, mode: cfg.mode });
      }
      const db = drizzle(env.DB, { schema });
      const [sub] = await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.accountId, account.id)).limit(1);
      const session = await stripeProvider.createPortalSession(
        env, sub?.providerCustomerId ?? "", origin,
      );
      return json({ url: session.url, mode: cfg.mode });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "Billing request failed." }, 502);
    }
  }
  return json({ error: "Unknown billing endpoint." }, 404);
}

async function handleApiV1(request: Request, env: Env, url: URL): Promise<Response> {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: securityHeaders(cors) });
  if (request.method !== "GET") {
    return json({ error: { code: "method_not_allowed", message: "Developer API endpoints are GET." } }, 405, cors);
  }
  const auth = request.headers.get("authorization") ?? "";
  const apiKey = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!apiKey) {
    return json({ error: { code: "invalid_key", message: "API key is missing. Send it as a Bearer token over HTTPS." } }, 401, cors);
  }
  const q = url.searchParams;
  const num = (name: string) => {
    const v = Number(q.get(name));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const result = await runAction(env, "apiV1", {
    apiKey,
    path: url.pathname,
    params: {
      q: q.get("q") ?? undefined,
      ingredients: q.get("ingredients") ?? undefined,
      dietary: q.get("dietary") ?? undefined,
      course: q.get("course") ?? undefined,
      cuisine: q.get("cuisine") ?? undefined,
      category: q.get("category") ?? undefined,
      page: num("page"), perPage: num("perPage"), limit: num("limit"),
      recipes: q.get("recipes") ?? undefined,
    },
  });
  if (result.status !== 200) return json(result.body, result.status, cors);
  const inner = result.body as { status: number; body: unknown };
  return json(inner.body, inner.status, cors);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/actions") {
        if (request.method !== "POST") return json({ error: "Use POST." }, 405);
        const body = (await request.json().catch(() => null)) as
          | { action?: string; args?: unknown } | null;
        if (!body?.action) return json({ error: "Missing action name." }, 400);
        const result = await runAction(env, body.action, body.args);
        return json(result.body, result.status);
      }
      if (url.pathname.startsWith("/api/v1/") || url.pathname === "/api/v1") {
        return await handleApiV1(request, env, url);
      }
      if (url.pathname.startsWith("/api/billing/")) {
        return await handleBilling(request, env, url);
      }
      if (url.pathname === "/api/health") {
        let dbOk = false;
        try {
          await env.DB.prepare("SELECT 1").first();
          dbOk = true;
        } catch { dbOk = false; }
        const cfg = billingConfig(env);
        return json({
          ok: dbOk, service: "MatchMyFridge", version: APP_VERSION,
          database: dbOk ? "connected" : "unavailable",
          payments: cfg.mode, time: new Date().toISOString(),
        }, dbOk ? 200 : 503);
      }
      if (url.pathname.startsWith("/api/")) return json({ error: "Unknown API endpoint." }, 404);

      // Static assets + SPA fallback (hash-routed app; deep links and
      // unknown paths serve index.html, real files serve themselves).
      let asset = await env.ASSETS.fetch(request);
      if (asset.status === 404 && request.method === "GET") {
        const indexReq = new Request(new URL("/index.html", url), request);
        asset = await env.ASSETS.fetch(indexReq);
      }
      const headers = securityHeaders();
      asset.headers.forEach((value, key) => {
        if (!headers.has(key)) headers.set(key, value);
      });
      if (url.pathname.startsWith("/assets/")) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      } else if (url.pathname === "/" || url.pathname.endsWith(".html")) {
        headers.set("Cache-Control", "no-cache");
      }
      return new Response(asset.body, { status: asset.status, headers });
    } catch (e) {
      console.error("worker error", url.pathname, e instanceof Error ? e.message : e);
      if (url.pathname.startsWith("/api/")) {
        return json({ error: "Something went wrong — please try again." }, 500);
      }
      return new Response("Something went wrong — please try again.", {
        status: 500, headers: securityHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
      });
    }
  },
};
