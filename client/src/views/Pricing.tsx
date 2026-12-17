// VIEW layer: Free/Premium pricing structure (paid-ready, payments parked).
// Prices are NOT hard-coded as final: display strings and the Stripe
// publishable (test) key come from deployment config — GET /api/billing/config
// on Cloudflare, or VITE_STRIPE_PUBLISHABLE_KEY at build time (grocery-demo
// pattern). With no keys configured, checkout is disabled and no payment is
// taken. Secret keys never reach the client.
import { useEffect, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();

interface BillingConfigView {
  paymentsEnabled: boolean;
  mode: string;
  publishableKey: string;
  priceMonthlyDisplay: string;
  priceYearlyDisplay: string;
  hasMonthlyPrice: boolean;
  hasYearlyPrice: boolean;
  trialDays: number;
}

const FALLBACK: BillingConfigView = {
  paymentsEnabled: false, mode: "disabled", publishableKey: "",
  priceMonthlyDisplay: "", priceYearlyDisplay: "",
  hasMonthlyPrice: false, hasYearlyPrice: false, trialDays: 0,
};

function buildTimePublishableKey(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return env?.VITE_STRIPE_PUBLISHABLE_KEY ?? "";
  } catch { return ""; }
}

export function PricingSection(props: {
  token: string;
  signedIn: boolean;
  plan: string;
  subscriptionStatus?: string;
  premiumUntil?: string | null;
  cancelAtPeriodEnd?: boolean;
  onAuth: () => void;
  showNotice: (m: string) => void;
}) {
  const [config, setConfig] = useState<BillingConfigView>(FALLBACK);
  const [busy, setBusy] = useState("");
  const isPremium = props.plan === "premium";

  useEffect(() => {
    let cancelled = false;
    fetch("/api/billing/config")
      .then(async (res) => {
        if (!res.ok) throw new Error("no billing config");
        return (await res.json()) as BillingConfigView;
      })
      .then((cfg) => { if (!cancelled) setConfig({ ...FALLBACK, ...cfg }); })
      .catch(() => {
        // Muse preview / any host without the billing endpoint: payments off.
        const pk = buildTimePublishableKey();
        if (!cancelled && pk) setConfig((c) => ({ ...c, publishableKey: pk }));
      });
    return () => { cancelled = true; };
  }, []);

  async function billingRedirect(path: string, body: Record<string, unknown>, label: string) {
    if (!props.signedIn) { props.onAuth(); return; }
    setBusy(label);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: props.token, ...body }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Billing is not available yet.");
      window.location.href = data.url;
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "Billing is not available yet.");
      setBusy("");
    }
  }

  const statusLine = !props.signedIn
    ? "Free forever for the essentials. Premium is being prepared for launch."
    : isPremium
      ? `Premium${props.subscriptionStatus && props.subscriptionStatus !== "none" ? ` · ${props.subscriptionStatus.replace("_", " ")}` : ""}` +
        `${props.premiumUntil ? ` · until ${new Date(props.premiumUntil).toLocaleDateString()}` : ""}` +
        `${props.cancelAtPeriodEnd ? " · cancels at period end" : ""}`
      : props.subscriptionStatus === "past_due" || props.subscriptionStatus === "grace"
        ? "Premium payment is past due — you're in the grace period. Update your card to keep Premium."
        : "You're on Free. Premium is being prepared for launch — no payment is taken yet.";

  return (
    <section aria-label="Plans and pricing" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="font-display text-2xl">Plans</h2>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]" role="status">{statusLine}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-[var(--surface2)] p-4">
          <h3 className="font-display text-xl">Free</h3>
          <p className="mt-1 font-extrabold">CA$0</p>
          <ul className="mt-2 space-y-1 text-sm font-bold text-[var(--dim)]">
            <li>Full library, ingredient matching, 49 dietary filters</li>
            <li>Create private/public recipes, shopping list, meal planner</li>
            <li>Up to 10 collections, household sharing</li>
            <li>Developer API free quota (1,000 calls/month)</li>
          </ul>
          {!isPremium && props.signedIn && <p className="mt-3 text-sm font-extrabold text-[var(--basil)]">Your current plan</p>}
        </div>
        <div className="rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] p-4">
          <h3 className="font-display text-xl">Premium</h3>
          <p className="mt-1 font-extrabold">
            {config.priceMonthlyDisplay || "Price announced at launch"}
            {config.priceYearlyDisplay ? <span className="block text-sm text-[var(--dim)]">or {config.priceYearlyDisplay}</span> : null}
          </p>
          <ul className="mt-2 space-y-1 text-sm font-bold text-[var(--dim)]">
            <li>Up to 50 collections and larger photo storage</li>
            <li>Advanced meal-plan exports</li>
            <li>Developer API starter quota included</li>
            <li>Priority support</li>
            {config.trialDays > 0 && <li>{config.trialDays}-day free trial</li>}
          </ul>
          {isPremium ? (
            <button type="button" disabled={!config.paymentsEnabled || busy !== ""}
              onClick={() => void billingRedirect("/api/billing/portal", {}, "portal")}
              className="mt-3 rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)] disabled:opacity-50">
              {busy === "portal" ? "Opening…" : "Manage billing"}
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy !== ""}
                onClick={() => {
                  if (!config.paymentsEnabled) {
                    props.showNotice("Premium payments switch on at launch (Stripe test mode first). No payment is taken yet.");
                    return;
                  }
                  void billingRedirect("/api/billing/checkout", { interval: "monthly" }, "monthly");
                }}
                className="rounded-full bg-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
                {busy === "monthly" ? "Opening checkout…" : config.paymentsEnabled ? "Upgrade monthly" : "Premium — coming at launch"}
              </button>
              {config.paymentsEnabled && config.hasYearlyPrice && (
                <button type="button" disabled={busy !== ""}
                  onClick={() => void billingRedirect("/api/billing/checkout", { interval: "yearly" }, "yearly")}
                  className="rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)] disabled:opacity-50">
                  {busy === "yearly" ? "Opening checkout…" : "Upgrade yearly"}
                </button>
              )}
            </div>
          )}
          <p className="mt-2 text-xs font-bold text-[var(--dim)]">
            {config.paymentsEnabled
              ? `Secure checkout by Stripe${config.mode === "test" ? " (test mode — use a Stripe test card, no real charge)" : ""}. Cancel anytime; Premium runs to the end of the paid period.`
              : "No payment is taken in this beta. Testers may receive Premium by admin grant."}
          </p>
        </div>
      </div>
    </section>
  );
}

