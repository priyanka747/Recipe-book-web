// CONTROLLER layer: search, matching and filtering logic (pure functions over models).
import type { Recipe } from "../models/recipe";
import { DIETARY_BY_ID, ingredientDietaryFlags } from "../models/dietary";
import { INGREDIENTS } from "../data/ingredients";
import { STAPLE_WEIGHT, hierarchyOf, substitutesFor } from "../models/hierarchy";

const ING_BY_ID_LOCAL = new Map(INGREDIENTS.map((i) => [i.id, i]));

/* ---- typo-tolerant search ---- */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length]![b.length]!;
}
function wordMatches(token: string, word: string): boolean {
  if (word === token) return true;
  // Prefix matches need enough letters to mean something: without this,
  // "assamese" matched the word "a" and "mughlai" matched "mug" cakes.
  if (token.length >= 3 && word.startsWith(token)) return true;
  if (word.length >= 4 && token.startsWith(word)) return true;
  if (token.length >= 8) return editDistance(token, word) <= 2;
  if (token.length >= 4) return editDistance(token, word) <= 1;
  return false;
}
// Search haystacks are cached per recipe so filtering 500+ recipes stays
// fast on a phone while typing.
const hayCache = new WeakMap<Recipe, { hay: string; hayWords: string[]; titleWords: string[] }>();
function haystack(r: Recipe) {
  let cached = hayCache.get(r);
  if (!cached) {
    const dietaryWords = r.dietary.map((id) => DIETARY_BY_ID.get(id)?.label ?? id).join(" ");
    const hay = [
      r.title, r.cuisine, r.course, r.dishType, r.region, r.desc, r.keywords, dietaryWords,
      r.diet === "veg" ? "vegetarian veg" : "non vegetarian nonveg meat",
      r.egg ? "egg" : "eggless no egg eggfree",
      r.og ? "onion garlic" : "no onion no garlic onionfree garlicfree",
      r.source === "mine" ? "my recipe mine" : r.source === "community" ? `community ${r.ownerName ?? ""}` : "library",
      r.equipment.join(" "), r.spice, r.budget, r.level, r.tested === "self-tested" ? "tested" : "",
      ...r.ing.map((i) => i.label),
    ].join(" ").toLowerCase();
    cached = {
      hay,
      hayWords: hay.split(/[^a-z0-9]+/).filter(Boolean),
      titleWords: r.title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
    };
    hayCache.set(r, cached);
  }
  return cached;
}
export function searchScore(r: Recipe, query: string): number | null {
  const tokens = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!tokens.length) return 0;
  const { hay, hayWords, titleWords } = haystack(r);
  let score = 0;
  for (const token of tokens) {
    if (titleWords.some((w) => wordMatches(token, w))) score += 5;
    else if (hay.includes(token)) score += 2;
    else if (hayWords.some((w) => wordMatches(token, w))) score += 1;
    else return null;
  }
  return score;
}

export interface SwapOffer {
  missingId: string;
  missingLabel: string;
  substituteId: string;
  substituteLabel: string;
  groupId: string;
}

/**
 * Weighted ingredient match.
 * - Tier 0 (water, salt, black pepper, basic cooking oil) is assumed in
 *   every kitchen: listed in `assumed`, never counted as missing.
 * - Tier 1 common staples count at half weight and are labelled staples.
 * - Tier 2 core ingredients count at full weight.
 * `haveCount/total` is the plain fraction of counted ingredients and `pct`
 * is the weighted percentage, so the fraction stays understandable and the
 * percentage is never inflated beyond the weights explained in the UI.
 * Swap offers: a missing ingredient whose substitution group contains
 * something the cook already has. A swap is never offered if the substitute
 * would violate a selected dietary restriction.
 */
