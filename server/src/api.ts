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
//   /api/v1/shopping-list?recipes=slug:servings,slug:2&ingredients=have,ids&dietary=
//   /api/v1/meal-prep?recipes=slug:servings,slug:2&dietary=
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
  /** "slug:servings,slug:2" for shopping-list / meal-prep. */
  recipes?: string;
}

const ING_META = new Map(API_INGREDIENTS.map((i) => [i.id, i]));
const WEIGHT_TO_G: Record<string, number> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592, lbs: 453.592 };
const VOLUME_TO_ML: Record<string, number> = {
  ml: 1, l: 1000, litre: 1000, litres: 1000, tsp: 5, tbsp: 15, cup: 240, cups: 240,
};

function parseRecipeSelection(raw: string | undefined) {
  return (raw ?? "").split(",").map((part) => part.trim()).filter(Boolean).slice(0, 60)
    .map((part) => {
      const [slug, servingsRaw] = part.split(":");
      const recipe = API_RECIPES.find((r) => r.slug === slug);
      const servings = Math.max(1, Math.min(100, Number(servingsRaw) || recipe?.serves || 4));
      return recipe ? { recipe, servings } : null;
    })
    .filter((x): x is { recipe: Recipe; servings: number } => x !== null);
}

/** Combined shopping list: aggregate same ingredients across recipes,
 *  convert units within weight/volume families, subtract have-it ids,
 *  group by Tier 1 department. Mirrors client/src/controllers/shoppingList. */
function combinedShoppingList(selection: { recipe: Recipe; servings: number }[], have: Set<string>) {
  const lines = new Map<string, {
    ingredientId: string; label: string; department: string; group: string;
    weightG: number; volumeMl: number; counts: Map<string, number>;
    haveIt: boolean; assumed: boolean; forRecipes: Set<string>;
  }>();
  for (const { recipe, servings } of selection) {
    const scale = servings / Math.max(1, recipe.serves);
    for (const ing of recipe.ingredients) {
      const meta = ING_META.get(ing.id);
      let line = lines.get(ing.id);
      if (!line) {
        line = {
          ingredientId: ing.id, label: meta?.name ?? ing.label,
          department: meta?.tier1 ?? "Other", group: meta?.tier2 ?? "",
          weightG: 0, volumeMl: 0, counts: new Map(),
          haveIt: have.has(ing.id), assumed: meta?.pantry_staple_tier === 0,
          forRecipes: new Set(),
        };
        lines.set(ing.id, line);
      }
      line.forRecipes.add(recipe.slug);
      const qty = ing.qty * scale;
      const head = ing.unit.trim().toLowerCase().split(/[\s,]/)[0] ?? "";
      if (!qty) continue;
      if (head in WEIGHT_TO_G) line.weightG += qty * (WEIGHT_TO_G[head] ?? 1);
      else if (head in VOLUME_TO_ML) line.volumeMl += qty * (VOLUME_TO_ML[head] ?? 1);
      else {
        const unit = head || "whole";
        line.counts.set(unit, (line.counts.get(unit) ?? 0) + qty);
      }
    }
  }
  const fmt = (n: number) => String(Math.round(n * 100) / 100);
  return [...lines.values()].map((l) => {
    const parts: string[] = [];
    if (l.weightG > 0) parts.push(l.weightG >= 1000 ? `${fmt(l.weightG / 1000)} kg` : `${fmt(Math.round(l.weightG))} g`);
    if (l.volumeMl > 0) parts.push(l.volumeMl >= 1000 ? `${fmt(l.volumeMl / 1000)} l` : `${fmt(Math.round(l.volumeMl))} ml`);
    for (const [unit, n] of l.counts) parts.push(`${Math.ceil(n)}${unit === "whole" ? "" : ` ${unit}`}`);
    return {
      ingredientId: l.ingredientId, label: l.label, department: l.department, group: l.group,
      quantity: parts.join(" + ") || "as needed",
      haveIt: l.haveIt, assumed: l.assumed, forRecipes: [...l.forRecipes],
    };
  }).sort((a, b) => a.department.localeCompare(b.department) || a.label.localeCompare(b.label));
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
  if (resource === "shopping-list" && parts.length === 3) {
    const denied = need("recipes:read"); if (denied) return denied;
    const selection = parseRecipeSelection(params.recipes)
      .filter(({ recipe }) => dietary.every((d) => recipe.dietary.includes(d)));
    if (!selection.length) {
      return err(400, "no_recipes", "Pass recipes=slug:servings,slug:2 with library slugs (and dietary filters they satisfy).");
    }
    const items = combinedShoppingList(selection, have ?? new Set());
    const departments: Record<string, typeof items> = {};
    for (const item of items.filter((i) => !i.haveIt && !i.assumed)) {
      departments[item.department] = [...(departments[item.department] ?? []), item];
    }
    return { status: 200, body: { data: {
      recipes: selection.map(({ recipe, servings }) => ({ slug: recipe.slug, title: recipe.title, servings })),
      departments,
      alreadyHave: items.filter((i) => i.haveIt && !i.assumed),
      assumedStaples: items.filter((i) => i.assumed).map((i) => i.label),
    } } };
  }
  if (resource === "meal-prep" && parts.length === 3) {
    const denied = need("recipes:read"); if (denied) return denied;
    const selection = parseRecipeSelection(params.recipes)
      .filter(({ recipe }) => dietary.every((d) => recipe.dietary.includes(d)));
    if (!selection.length) {
      return err(400, "no_recipes", "Pass recipes=slug:servings,slug:2 with library slugs (and dietary filters they satisfy).");
    }
    const produce = new Set<string>();
    const components = new Set<string>();
    for (const { recipe } of selection) {
      for (const ing of recipe.ingredients) {
        if (ING_META.get(ing.id)?.tier1 === "Produce") produce.add(ING_META.get(ing.id)?.name ?? ing.label);
      }
      for (const slug of recipe.connected) components.add(slug);
      if (["Components", "Spice Blends", "Sauces & Dips"].includes(recipe.course)) components.add(recipe.slug);
    }
    const sessions = [
      { id: "after-shopping", title: "Prep session 1 — after shopping", tasks: [
        ...(produce.size ? [{ kind: "wash-chop", text: `Wash and dry produce: ${[...produce].join(", ")}. Chop sturdy veg now; keep leafy greens whole in a dry cloth.` }] : []),
        ...[...components].map((slug) => ({ kind: "component", text: `Make component ${slug} (batter/dough/blend/sauce); fridge sealed and labelled.` })),
        { kind: "portion-store", text: "Portion and label with dish + date. Cooked food fridge 3-4 days; freeze grains, beans, sauces and extra portions." },
      ] },
      ...selection.map(({ recipe, servings }) => ({
        id: `cook-${recipe.slug}`, title: `Cook ${recipe.title}`,
        tasks: [
          ...(recipe.restMinutes >= 30
            ? [{ kind: "soak-ferment", text: `Start ${recipe.restMinutes} minutes of resting/fermenting/proofing ahead (night before if needed).` }] : []),
          { kind: "cook", text: `Cook ${recipe.title} (serves ${servings}, about ${recipe.timeMinutes} minutes). Leftovers: cool within 1 hour, fridge sealed, eat within 3-4 days, reheat to 74C/165F.` },
        ],
      })),
    ];
    return { status: 200, body: { data: {
      recipes: selection.map(({ recipe, servings }) => ({ slug: recipe.slug, title: recipe.title, servings })),
      sessions,
    } } };
  }
  return err(404, "not_found", `Unknown endpoint /${clean}. See developer documentation.`);
}
