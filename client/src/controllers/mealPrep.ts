// CONTROLLER layer: meal-prep plan generation from a weekly schedule.
// Pure functions: given the week's planned recipes, produce prep sessions
// (after-shopping session + night-before / day-of sessions) with tasks for
// wash/chop, soak/ferment, marinate, cook grains, make components/batters/
// sauces, and portion/store with fridge/freezer + use-by guidance.
// Tasks are derived from the recipes' own ingredients, rest times, steps
// and connected components — nothing is invented per recipe.
import { ING_BY_ID, type Recipe } from "../models/recipe";
import { hierarchyOf } from "../models/hierarchy";
import { connectedRecipes } from "../models/connected";

export interface PlannedMeal {
  date: string; // YYYY-MM-DD
  slot: string; // breakfast | lunch | dinner | snack
  recipe: Recipe;
  servings: number;
}

export interface PrepTask {
  key: string;
  kind: "wash-chop" | "soak-ferment" | "marinate" | "cook-grains" | "component" | "portion-store" | "cook";
  text: string;
  minutes: number;
}

export interface PrepSession {
  id: string;
  title: string;
  when: string;
  tasks: PrepTask[];
  estimatedMinutes: number;
}

const SOAK_IDS = new Set([
  "chickpeas", "kala-chana", "kidney-beans", "black-beans", "pinto-beans",
  "white-beans", "cannellini-beans", "navy-beans", "butter-beans",
  "black-eyed-peas", "soybeans", "horse-gram", "moth-beans", "adzuki-beans",
  "urad-dal", "toor-dal", "chana-dal", "moong-dal", "red-lentils",
  "green-lentils", "split-peas", "rice", "basmati-rice", "idli-rice",
  "brown-rice", "quinoa", "millet", "sorghum", "pearl-millet",
]);
const MARINADE_IDS = new Set([
  "chicken", "chicken-thighs", "whole-chicken", "ground-chicken", "turkey",
  "duck", "beef", "lamb", "goat", "goat-meat", "minced-meat", "paneer",
  "tofu", "silken-tofu", "tempeh", "soya-chunks", "fish", "white-fish",
  "salmon", "shrimp", "prawns",
]);
const GRAIN_IDS = new Set([
  "rice", "basmati-rice", "jasmine-rice", "brown-rice", "quinoa", "couscous",
  "bulgur", "millet", "oats", "pasta", "macaroni", "noodles", "vermicelli",
  "semolina", "cornmeal", "polenta",
]);

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long", day: "numeric", month: "short",
  });
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
const names = (ids: string[]) => [...new Set(ids)].map((id) => ING_BY_ID.get(id)?.name ?? id).join(", ");

