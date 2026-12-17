// Paid-ready billing core (portable, hosting-independent).
//
// Payments are PARKED until right before launch: with no Stripe keys
// configured every checkout/portal call is disabled and nobody is charged.
// Same Stripe setup pattern as the grocery demo: publishable TEST key in
// client config, secret key only as a server environment variable/secret
// (Cloudflare dashboard), test mode first, live only by swapping env vars
// at launch. No key is ever committed to the repo.
//
// Env (server only unless noted):
//   STRIPE_PUBLISHABLE_KEY        pk_test_… (safe to expose to the client)
//   STRIPE_SECRET_KEY             sk_test_… (Cloudflare secret, never in repo)
//   STRIPE_WEBHOOK_SECRET         whsec_…   (Cloudflare secret, never in repo)
//   STRIPE_PRICE_PREMIUM_MONTHLY  price_…   (Stripe test-mode price id)
//   STRIPE_PRICE_PREMIUM_YEARLY   price_…   (optional)
//   PREMIUM_PRICE_MONTHLY_DISPLAY e.g. "CA$4.99/month" (display only, not final)
//   PREMIUM_PRICE_YEARLY_DISPLAY  e.g. "CA$39.99/year" (display only, not final)
//   BILLING_TRIAL_DAYS            e.g. "14" (0/absent = no trial)
//   BILLING_GRACE_DAYS            e.g. "7"  (past_due grace before downgrade)

export type PlanId = "free" | "premium";
export type SubscriptionStatus =
  | "none" | "trialing" | "active" | "past_due" | "grace"
  | "canceled" | "incomplete" | "admin_grant";

export interface Entitlements {
  plan: PlanId;
  maxCollections: number;
  maxApiKeys: number;
  /** Highest Developer API plan this account may mint keys for. */
  maxApiPlan: "free" | "starter" | "growth" | "enterprise";
  advancedExports: boolean;
  prioritySupport: boolean;
}

export const PLAN_ENTITLEMENTS: Record<PlanId, Entitlements> = {
  free: {
    plan: "free", maxCollections: 10, maxApiKeys: 3, maxApiPlan: "free",
    advancedExports: false, prioritySupport: false,
  },
  premium: {
    plan: "premium", maxCollections: 50, maxApiKeys: 10, maxApiPlan: "starter",
    advancedExports: true, prioritySupport: true,
  },
};

export interface SubscriptionLike {
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  graceUntil: Date | null;
  cancelAtPeriodEnd: number;
  grantedByAdmin: number;
}

/** Is Premium in effect right now? Trial/active/admin-grant count;
 *  past_due counts until the grace deadline; canceled counts until the
 *  paid period ends. Everything else is Free. */
export function isPremiumActive(sub: SubscriptionLike | null | undefined, now = Date.now()): boolean {
  if (!sub || sub.plan !== "premium") return false;
  switch (sub.status) {
    case "active":
    case "admin_grant":
      return !sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > now;
    case "trialing":
      return !sub.trialEnd || sub.trialEnd.getTime() > now;
    case "past_due":
    case "grace":
      return Boolean(sub.graceUntil && sub.graceUntil.getTime() > now);
    case "canceled":
      return Boolean(sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now);
    default:
      return false;
  }
}

export function entitlementsFor(
  account: { plan: string; isAdmin: number },
  sub: SubscriptionLike | null | undefined,
): Entitlements {
  if (account.isAdmin === 1) {
    return { ...PLAN_ENTITLEMENTS.premium, maxApiPlan: "enterprise" };
  }
  // accounts.plan is a mirror; the subscription row wins when present.
  const premium = sub ? isPremiumActive(sub) : account.plan === "premium";
  return PLAN_ENTITLEMENTS[premium ? "premium" : "free"];
}

export interface BillingEnv {
  STRIPE_PUBLISHABLE_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_PREMIUM_MONTHLY?: string;
  STRIPE_PRICE_PREMIUM_YEARLY?: string;
  PREMIUM_PRICE_MONTHLY_DISPLAY?: string;
  PREMIUM_PRICE_YEARLY_DISPLAY?: string;
  BILLING_TRIAL_DAYS?: string;
  BILLING_GRACE_DAYS?: string;
}

export interface BillingConfig {
  paymentsEnabled: boolean;
  mode: "disabled" | "test" | "live";
  publishableKey: string;
  priceMonthlyDisplay: string;
  priceYearlyDisplay: string;
  hasMonthlyPrice: boolean;
  hasYearlyPrice: boolean;
  trialDays: number;
}

export function billingConfig(env: BillingEnv | undefined): BillingConfig {
  const publishableKey = env?.STRIPE_PUBLISHABLE_KEY ?? "";
  const secret = env?.STRIPE_SECRET_KEY ?? "";
  const hasMonthlyPrice = Boolean(env?.STRIPE_PRICE_PREMIUM_MONTHLY);
  const hasYearlyPrice = Boolean(env?.STRIPE_PRICE_PREMIUM_YEARLY);
  const paymentsEnabled = Boolean(publishableKey && secret && (hasMonthlyPrice || hasYearlyPrice));
  const mode = !paymentsEnabled ? "disabled"
    : publishableKey.startsWith("pk_live_") || secret.startsWith("sk_live_") ? "live" : "test";
  return {
    paymentsEnabled,
    mode,
    publishableKey,
    priceMonthlyDisplay: env?.PREMIUM_PRICE_MONTHLY_DISPLAY ?? "",
    priceYearlyDisplay: env?.PREMIUM_PRICE_YEARLY_DISPLAY ?? "",
    hasMonthlyPrice,
    hasYearlyPrice,
    trialDays: Math.max(0, Math.min(90, Number(env?.BILLING_TRIAL_DAYS ?? 0) || 0)),
  };
}