export function matchOf(r: Recipe, have: Set<string>, restrictions?: Set<string>) {
  const labelOf = new Map(r.ing.map((i) => [i.id, i.label]));
  const ids = [...new Set(r.ing.map((i) => i.id))];
  const assumed: string[] = [];
  const stapleMissing: string[] = [];
  const swaps: SwapOffer[] = [];
  let haveCount = 0;
  let total = 0;
  let weightedHave = 0;
  let weightedTotal = 0;
  let weightedSwap = 0;
  for (const id of ids) {
    const ing = ING_BY_ID_LOCAL.get(id);
    const tier = ing ? hierarchyOf(ing).pantry_staple_tier : 2;
    if (tier === 0) { assumed.push(labelOf.get(id) ?? id); continue; }
    const w = STAPLE_WEIGHT[tier] ?? 1;
    total += 1;
    weightedTotal += w;
    if (have.has(id)) {
      haveCount += 1;
      weightedHave += w;
      weightedSwap += w;
    } else {
      if (tier === 1) stapleMissing.push(labelOf.get(id) ?? id);
      const subId = substitutesFor(id).find((s) => {
        if (!have.has(s)) return false;
        if (restrictions?.size) {
          const flags = ingredientDietaryFlags(s);
          // The substitute must itself satisfy every selected restriction.
          for (const restriction of restrictions) if (!flags.includes(restriction)) return false;
        }
        return true;
      });
      if (subId) {
        weightedSwap += w;
        swaps.push({
          missingId: id,
          missingLabel: labelOf.get(id) ?? id,
          substituteId: subId,
          substituteLabel: ING_BY_ID_LOCAL.get(subId)?.name ?? subId,
          groupId: hierarchyOf(ing ?? { id, name: id, cat: "", aliases: [], sub: "", region: "" }).substitution_group_id ?? "",
        });
      }
    }
  }
  const pct = weightedTotal ? Math.round((weightedHave / weightedTotal) * 100) : 100;
  const swapPct = weightedTotal ? Math.round((weightedSwap / weightedTotal) * 100) : 100;
  return {
    haveCount, total, pct,
    assumed, stapleMissing, swaps, swapPct,
    weightedHave, weightedTotal,
  };
}

export interface RecipeFilters {
  query: string;
  source: "all" | "mine" | "library" | "community";
  /** Multi-select dietary restrictions: a recipe must satisfy ALL of them. */
  dietary: Set<string>;
  course: string;
  dishType: string;
  timeBucket: string;
  region: string;
  savedOnly: boolean;
  equipment?: string;
  difficulty?: string;
  spice?: string;
  budget?: string;
  curated?: string;
  /** Veg / non-veg quick filter. */
  veg?: "all" | "veg" | "nonveg";
  /** Result ordering; "best" keeps the original search/match ranking. */
  sort?: "best" | "match" | "quickest" | "rating" | "title" | "title-desc";
}

/** Curated collections: festival, seasonal and kids lunchbox picks by keyword/course. */
export const CURATED: { id: string; label: string; test: (r: Recipe) => boolean }[] = [
  { id: "all", label: "All collections", test: () => true },
  { id: "gujarati", label: "Gujarati", test: (r) => r.cuisine === "Gujarati" },
  { id: "punjabi", label: "Punjabi", test: (r) => r.cuisine === "Punjabi" },
  { id: "south-indian", label: "South Indian", test: (r) => ["South Indian", "Kerala", "Karnataka", "Mangalore", "Chettinad", "Andhra", "Hyderabadi", "Tamil"].includes(r.cuisine) },
  { id: "maharashtrian", label: "Maharashtrian (Marathi)", test: (r) => ["Maharashtrian", "Mumbai Street Food"].includes(r.cuisine) },
  { id: "rajasthani", label: "Rajasthani", test: (r) => r.cuisine === "Rajasthani" },
  { id: "bengali", label: "Bengali (Bangla)", test: (r) => ["Bengali", "Kolkata Street Food"].includes(r.cuisine) },
  { id: "assamese", label: "Assamese", test: (r) => r.cuisine === "Assamese" },
  { id: "mughlai", label: "Mughlai", test: (r) => r.cuisine === "Mughlai" },
  { id: "pastries", label: "Pastries (Baking)", test: (r) => r.course === "Pastries" || r.dishType === "Pastry" },
  { id: "pancakes", label: "Pancakes", test: (r) => r.course === "Pancakes" },
  { id: "mug-cakes", label: "Microwave Mug Cakes", test: (r) => r.course === "Mug Cakes" },
  { id: "components", label: "Make-your-own components", test: (r) => r.course === "Components" || r.course === "Spice Blends" },
  { id: "gf-eggless-df", label: "Gluten-free + Eggless + Dairy-free", test: (r) => ["gluten-free", "eggless", "dairy-free"].every((d) => r.dietary.includes(d)) },
  { id: "indian-sweets", label: "Indian Sweets & Mithai", test: (r) => /mithai|gulab jamun|jalebi|falooda|ghevar|nankhatai|phirni|mishti doi|rosogolla|rasgulla|sandesh|mysore pak|kesari bath|sheer khurma|basundi|mohanthal|shrikhand|modak|kuzhi paniyaram|gajar halwa|rice kheer|kulfi/i.test(`${r.title} ${r.keywords}`) },
  { id: "diwali", label: "Diwali & festive sweets", test: (r) => /diwali|mithai|ladoo|laddu|barfi|burfi|halwa|kheer|gulab|jalebi|peda|festival/i.test(`${r.title} ${r.keywords}`) },
  { id: "christmas", label: "Christmas baking", test: (r) => /christmas|gingerbread|fruit cake|plum cake|mince|stollen|panettone|shortbread|eggnog/i.test(`${r.title} ${r.keywords}`) },
  { id: "ramadan", label: "Ramadan & Eid", test: (r) => /ramadan|eid|iftar|date|falooda|haleem|biryani|kebab|samosa|pakora/i.test(`${r.title} ${r.keywords}`) },
  { id: "summer", label: "Summer coolers", test: (r) => r.course === "Drinks" || /salad|cooler|lemonade|smoothie|ice cream|sorbet|raita|chaas|lassi/i.test(r.title) },
  { id: "winter", label: "Winter warmers", test: (r) => r.course === "Soups" || /stew|curry|roast|hot chocolate|chai|khichdi|porridge/i.test(r.title) },
  { id: "lunchbox", label: "Kids lunchbox", test: (r) => r.dietary.includes("kid-friendly") || ["Muffins", "Energy Bars", "Sandwich / Wrap"].includes(r.dishType) || /lunchbox|kids/i.test(`${r.title} ${r.keywords}`) },
  { id: "party", label: "Party & sharing", test: (r) => r.course === "Starters" || r.course === "Snacks" || r.dishType === "Dip / Sauce" },
];

