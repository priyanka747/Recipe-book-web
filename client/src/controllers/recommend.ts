// CONTROLLER layer: recommendation engine ("Recommended for you").
// Scoring model over the user's own signals — selected ingredient pills and
// inventory, dietary restrictions, viewed/saved/cooked/rated recipes, created
// recipes, favourite cuisines/categories/flavours, time preference, shopping
// list, serving pairings, season and time of day. No external AI service.
// Hard rules: never recommend a recipe violating the selected dietary
// restrictions, never another user's private recipe (the feed only contains
// recipes the viewer may see), and keep sections diverse.
import type { Recipe } from "../models/recipe";
import { matchOf } from "./search";
import { connectedRecipes } from "../models/connected";

export interface RecSignals {
  have: Set<string>;
  dietary: Set<string>;
  saved: Set<string>;
  viewedRefs: string[];
  ratedRefs: Map<string, number>;
  shoppingIds: Set<string>;
  expiringIds: Set<string>;
  notInterested: Set<string>;
  moreLikeThis: Set<string>;
  personalization: boolean;
  seed: number;
}

export interface Recommendation { recipe: Recipe; reason: string; pct: number; missing: number }
export interface RecSection { id: string; title: string; items: Recommendation[] }

const FLAVOURS = ["vanilla", "chocolate", "cocoa", "coffee", "mocha", "lemon", "orange", "lime", "strawberry", "blueberry", "raspberry", "mango", "pineapple", "banana", "apple cinnamon", "carrot", "pumpkin", "chai", "cardamom", "saffron", "rose", "pistachio", "coconut", "matcha", "mint", "peanut butter", "hazelnut", "caramel", "red velvet", "funfetti", "gingerbread", "turmeric", "paan", "thandai", "jaggery"];
const flavourOf = (r: Recipe) => FLAVOURS.filter((f) => `${r.title} ${r.keywords}`.toLowerCase().includes(f));

function seasonBoost(r: Recipe, now: Date): { score: number; reason?: string } {
  const month = now.getMonth();
  const hour = now.getHours();
  const text = `${r.title} ${r.course}`.toLowerCase();
  if ((month >= 5 && month <= 7) && (r.course === "Drinks" || r.course === "Salads" || /ice cream|sorbet|lemonade|chaas|lassi/.test(text)))
    return { score: 6, reason: "Cooling pick for the season" };
  if ((month === 11 || month <= 1) && (r.course === "Soups" || /hot chocolate|khichdi|stew/.test(text)))
    return { score: 6, reason: "Warming pick for the season" };
  if (hour < 11 && (r.course === "Breakfast" || r.course === "Pancakes")) return { score: 5, reason: "Good morning — breakfast idea" };
  if (hour >= 15 && hour < 18 && (r.course === "Snacks" || r.course === "Mug Cakes")) return { score: 5, reason: "Tea-time idea" };
  return { score: 0 };
}

