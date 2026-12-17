// VIEW layer: Developer API page — API key generator, key management,
// endpoint documentation, plans/quotas, terms and changelog. The API is
// built to sell later; payments stay parked until pre-launch, so non-free
// plans are structure-ready and free/test keys work today.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import type { State } from "../models/recipe";
import { inputCls, labelCls } from "./shared";

const SCOPES = ["recipes:read", "ingredients:read", "techniques:read", "recommendations:read"] as const;
const PLANS = [
  { id: "free", label: "Free / Test", limit: "1,000 calls/month", note: "For building and testing. Available now." },
  { id: "starter", label: "Starter", limit: "25,000 calls/month", note: "Small apps and blogs. Pricing at launch." },
  { id: "growth", label: "Growth", limit: "250,000 calls/month", note: "Growing products. Pricing at launch." },
  { id: "enterprise", label: "Enterprise", limit: "2,000,000 calls/month", note: "High volume, custom terms. Pricing at launch." },
];
const ENDPOINTS: [string, string][] = [
  ["GET /api/v1/recipes?ingredients=tomato,rice&dietary=vegan,gluten-free&q=dal&course=&cuisine=&page=1&perPage=20", "Search recipes by ingredients you have (with match % and missing list), dietary filters, text, course and cuisine. Paginated."],
  ["GET /api/v1/recipes/:slug", "Full recipe detail: ingredients with quantities, method, dietary tags, connected component recipes, serving suggestions."],
  ["GET /api/v1/recipes/:slug/serving-suggestions", "What to serve with it — toppings, sides, drinks, garnish, occasion ideas, dietary-safe alternatives."],
  ["GET /api/v1/ingredients?q=&category=&page=&perPage=", "Ingredient catalogue search by name, synonym, old category or 3-tier hierarchy. Each ingredient returns tier1 (department), tier2 (functional group), tier3/canonical_name, synonyms[], pantry_staple_tier (0 assumed, 1 staple half-weight, 2 core), dietary_flags[], substitution_group_id and default_unit_type (weight/volume/count)."],
  ["GET /api/v1/ingredients/:id", "Ingredient encyclopedia page: origin, where it grows, varieties, flavour, nutrition, storage, substitutes, pairings, recipes using it."],
  ["GET /api/v1/dietary", "Dietary filter definitions (vegan, eggless, gluten-free, dairy-free, Jain, allergen free-from…)."],
  ["GET /api/v1/techniques?q=", "Chef's Encyclopedia index: blanching, tadka, laminating, proofing and more."],
  ["GET /api/v1/techniques/:id", "Full technique page: what, why, step-by-step how, temperatures/timings, mistakes and fixes, safety."],
  ["GET /api/v1/recommendations?ingredients=&dietary=&limit=10", "Recommendations from a user's ingredient selection, each with a plain-word reason."],
  ["GET /api/v1/shopping-list?recipes=palak-paneer:8,dal-dhokli:4&ingredients=spinach,rice&dietary=", "One combined shopping list from multiple recipes with servings: same ingredients aggregated, units converted (g/kg, ml/l, counts), have-it ingredients subtracted, grouped by department."],
  ["GET /api/v1/meal-prep?recipes=palak-paneer:4&dietary=", "Meal-prep sessions after shopping: wash/chop, soak/ferment, components, portion/store guidance, then per-recipe cooking tasks with storage and use-by notes."],
];