/** Applies every filter together, then ranks: search score, else match %, else title. */
export function filterRecipes(
  recipes: Recipe[],
  have: Set<string>,
  saved: Set<string>,
  f: RecipeFilters,
): { r: Recipe; pct: number; missing: number }[] {
  const scored: { r: Recipe; score: number; pct: number; missing: number }[] = [];
  for (const r of recipes) {
    if (f.source === "mine" && r.source !== "mine") continue;
    if (f.source === "library" && r.source !== "library") continue;
    if (f.source === "community" && r.source !== "community") continue;
    if (f.dietary.size && ![...f.dietary].every((d) => r.dietary.includes(d))) continue;
    if (f.course !== "All" && r.course !== f.course) continue;
    if (f.dishType !== "All" && r.dishType !== f.dishType) continue;
    if (f.region !== "All" && r.region !== f.region) continue;
    if (f.timeBucket === "15" && r.time > 15) continue;
    if (f.timeBucket === "30" && r.time > 30) continue;
    if (f.timeBucket === "60" && r.time > 60) continue;
    if (f.timeBucket === "over60" && r.time <= 60) continue;
    if (f.equipment && f.equipment !== "All" && !r.equipment.includes(f.equipment)) continue;
    if (f.difficulty && f.difficulty !== "All" && r.level !== f.difficulty) continue;
    if (f.spice && f.spice !== "All" && r.spice !== f.spice) continue;
    if (f.budget && f.budget !== "All" && r.budget !== f.budget) continue;
    if (f.curated && f.curated !== "all") {
      const c = CURATED.find((x) => x.id === f.curated);
      if (c && !c.test(r)) continue;
    }
    if (f.savedOnly && !saved.has(r.ref)) continue;
    if (f.veg === "veg" && r.diet !== "veg") continue;
    if (f.veg === "nonveg" && r.diet === "veg") continue;
    const score = searchScore(r, f.query);
    if (score === null) continue;
    const m = matchOf(r, have, f.dietary);
    scored.push({ r, score, pct: m.pct, missing: m.total - m.haveCount });
  }
  scored.sort((a, b) => {
    if (f.sort === "match") return b.pct - a.pct || a.missing - b.missing || a.r.title.localeCompare(b.r.title);
    if (f.sort === "quickest") return a.r.time - b.r.time || b.pct - a.pct || a.r.title.localeCompare(b.r.title);
    if (f.sort === "rating") return b.r.ratingAvg - a.r.ratingAvg || b.r.ratingCount - a.r.ratingCount || a.r.title.localeCompare(b.r.title);
    if (f.sort === "title") return a.r.title.localeCompare(b.r.title);
    if (f.sort === "title-desc") return b.r.title.localeCompare(a.r.title);
    if (f.query.trim()) return b.score - a.score || b.pct - a.pct;
    if (have.size) return b.pct - a.pct || a.missing - b.missing || a.r.title.localeCompare(b.r.title);
    return a.r.title.localeCompare(b.r.title);
  });
  return scored;
}