/** Admin-only tester grant control (no payment involved). */
export function AdminGrantPremium(props: { token: string; showNotice: (m: string) => void; invalidate: () => void }) {
  const [email, setEmail] = useState("");
  const [months, setMonths] = useState("12");
  const [busy, setBusy] = useState(false);
  async function grant(m: number) {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const res = await api.adminGrantPremium({ token: props.token, email: email.trim(), months: m });
      props.invalidate();
      props.showNotice(m === 0
        ? `${res.email} is back on Free.`
        : `Premium granted to ${res.email}${res.premiumUntil ? ` until ${new Date(res.premiumUntil).toLocaleDateString()}` : ""}.`);
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "Couldn't update that grant.");
    } finally { setBusy(false); }
  }
  return (
    <div>
      <h3 className="font-extrabold">Grant Premium (testers, no payment)</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="grant-email">Grant Premium to email</label>
        <input {...FIELDS.adminGrantPremium.email} id="grant-email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="Tester email" className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5" />
        <label className="sr-only" htmlFor="grant-months">Months</label>
        <input {...FIELDS.adminGrantPremium.months} id="grant-months" value={months} onChange={(e) => setMonths(e.target.value)}
          className="w-24 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5" />
        <button type="button" disabled={busy || !email.trim()} onClick={() => void grant(Math.max(1, Number(months) || 12))}
          className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">Grant</button>
        <button type="button" disabled={busy || !email.trim()} onClick={() => void grant(0)}
          className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold disabled:opacity-50">Revoke grant</button>
      </div>
    </div>
  );
}
