// CONTROLLER layer: combined shopping list from multiple recipes.
// Pure functions over models — used by the Shopping builder, the weekly
// planner ("shopping list from this week") and meal-prep generation.
//
// Aggregation rules:
// - Same canonical ingredient merges into one line (synonyms never duplicate).
// - Quantities scale by servings / recipe serves.
// - Units convert within a family using the ingredient's default_unit_type
//   as the preferred family: weight -> g/kg, volume -> ml/l (spoons stay
//   spoons when small), count -> per count-unit (medium, cloves, …).
//   Cross-family amounts (200 g + 2 tbsp flour) are listed together on the
//   one line instead of inventing a density conversion.
// - Ingredients in the have-it inventory are subtracted (marked haveIt,
//   shown separately); Tier 0 assumed staples (salt, pepper, basic oil)
//   are marked assumed and never put on the buy list by default.
import { ING_BY_ID, type Recipe } from "../models/recipe";
import { DEPARTMENTS, hierarchyOf } from "../models/hierarchy";

export interface SelectedRecipe {
  recipe: Recipe;
  servings: number;
}

export interface ShoppingLine {
  ingredientId: string;
  label: string;
  department: string;
  group: string;
  /** Human quantity, e.g. "600 g", "3 tbsp", "4 medium", "200 g + 2 tbsp". */
  quantity: string;
  haveIt: boolean;
  assumed: boolean;
  /** Recipe titles this line is for. */
  forRecipes: string[];
}

const WEIGHT_TO_G: Record<string, number> = {
  g: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000,
  oz: 28.3495, ounce: 28.3495, ounces: 28.3495, lb: 453.592, lbs: 453.592, mg: 0.001,
};
const VOLUME_TO_ML: Record<string, number> = {
  ml: 1, l: 1000, litre: 1000, litres: 1000, liter: 1000, liters: 1000,
  tsp: 5, teaspoon: 5, teaspoons: 5, tbsp: 15, tablespoon: 15, tablespoons: 15,
  cup: 240, cups: 240,
};
const SPOON_UNITS = new Set(["tsp", "teaspoon", "teaspoons", "tbsp", "tablespoon", "tablespoons", "pinch"]);

function headUnit(unit: string): string {
  return unit.trim().toLowerCase().split(/[\s,]/)[0] ?? "";
}
function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

interface Bucket {
  weightG: number;
  volumeMl: number;
  volumeSpoonOnly: boolean;
  counts: Map<string, number>;
  unquantified: number;
}

export function buildShoppingList(
  selected: SelectedRecipe[],
  have: Set<string>,
): ShoppingLine[] {
  const lines = new Map<string, { label: string; bucket: Bucket; forRecipes: Set<string> }>();
  for (const { recipe, servings } of selected) {
    const scale = servings / Math.max(1, recipe.serves);
    for (const ing of recipe.ing) {
      let line = lines.get(ing.id);
      if (!line) {
        line = {
          label: ING_BY_ID.get(ing.id)?.name ?? ing.label,
          bucket: { weightG: 0, volumeMl: 0, volumeSpoonOnly: true, counts: new Map(), unquantified: 0 },
          forRecipes: new Set(),
        };
        lines.set(ing.id, line);
      }
      line.forRecipes.add(recipe.title);
      const qty = ing.qty * scale;
      const head = headUnit(ing.unit);
      if (!qty) {
        line.bucket.unquantified += 1;
      } else if (head in WEIGHT_TO_G) {
        line.bucket.weightG += qty * (WEIGHT_TO_G[head] ?? 1);
      } else if (head in VOLUME_TO_ML) {
        line.bucket.volumeMl += qty * (VOLUME_TO_ML[head] ?? 1);
        if (!SPOON_UNITS.has(head)) line.bucket.volumeSpoonOnly = false;
      } else if (head === "pinch") {
        line.bucket.volumeMl += qty * 0.3;
      } else {
        const unit = head || "whole";
        line.bucket.counts.set(unit, (line.bucket.counts.get(unit) ?? 0) + qty);
      }
    }
  }

  const out: ShoppingLine[] = [];
  for (const [ingredientId, line] of lines) {
    const ing = ING_BY_ID.get(ingredientId);
    const h = ing ? hierarchyOf(ing) : null;
    const parts: string[] = [];
    const b = line.bucket;
    // Preferred family first (default_unit_type), others appended honestly.
    const weight = b.weightG > 0
      ? (b.weightG >= 1000 ? `${fmt(b.weightG / 1000)} kg` : `${fmt(Math.round(b.weightG))} g`) : "";
    let volume = "";
    if (b.volumeMl > 0) {
      if (b.volumeSpoonOnly && b.volumeMl <= 90) {
        const tbsp = Math.floor(b.volumeMl / 15);
        const tsp = Math.round((b.volumeMl - tbsp * 15) / 5 * 2) / 2;
        volume = [tbsp ? `${tbsp} tbsp` : "", tsp ? `${fmt(tsp)} tsp` : ""].filter(Boolean).join(" + ")
          || `${fmt(b.volumeMl)} ml`;
      } else if (b.volumeMl >= 1000) volume = `${fmt(b.volumeMl / 1000)} l`;
      else volume = `${fmt(Math.round(b.volumeMl))} ml`;
    }
    const counts = [...b.counts.entries()]
      .map(([unit, n]) => `${Math.ceil(n)}${unit === "whole" ? "" : ` ${unit}`}`);
    const ordered = h?.default_unit_type === "volume"
      ? [volume, weight, ...counts]
      : h?.default_unit_type === "count"
        ? [...counts, weight, volume]
        : [weight, volume, ...counts];
    parts.push(...ordered.filter(Boolean));
    if (!parts.length) parts.push("as needed");
    out.push({
      ingredientId,
      label: line.label,
      department: h?.tier1 ?? "Other",
      group: h?.tier2 ?? "",
      quantity: parts.join(" + "),
      haveIt: have.has(ingredientId),
      assumed: h?.pantry_staple_tier === 0,
      forRecipes: [...line.forRecipes],
    });
  }
  const deptRank = (d: string) => {
    const i = DEPARTMENTS.indexOf(d as typeof DEPARTMENTS[number]);
    return i === -1 ? DEPARTMENTS.length : i;
  };
  return out.sort((a, b) =>
    deptRank(a.department) - deptRank(b.department)
    || a.group.localeCompare(b.group)
    || a.label.localeCompare(b.label));
}

export function groupShoppingLines(lines: ShoppingLine[]): [string, ShoppingLine[]][] {
  const groups = new Map<string, ShoppingLine[]>();
  for (const line of lines) groups.set(line.department, [...(groups.get(line.department) ?? []), line]);
  return [...groups.entries()];
}

export function shoppingListText(title: string, lines: ShoppingLine[]): string {
  const buy = lines.filter((l) => !l.haveIt && !l.assumed);
  const have = lines.filter((l) => l.haveIt && !l.assumed);
  const sections = groupShoppingLines(buy).map(([dept, items]) =>
    `${dept}:\n${items.map((i) => `• ${i.label} — ${i.quantity}`).join("\n")}`);
  let text = `${title}\n\n${sections.join("\n\n")}`;
  if (have.length) {
    text += `\n\nAlready have (not buying):\n${have.map((i) => `• ${i.label} — ${i.quantity}`).join("\n")}`;
  }
  return text;
}