export function graceDays(env: BillingEnv | undefined): number {
  return Math.max(0, Math.min(60, Number(env?.BILLING_GRACE_DAYS ?? 7) || 0));
}

/* ---------- Stripe provider abstraction (fetch-based, no SDK) ---------- */

export interface CheckoutInput {
  accountId: number;
  email: string;
  interval: "monthly" | "yearly";
  origin: string;
  customerId?: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckoutSession(env: BillingEnv, input: CheckoutInput): Promise<{ url: string; id: string }>;
  createPortalSession(env: BillingEnv, customerId: string, origin: string): Promise<{ url: string }>;
  verifyWebhook(env: BillingEnv, rawBody: string, signatureHeader: string | null): Promise<StripeEvent>;
}

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

function formEncode(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

async function stripePost(env: BillingEnv, path: string, fields: Record<string, string>): Promise<Record<string, unknown>> {
  const secret = env.STRIPE_SECRET_KEY ?? "";
  if (!secret) throw new Error("Payments are not configured yet.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formEncode(fields),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = body.error as { message?: string } | undefined;
    throw new Error(err?.message ?? `Stripe request failed (${res.status}).`);
  }
  return body;
}

const enc = new TextEncoder();
function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Verify a Stripe webhook signature (t=…,v1=… HMAC-SHA256) with WebCrypto,
 *  which runs identically on Cloudflare Workers and Bun/Node. */
export async function verifyStripeSignature(
  rawBody: string, signatureHeader: string | null, webhookSecret: string,
  toleranceSeconds = 300, nowMs = Date.now(),
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const [k, v] = part.split("=", 2);
    if (k?.trim() === "t") timestamp = v?.trim() ?? "";
    if (k?.trim() === "v1" && v) signatures.push(v.trim());
  }
  if (!timestamp || !signatures.length) return false;
  const ageSeconds = Math.abs(nowMs / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > toleranceSeconds) return false;
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(webhookSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${rawBody}`));
  const expected = toHex(mac);
  return signatures.some((sig) => safeEqual(sig, expected));
}

export const stripeProvider: PaymentProvider = {
  name: "stripe",
  async createCheckoutSession(env, input) {
    const price = input.interval === "yearly"
      ? env.STRIPE_PRICE_PREMIUM_YEARLY : env.STRIPE_PRICE_PREMIUM_MONTHLY;
    if (!price) throw new Error(`No ${input.interval} Premium price is configured yet.`);
    const trialDays = billingConfig(env).trialDays;
    const fields: Record<string, string> = {
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": "1",
      success_url: `${input.origin}/#/account?checkout=success`,
      cancel_url: `${input.origin}/#/account?checkout=canceled`,
      client_reference_id: String(input.accountId),
      "metadata[account_id]": String(input.accountId),
      "metadata[plan]": "premium",
      "subscription_data[metadata][account_id]": String(input.accountId),
      "subscription_data[metadata][plan]": "premium",
      allow_promotion_codes: "true",
    };
    if (trialDays > 0) fields["subscription_data[trial_period_days]"] = String(trialDays);
    if (input.customerId) fields.customer = input.customerId;
    else fields.customer_email = input.email;
    const session = await stripePost(env, "checkout/sessions", fields);
    return { url: String(session.url ?? ""), id: String(session.id ?? "") };
  },
  async createPortalSession(env, customerId, origin) {
    if (!customerId) throw new Error("No billing customer on this account yet — subscribe first.");
    const session = await stripePost(env, "billing_portal/sessions", {
      customer: customerId,
      return_url: `${origin}/#/account`,
    });
    return { url: String(session.url ?? "") };
  },
  async verifyWebhook(env, rawBody, signatureHeader) {
    const ok = await verifyStripeSignature(rawBody, signatureHeader, env.STRIPE_WEBHOOK_SECRET ?? "");
    if (!ok) throw new Error("Invalid webhook signature.");
    return JSON.parse(rawBody) as StripeEvent;
  },
};

/** Map a Stripe subscription object to our stored fields. Pure, so the
 *  webhook handler (worker) and tests share one mapping. */
export function subscriptionFromStripe(obj: Record<string, unknown>, env: BillingEnv | undefined) {
  const status = String(obj.status ?? "incomplete");
  const periodEnd = typeof obj.current_period_end === "number" ? new Date(obj.current_period_end * 1000) : null;
  const trialEnd = typeof obj.trial_end === "number" ? new Date(obj.trial_end * 1000) : null;
  const items = obj.items as { data?: { price?: { id?: string } }[] } | undefined;
  const mappedStatus: SubscriptionStatus =
    status === "trialing" ? "trialing"
    : status === "active" ? "active"
    : status === "past_due" ? "past_due"
    : status === "canceled" || status === "unpaid" ? "canceled"
    : "incomplete";
  return {
    plan: "premium" as PlanId,
    status: mappedStatus,
    provider: "stripe",
    providerCustomerId: String(obj.customer ?? ""),
    providerSubscriptionId: String(obj.id ?? ""),
    priceId: items?.data?.[0]?.price?.id ?? "",
    currentPeriodEnd: periodEnd,
    trialEnd,
    graceUntil: mappedStatus === "past_due"
      ? new Date(Date.now() + graceDays(env) * 86400000) : null,
    cancelAtPeriodEnd: obj.cancel_at_period_end === true ? 1 : 0,
    grantedByAdmin: 0,
  };
}
