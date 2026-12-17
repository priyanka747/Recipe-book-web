// API layer (portable, hosting-independent): versioned /api/v1 endpoints over
// the public library snapshot. This module is pure logic — no platform APIs —
// so it can be mounted behind any HTTP server when the API is sold publicly.
// Authentication, quotas and metering live in actions.ts (apiV1 action);
// today the same dispatch is reachable through that action, and the REST
// paths below are the stable public contract documented for developers.
//
// Endpoints (all GET, JSON, Bearer API key):
//   /api/v1/recipes?ingredients=tomato,rice&dietary=vegan,gluten-free&q=dal&course=&cuisine=&page=1&perPage=20
//   /api/v1/recipes/:slug
//   /api/v1/recipes/:slug/serving-suggestions
//   /api/v1/ingredients?q=&category=&page=&perPage=
//   /api/v1/ingredients/:id           (includes encyclopedia facts)
//   /api/v1/dietary                   (filter definitions)
//   /api/v1/techniques?q=             (Chef's Encyclopedia)
//   /api/v1/techniques/:id
//   /api/v1/recommendations?ingredients=&dietary=&limit=
// Errors: { error: { code, message } } with 400/401/403/404/429 semantics.
// Only library/public content is served — private user recipes and personal
// data are never exposed through the API.
import { API_RECIPES, API_INGREDIENTS, API_DIETARY, API_TECHNIQUES, API_DATA_VERSION } from "./api-data";

export const API_PLANS = {
  free: { label: "Free / Test", monthlyLimit: 1000 },
  starter: { label: "Starter", monthlyLimit: 25000 },
  growth: { label: "Growth", monthlyLimit: 250000 },
  enterprise: { label: "Enterprise", monthlyLimit: 2000000 },
} as const;
export type ApiPlan = keyof typeof API_PLANS;

export const API_SCOPES = ["recipes:read", "ingredients:read", "techniques:read", "recommendations:read"] as const;

export interface ApiResult { status: number; body: unknown }
const err = (status: number, code: string, message: string): ApiResult => ({ status, body: { error: { code, message } } });

import type { ApiRecipe as Recipe } from "./api-data";

function summary(r: Recipe, have?: Set<string>) {
  const ids = [...new Set(r.ingredients.map((i) => i.id))];
  const haveCount = have ? ids.filter((id) => have.has(id)).length : 0;
  return {
    id: r.id, slug: r.slug, title: r.title, cuisine: r.cuisine, course: r.course,
    dishType: r.dishType, region: r.region, timeMinutes: r.timeMinutes,
    restMinutes: r.restMinutes, totalMinutes: r.totalMinutes, serves: r.serves,
    level: r.level, diet: r.diet, dietary: r.dietary, description: r.description,
    ...(have ? { match: { have: haveCount, total: ids.length, percent: ids.length ? Math.round((haveCount / ids.length) * 100) : 0, missing: ids.filter((id) => !have.has(id)) } } : {}),
  };
}

function paginate<T>(items: T[], page: number, perPage: number) {
  const p = Math.max(1, page || 1);
  const pp = Math.min(100, Math.max(1, perPage || 20));
  return {
    data: items.slice((p - 1) * pp, p * pp),
    pagination: { page: p, perPage: pp, total: items.length, totalPages: Math.max(1, Math.ceil(items.length / pp)) },
  };
}

export interface ApiParams {
  q?: string; ingredients?: string; dietary?: string; course?: string; cuisine?: string;
  category?: string; page?: number; perPage?: number; limit?: number;
}