export function buildMealPrepPlan(meals: PlannedMeal[], allRecipes: Recipe[]): PrepSession[] {
  if (!meals.length) return [];
  const sorted = [...meals].sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot));
  const sessions: PrepSession[] = [];

  /* ---- Session 1: right after shopping ---- */
  const afterTasks: PrepTask[] = [];
  const produce = new Set<string>();
  const soak = new Set<string>();
  const grains = new Set<string>();
  const components = new Map<string, string>(); // component title -> for recipe
  for (const meal of sorted) {
    for (const ing of meal.recipe.ing) {
      const cat = ING_BY_ID.get(ing.id);
      if (cat && hierarchyOf(cat).tier1 === "Produce") produce.add(ing.id);
      if (SOAK_IDS.has(ing.id)) soak.add(ing.id);
      if (GRAIN_IDS.has(ing.id)) grains.add(ing.id);
    }
    for (const comp of connectedRecipes(meal.recipe, allRecipes)) {
      if (!components.has(comp.title)) components.set(comp.title, meal.recipe.title);
    }
    if (meal.recipe.course === "Components" || meal.recipe.course === "Spice Blends"
      || meal.recipe.course === "Sauces & Dips") {
      components.set(meal.recipe.title, meal.recipe.title);
    }
  }
  if (produce.size) {
    afterTasks.push({
      key: "after-wash-chop", kind: "wash-chop", minutes: Math.min(45, 10 + produce.size * 2),
      text: `Wash and dry produce for the week: ${names([...produce])}. Chop sturdy veg (carrot, cabbage, peppers, beans) now; keep leafy greens and herbs whole, wrapped in a dry cloth in a sealed box.`,
    });
  }
  if (soak.size) {
    afterTasks.push({
      key: "after-soak", kind: "soak-ferment", minutes: 10,
      text: `Rinse and soak (separate bowls, plenty of water): ${names([...soak])}. Beans/chickpeas 8–12 hours, dals and rice 30 minutes–4 hours. Drain, then fridge in fresh water if not cooking within a few hours; freeze soaked beans in portions for later in the week.`,
    });
  }
  for (const [title, forRecipe] of components) {
    afterTasks.push({
      key: `after-component-${title}`, kind: "component", minutes: 20,
      text: `Make ${title}${title === forRecipe ? "" : ` (for ${forRecipe})`} — batters, doughs, spice blends and sauces keep well: fridge in a sealed jar/box, label with the date. Fermented batters: leave covered at room temperature until risen and lightly sour, then fridge.`,
    });
  }
  if (grains.size) {
    afterTasks.push({
      key: "after-grains", kind: "cook-grains", minutes: 30,
      text: `Cook a batch of grains for the first half of the week: ${names([...grains])}. Cool quickly (spread on a tray, fridge within 1 hour), portion into boxes. Use within 3–4 days from the fridge, or freeze portions for later days.`,
    });
  }
  afterTasks.push({
    key: "after-portion", kind: "portion-store", minutes: 15,
    text: "Portion and label everything with the dish and date. Fridge: cooked food 3–4 days, raw marinated protein cook within 24 hours (freeze if later in the week). Freezer: cooked grains, beans, sauces and batters portioned flat. Keep raw meat/seafood sealed on the bottom shelf, away from produce.",
  });
  sessions.push({
    id: "after-shopping",
    title: "Prep session 1 — after shopping",
    when: `Before ${dayLabel(sorted[0]?.date ?? "")}, ideally the day you shop`,
    tasks: afterTasks,
    estimatedMinutes: afterTasks.reduce((n, t) => n + t.minutes, 0),
  });

  /* ---- Night-before + day-of sessions per day ---- */
  const byDate = new Map<string, PlannedMeal[]>();
  for (const meal of sorted) byDate.set(meal.date, [...(byDate.get(meal.date) ?? []), meal]);
  for (const [date, dayMeals] of [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const nightTasks: PrepTask[] = [];
    const dayTasks: PrepTask[] = [];
    for (const meal of dayMeals) {
      const r = meal.recipe;
      const marinade = r.ing.filter((i) => MARINADE_IDS.has(i.id)).map((i) => i.id);
      const stepsText = r.steps.join(" ").toLowerCase();
      if (marinade.length && /marinat|yogurt|curd|spice/.test(stepsText + r.desc.toLowerCase())) {
        nightTasks.push({
          key: `${date}-marinate-${r.ref}`, kind: "marinate", minutes: 10,
          text: `Marinate ${names(marinade)} for ${r.title} (${meal.slot}); cover and fridge. Cook within 24 hours; if plans change, freeze in the marinade.`,
        });
      }
      const soakHere = r.ing.filter((i) => SOAK_IDS.has(i.id)).map((i) => i.id);
      if (soakHere.length) {
        nightTasks.push({
          key: `${date}-soak-${r.ref}`, kind: "soak-ferment", minutes: 5,
          text: `Soak for ${r.title} (${meal.slot}): ${names(soakHere)} in plenty of water overnight; drain and rinse before cooking.`,
        });
      }
      if (r.restMinutes >= 30) {
        nightTasks.push({
          key: `${date}-rest-${r.ref}`, kind: "soak-ferment", minutes: 10,
          text: `${r.title} needs ${r.restMinutes} minutes resting/fermenting/proofing — start it the night before (or early morning) so ${meal.slot} is on time.`,
        });
      }
      const produceHere = r.ing.filter((i) => {
        const cat = ING_BY_ID.get(i.id);
        return cat && hierarchyOf(cat).tier1 === "Produce";
      }).map((i) => i.id);
      if (produceHere.length) {
        dayTasks.push({
          key: `${date}-chop-${r.ref}`, kind: "wash-chop", minutes: Math.min(25, 5 + produceHere.length * 2),
          text: `Wash/chop for ${r.title} (${meal.slot}, serves ${meal.servings}): ${names(produceHere)}.`,
        });
      }
      dayTasks.push({
        key: `${date}-cook-${r.ref}`, kind: "cook", minutes: r.time,
        text: `Cook ${r.title} for ${meal.slot} (serves ${meal.servings}, about ${r.time} minutes${r.restMinutes ? ` + ${r.restMinutes} minutes rest` : ""}). Leftovers: cool within 1 hour, fridge sealed, eat within 3–4 days (by ${dayLabel(addDays(date, 3))}), reheat until steaming hot throughout (74°C / 165°F); freeze extra portions the same day.`,
      });
    }
    if (nightTasks.length) {
      sessions.push({
        id: `night-${date}`,
        title: `Night before — ${dayLabel(date)}`,
        when: `Evening of ${dayLabel(addDays(date, -1))}`,
        tasks: nightTasks,
        estimatedMinutes: nightTasks.reduce((n, t) => n + t.minutes, 0),
      });
    }
    sessions.push({
      id: `day-${date}`,
      title: `Cooking day — ${dayLabel(date)}`,
      when: dayMeals.map((m) => `${m.slot}: ${m.recipe.title}`).join(" · "),
      tasks: dayTasks,
      estimatedMinutes: dayTasks.reduce((n, t) => n + t.minutes, 0),
    });
  }
  return sessions;
}

export function mealPrepText(sessions: PrepSession[]): string {
  return sessions.map((s) =>
    `${s.title} (${s.when}) — about ${s.estimatedMinutes} minutes\n${s.tasks.map((t) => `☐ ${t.text}`).join("\n")}`,
  ).join("\n\n");
}