export function Developer(props: {
  account: State["account"];
  token: string;
  onAuth: () => void;
  showNotice: (m: string) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("My app");
  const [environment, setEnvironment] = useState<"test" | "live">("test");
  const [scopes, setScopes] = useState<Set<string>>(new Set(SCOPES));
  const [expiresInDays, setExpiresInDays] = useState(0);
  const [newKey, setNewKey] = useState("");
  const [testResult, setTestResult] = useState("");
  const keys = useQuery({
    queryKey: ["apiKeys", props.token],
    queryFn: () => api.listApiKeys({ token: props.token }),
    enabled: Boolean(props.account),
  });
  const create = useMutation({
    mutationFn: async () => api.createApiKey({
      token: props.token, name: name.trim() || "My app", environment,
      scopes: SCOPES.filter((s) => scopes.has(s)), plan: "free", expiresInDays,
      ipAllowlist: "", domainAllowlist: "",
    }),
    onSuccess: (d) => { setNewKey(d.apiKey); void keys.refetch(); props.showNotice("API key generated — copy it now, it is shown only once."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't generate that key."),
  });
  const rotate = useMutation({
    mutationFn: async (id: number) => api.rotateApiKey({ token: props.token, id }),
    onSuccess: (d) => { setNewKey(d.apiKey); void keys.refetch(); props.showNotice("Key rotated — the old secret no longer works. Copy the new key now."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't rotate that key."),
  });
  const revoke = useMutation({
    mutationFn: async (id: number) => api.revokeApiKey({ token: props.token, id }),
    onSuccess: () => { void keys.refetch(); props.showNotice("API key revoked."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't revoke that key."),
  });
  async function testCall() {
    if (!newKey) { props.showNotice("Generate a key first, then test it here."); return; }
    try {
      const res = await api.apiV1({ apiKey: newKey, path: "/api/v1/recipes", params: { ingredients: "tomato,rice,onion", dietary: "vegetarian", perPage: 3 } });
      setTestResult(JSON.stringify(res, null, 2).slice(0, 3000));
    } catch (e) {
      setTestResult(e instanceof Error ? e.message : "Test call failed.");
    }
  }

  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onBack} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← All recipes</button>
      <h1 className="font-display mt-4 text-3xl sm:text-4xl">Developer API</h1>
      <p className="mt-1 font-bold text-[var(--dim)]">
        Build on the MatchMyFridge library (MatchMyFridge.com): ingredient matching with match % — like 7/9 ingredients, 78% match — 49 dietary restrictions together, the ingredient
        encyclopedia, Chef's Encyclopedia techniques, serving suggestions and recommendations — one versioned
        REST API (<code>/api/v1</code>), stable slugs, pagination, consistent JSON errors.
      </p>

      <section aria-label="API key generator" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">API key generator</h2>
        {!props.account ? (
          <p className="mt-2 font-bold text-[var(--dim)]">
            <button type="button" onClick={props.onAuth} className="font-extrabold text-[var(--accent)] underline">Sign in</button> to generate a free test API key.
          </p>
        ) : (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="api-key-name" className={labelCls}>Key name</label>
                <input {...FIELDS.createApiKey.name} id="api-key-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="api-key-env" className={labelCls}>Environment</label>
                <select id="api-key-env" value={environment} onChange={(e) => setEnvironment(e.target.value as "test" | "live")} className={inputCls}>
                  <option value="test">Test</option>
                  <option value="live">Live</option>
                </select>
              </div>
              <div>
                <label htmlFor="api-key-expiry" className={labelCls}>Expiry</label>
                <select id="api-key-expiry" value={expiresInDays} onChange={(e) => setExpiresInDays(Number(e.target.value))} className={inputCls}>
                  <option value={0}>Never expires</option>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={365}>1 year</option>
                </select>
              </div>
              <fieldset>
                <legend className={labelCls}>Scopes (permissions)</legend>
                <div className="flex flex-wrap gap-2">
                  {SCOPES.map((s) => (
                    <label key={s} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold">
                      <input type="checkbox" checked={scopes.has(s)} aria-label={`Scope ${s}`}
                        onChange={() => setScopes((prev) => { const next = new Set(prev); if (next.has(s)) next.delete(s); else next.add(s); return next; })}
                        className="h-4 w-4 accent-[#2f7d3b]" />
                      {s}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <button type="button" disabled={create.isPending || scopes.size === 0} onClick={() => create.mutate()}
              className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
              {create.isPending ? "Generating…" : "Generate API key"}
            </button>
            {newKey && (
              <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4">
                <p className="font-extrabold">Your API key — shown once, copy it now:</p>
                <code className="mt-1 block break-all rounded-xl bg-[var(--surface)] p-3 text-sm font-bold">{newKey}</code>
                <p className="mt-2 text-sm font-bold text-[var(--dim)]">We store only a hash of this key, never the key itself. Keep it out of frontend code and logs; call the API over HTTPS from your server.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { void navigator.clipboard.writeText(newKey); props.showNotice("API key copied."); }}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">Copy key</button>
                  <button type="button" onClick={testCall}
                    className="rounded-full bg-[var(--basil)] px-4 py-2 text-sm font-extrabold text-white">Test: GET /api/v1/recipes</button>
                </div>
                {testResult && <pre className="mt-3 max-h-72 overflow-auto rounded-xl bg-[var(--surface)] p-3 text-xs">{testResult}</pre>}
              </div>
            )}
            {(keys.data?.keys ?? []).length > 0 && (
              <div className="mt-5">
                <h3 className="font-extrabold">Your keys</h3>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {keys.data!.keys.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-2 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold">{k.name} <span className="text-[var(--dim)]">({k.prefix}… · {k.environment} · {k.plan})</span></p>
                        <p className="text-sm font-bold text-[var(--dim)]">
                          {k.scopes.join(", ")} · {k.usedThisMonth}/{k.monthlyLimit} calls this month
                          {k.lastUsedAt ? ` · last used ${new Date(k.lastUsedAt).toLocaleDateString()}` : " · never used"}
                          {k.expiresAt ? ` · expires ${new Date(k.expiresAt).toLocaleDateString()}` : ""}
                          {k.revoked ? " · REVOKED" : ""}
                        </p>
                      </div>
                      {!k.revoked && (
                        <>
                          <button type="button" aria-label={`Rotate key ${k.name}`} onClick={() => rotate.mutate(k.id)}
                            className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-extrabold">Rotate</button>
                          <button type="button" aria-label={`Revoke key ${k.name}`} onClick={() => revoke.mutate(k.id)}
                            className="rounded-full border border-[#b3352a] px-3.5 py-2 text-sm font-extrabold text-[#b3352a]">Revoke</button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section aria-label="Authentication" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Authentication</h2>
        <p className="mt-2">Send your key as a Bearer token over HTTPS, from your server — never from browser or mobile frontend code:</p>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-[var(--surface2)] p-3 text-sm">{`curl https://your-domain.example/api/v1/recipes?ingredients=tomato,rice&dietary=vegan \\
  -H "Authorization: Bearer rb_live_…"`}</pre>
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
          Errors are consistent JSON: <code>{`{ "error": { "code": "quota_exceeded", "message": "…" } }`}</code> with
          400/401/403/404/429 status. Rate limit: 120 calls/minute per key, plus your plan's monthly quota.
          Optional IP/domain restrictions can be set per key. Private user recipes and personal data are never
          exposed through the API — only the library and explicitly public/licensed content.
        </p>
      </section>

      <section aria-label="Endpoints" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Endpoints</h2>
        <ul className="mt-3 space-y-3">
          {ENDPOINTS.map(([path, desc]) => (
            <li key={path}>
              <code className="block break-all rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm font-bold">{path}</code>
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">{desc}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Plans and quotas" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Plans & quotas</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className="rounded-2xl bg-[var(--surface2)] p-4">
              <p className="font-display text-xl">{p.label}</p>
              <p className="mt-1 font-extrabold text-[var(--accent)]">{p.limit}</p>
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">{p.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-bold text-[var(--dim)]">Usage is metered per key; over-limit calls return 429 with a clear message. Paid plans open at launch — free/test keys work today.</p>
      </section>

      <section aria-label="Terms and versioning" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Terms & versioning</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 font-bold text-[var(--dim)]">
          <li>Display recipes with attribution to MatchMyFridge; link back to MatchMyFridge.com where practical.</li>
          <li>No bulk copying, scraping or republishing the library as your own dataset.</li>
          <li>Do not use the API to build a competing recipe database.</li>
          <li>Keep keys secret; you are responsible for usage under your keys. We may revoke abusive keys.</li>
          <li>Versioning: <code>/api/v1</code> is stable; breaking changes ship as <code>/api/v2</code> with a changelog and migration window.</li>
        </ul>
        <h3 className="mt-4 font-extrabold">Changelog</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 font-bold text-[var(--dim)]">
          <li>2026-12-17 — Ingredients carry the 3-tier hierarchy (tier1/tier2/canonical_name), synonyms, pantry_staple_tier weighting, dietary_flags, substitution_group_id and default_unit_type.</li>
          <li>2026-12-17 — Shopping-list and meal-prep endpoints (combined list from recipes + servings; prep sessions after shopping). API plans align with account tiers: Free account = free quota, Premium = starter quota included.</li>
          <li>2026-12-17 — API v1: recipes, ingredients encyclopedia, dietary, techniques, serving suggestions, recommendations; key generator with scopes, quotas, rotate/revoke.</li>
        </ul>
      </section>
    </div>
  );
}