/** Dispatch one /api/v1 request. `scopes` are the key's granted scopes. */
export function dispatchApiV1(path: string, params: ApiParams, scopes: string[]): ApiResult {
  const clean = path.replace(/^\/+|\/+$/g, "");
  const parts = clean.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "v1") return err(404, "not_found", "Unknown API version. Use /api/v1/…");
  const resource = parts[2] ?? "";
  const need = (scope: string): ApiResult | null =>
    scopes.includes(scope) ? null : err(403, "insufficient_scope", `This API key does not have the ${scope} scope.`);
  const have = params.ingredients ? new Set(params.ingredients.split(",").map((s) => s.trim()).filter(Boolean)) : undefined;
  const dietary = params.dietary ? params.dietary.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const q = (params.q ?? "").toLowerCase().trim();

  if (resource === "recipes" && parts.length === 3) {
    const denied = need("recipes:read"); if (denied) return denied;
    let list = API_RECIPES.filter((r) =>
      (!params.course || r.course === params.course) &&
      (!params.cuisine || r.cuisine.toLowerCase() === params.cuisine.toLowerCase()) &&
      dietary.every((d) => r.dietary.includes(d)) &&
      (!q || `${r.title} ${r.cuisine} ${r.course} ${r.keywords} ${r.description}`.toLowerCase().includes(q)),
    );
    const summaries = list.map((r) => summary(r, have));
    if (have) summaries.sort((a, b) => (b.match?.percent ?? 0) - (a.match?.percent ?? 0));
    else summaries.sort((a, b) => a.title.localeCompare(b.title));
    return { status: 200, body: { version: API_DATA_VERSION, ...paginate(summaries, params.page ?? 1, params.perPage ?? 20) } };
  }
  if (resource === "recipes" && parts.length >= 4) {
    const denied = need("recipes:read"); if (denied) return denied;
    const recipe = API_RECIPES.find((r) => r.slug === parts[3]);
    if (!recipe) return err(404, "recipe_not_found", `No library recipe with slug "${parts[3]}".`);
    if (parts[4] === "serving-suggestions") {
      return { status: 200, body: { recipe: recipe.slug, servingSuggestions: recipe.servingSuggestions } };
    }
    if (parts.length > 4) return err(404, "not_found", "Unknown recipe sub-resource.");
    return { status: 200, body: { data: { ...recipe, ...(have ? { match: summary(recipe, have).match } : {}) } } };
  }
  if (resource === "ingredients" && parts.length === 3) {
    const denied = need("ingredients:read"); if (denied) return denied;
    const list = API_INGREDIENTS.filter((i) =>
      (!params.category || i.cat === params.category) &&
      (!q || `${i.name} ${i.aliases.join(" ")} ${i.sub}`.toLowerCase().includes(q)),
    ).map(({ encyclopedia: _e, ...rest }) => rest);
    return { status: 200, body: { version: API_DATA_VERSION, ...paginate(list, params.page ?? 1, params.perPage ?? 20) } };
  }
  if (resource === "ingredients" && parts.length === 4) {
    const denied = need("ingredients:read"); if (denied) return denied;
    const ing = API_INGREDIENTS.find((i) => i.id === parts[3]);
    if (!ing) return err(404, "ingredient_not_found", `No ingredient with id "${parts[3]}".`);
    const usedIn = API_RECIPES.filter((r) => r.ingredients.some((x) => x.id === ing.id)).slice(0, 20).map((r) => ({ slug: r.slug, title: r.title }));
    return { status: 200, body: { data: { ...ing, recipesUsing: usedIn } } };
  }
  if (resource === "dietary" && parts.length === 3) {
    return { status: 200, body: { data: API_DIETARY } };
  }
  if (resource === "techniques" && parts.length === 3) {
    const denied = need("techniques:read"); if (denied) return denied;
    const list = API_TECHNIQUES.filter((t) =>
      !q || `${t.title} ${t.aliases.join(" ")} ${t.what}`.toLowerCase().includes(q),
    ).map((t) => ({ id: t.id, title: t.title, aliases: t.aliases, what: t.what }));
    return { status: 200, body: { version: API_DATA_VERSION, ...paginate(list, params.page ?? 1, params.perPage ?? 20) } };
  }
  if (resource === "techniques" && parts.length === 4) {
    const denied = need("techniques:read"); if (denied) return denied;
    const tech = API_TECHNIQUES.find((t) => t.id === parts[3]);
    if (!tech) return err(404, "technique_not_found", `No technique with id "${parts[3]}".`);
    return { status: 200, body: { data: tech } };
  }
  if (resource === "recommendations" && parts.length === 3) {
    const denied = need("recommendations:read"); if (denied) return denied;
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const scored = API_RECIPES
      .filter((r) => dietary.every((d) => r.dietary.includes(d)))
      .map((r) => {
        const s = summary(r, have ?? new Set());
        const pct = s.match?.percent ?? 0;
        const missing = s.match?.missing.length ?? 99;
        return { ...s, score: pct * 2 - missing * 3, reason: have?.size ? `Uses ${s.match?.have}/${s.match?.total} of your ingredients (${pct}% match)` : "Popular library pick" };
      })
      .filter((r) => !have?.size || (r.match?.have ?? 0) > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return { status: 200, body: { data: scored } };
  }
  return err(404, "not_found", `Unknown endpoint /${clean}. See developer documentation.`);
}