export function recommend(all: Recipe[], s: RecSignals, now = new Date()): RecSection[] {
  const byRef = new Map(all.map((r) => [r.ref, r]));
  // Hard dietary rule + not-interested + only recipes the viewer may see
  // (private recipes of others never enter `all`).
  const eligible = all.filter((r) =>
    [...s.dietary].every((d) => r.dietary.includes(d)) && !s.notInterested.has(r.ref),
  );
  const likedRefs = s.personalization
    ? [...s.saved, ...s.viewedRefs, ...[...s.ratedRefs].filter(([, stars]) => stars >= 4).map(([ref]) => ref), ...s.moreLikeThis]
    : [];
  const liked = likedRefs.map((ref) => byRef.get(ref)).filter((r): r is Recipe => Boolean(r));
  const cuisineCount = new Map<string, number>();
  const courseCount = new Map<string, number>();
  const flavourCount = new Map<string, number>();
  const dietaryCount = new Map<string, number>();
  let timeSum = 0;
  for (const r of liked) {
    cuisineCount.set(r.cuisine, (cuisineCount.get(r.cuisine) ?? 0) + 1);
    courseCount.set(r.course, (courseCount.get(r.course) ?? 0) + 1);
    for (const f of flavourOf(r)) flavourCount.set(f, (flavourCount.get(f) ?? 0) + 1);
    for (const d of r.dietary) dietaryCount.set(d, (dietaryCount.get(d) ?? 0) + 1);
    timeSum += r.time;
  }
  const avgTime = liked.length ? timeSum / liked.length : 0;
  const created = all.filter((r) => r.source === "mine");
  for (const r of created) cuisineCount.set(r.cuisine, (cuisineCount.get(r.cuisine) ?? 0) + 1);

  interface Scored { r: Recipe; score: number; reasons: string[]; pct: number; missing: number }
  const scored: Scored[] = eligible.map((r) => {
    const m = matchOf(r, s.have);
    const missing = m.total - m.haveCount;
    let score = 0;
    const reasons: string[] = [];
    if (s.have.size && m.haveCount > 0) {
      score += m.pct * 0.9;
      reasons.push(`Uses ${m.haveCount}/${m.total} ingredients you have (${m.pct}% match)`);
    }
    if (s.personalization) {
      const cc = cuisineCount.get(r.cuisine) ?? 0;
      if (cc) { score += Math.min(18, cc * 4); reasons.push(`${r.cuisine} like your saved recipes`); }
      const kc = courseCount.get(r.course) ?? 0;
      if (kc) score += Math.min(10, kc * 2);
      const sharedFlavours = flavourOf(r).filter((f) => flavourCount.has(f));
      if (sharedFlavours.length) { score += sharedFlavours.length * 5; reasons.push(`${sharedFlavours[0]} flavour you like`); }
      const sharedDietary = r.dietary.filter((d) => (dietaryCount.get(d) ?? 0) >= 2 && ["eggless", "gluten-free", "dairy-free", "vegan", "no-onion-garlic", "nut-free"].includes(d));
      if (sharedDietary.length >= 2) reasons.push(`${sharedDietary.slice(0, 2).join(" + ")} like your saved recipes`);
      if (avgTime && Math.abs(r.time - avgTime) <= 15) { score += 4; reasons.push(`About ${r.time} min, your usual cooking time`); }
      if (s.saved.has(r.ref)) score -= 25; // already saved: deprioritise, don't hide
      const shopOverlap = r.ing.filter((i) => s.shoppingIds.has(i.id)).length;
      if (shopOverlap) { score += shopOverlap * 3; reasons.push("Uses items on your shopping list"); }
    }
    const season = seasonBoost(r, now);
    score += season.score;
    if (season.reason && !reasons.length) reasons.push(season.reason);
    if (r.ratingCount > 0) { score += r.ratingAvg * 2; if (!reasons.length) reasons.push(`Rated ${r.ratingAvg}★ by cooks`); }
    // Deterministic shuffle component for Refresh.
    score += ((hash(r.ref) + s.seed * 7919) % 100) / 25;
    if (!reasons.length) reasons.push(liked.length ? "Popular in the library" : "Popular pick to start with");
    return { r, score, reasons, pct: m.pct, missing };
  });

  const used = new Set<string>();
  const pick = (list: Scored[], n: number, reasonOverride?: (x: Scored) => string): Recommendation[] => {
    const out: Recommendation[] = [];
    const courseSeen = new Map<string, number>();
    for (const x of [...list].sort((a, b) => b.score - a.score)) {
      if (used.has(x.r.ref)) continue;
      // Diversity: at most 2 per course in a section.
      if ((courseSeen.get(x.r.course) ?? 0) >= 2) continue;
      courseSeen.set(x.r.course, (courseSeen.get(x.r.course) ?? 0) + 1);
      used.add(x.r.ref);
      out.push({ recipe: x.r, reason: reasonOverride ? reasonOverride(x) : x.reasons[0]!, pct: x.pct, missing: x.missing });
      if (out.length >= n) break;
    }
    return out;
  };

  const sections: RecSection[] = [];
  if (s.have.size) {
    sections.push({ id: "best-match", title: "Best matches with what you have", items: pick(scored.filter((x) => x.pct >= 60), 6) });
    sections.push({
      id: "almost", title: "Almost there — 1 or 2 missing",
      items: pick(scored.filter((x) => x.missing >= 1 && x.missing <= 2 && x.pct >= 40), 6,
        (x) => `Only ${x.missing} ingredient${x.missing > 1 ? "s" : ""} missing (${x.pct}% match)`),
    });
  }
  if (s.expiringIds.size) {
    const expiring = scored.filter((x) => x.r.ing.some((i) => s.expiringIds.has(i.id)));
    if (expiring.length) sections.push({
      id: "expiring", title: "Use it up before it expires",
      items: pick(expiring, 6, (x) => `Uses ${x.r.ing.find((i) => s.expiringIds.has(i.id))?.label ?? "an ingredient"} before it expires`),
    });
  }
  const anchor = liked.find((r) => s.moreLikeThis.has(r.ref)) ?? liked[0];
  if (s.personalization && anchor) {
    const similar = scored.filter((x) => x.r.ref !== anchor.ref &&
      (x.r.cuisine === anchor.cuisine || x.r.course === anchor.course || flavourOf(x.r).some((f) => flavourOf(anchor).includes(f))));
    sections.push({
      id: "because", title: `Because you liked ${anchor.title}`,
      items: pick(similar, 6, () => `Similar taste to ${anchor.title}`),
    });
    const pairings = connectedRecipes(anchor, all)
      .filter((r) => !s.notInterested.has(r.ref) && [...s.dietary].every((d) => r.dietary.includes(d)))
      .map((r) => scored.find((x) => x.r.ref === r.ref))
      .filter((x): x is Scored => Boolean(x));
    if (pairings.length) sections.push({
      id: "complete", title: "Complete the meal",
      items: pick(pairings, 6, () => `Pairs with ${anchor.title}`),
    });
    const newCuisine = scored.filter((x) =>
      !cuisineCount.has(x.r.cuisine) && flavourOf(x.r).some((f) => flavourCount.has(f)));
    if (newCuisine.length) sections.push({
      id: "new", title: "Try something new",
      items: pick(newCuisine, 6, (x) => `Familiar flavour, new ${x.r.cuisine} twist`),
    });
  }
  sections.push({
    id: "for-you", title: s.personalization && liked.length ? "Recommended for you" : "Popular & seasonal",
    items: pick(scored, 8),
  });
  return sections.filter((sec) => sec.items.length > 0);
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}
