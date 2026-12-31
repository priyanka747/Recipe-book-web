// MODEL layer: domain types, catalogue constants and pure recipe derivations.
// No React, no network, no platform APIs — portable to any deployment target.
import { INGREDIENTS, type Ingredient } from "../data/ingredients";
import { BUILTIN_RECIPES } from "../data/recipes";
import { MORE_RECIPES } from "../data/recipes-more";
import { BLEND_RECIPES } from "../data/recipes-blends";
import { REGIONAL_RECIPES } from "../data/recipes-regional";
import { DAILY_2026_12_17_RECIPES } from "../data/recipes-daily-2026-12-17";
import { CUISINE_2026_12_17_RECIPES } from "../data/recipes-cuisines-2026-12-17";
import { INDIAN_SWEETS_RECIPES } from "../data/recipes-indian-sweets-2026-12-17";
import { DAILY_2026_12_18_RECIPES } from "../data/recipes-daily-2026-12-18";
import { DAILY_2026_12_19_RECIPES } from "../data/recipes-daily-2026-12-19";
import { DAILY_2026_12_20_RECIPES } from "../data/recipes-daily-2026-12-20";
import { DAILY_2026_12_21_RECIPES } from "../data/recipes-daily-2026-12-21";
import { DAILY_2026_12_22_RECIPES } from "../data/recipes-daily-2026-12-22";
import { DAILY_2026_12_23_RECIPES } from "../data/recipes-daily-2026-12-23";
import { DAILY_2026_12_24_RECIPES } from "../data/recipes-daily-2026-12-24";
import { DAILY_2026_12_25_RECIPES } from "../data/recipes-daily-2026-12-25";
import { DAILY_2026_12_26_RECIPES } from "../data/recipes-daily-2026-12-26";
import { DAILY_2026_12_27_RECIPES } from "../data/recipes-daily-2026-12-27";
import { DAILY_2026_12_28_RECIPES } from "../data/recipes-daily-2026-12-28";
import { DAILY_2026_12_29_RECIPES } from "../data/recipes-daily-2026-12-29";
import { DAILY_2026_12_30_RECIPES } from "../data/recipes-daily-2026-12-30";
import { DAILY_2026_12_31_RECIPES } from "../data/recipes-daily-2026-12-31";
export { BLEND_RECIPE_BY_INGREDIENT } from "../data/recipes-blends";
import { deriveDietary } from "./dietary";
import type { RightsBasis } from "./copyright";
export { RIGHTS_BASES, RIGHTS_LABEL, checkCopyright, type RightsBasis } from "./copyright";
export { DIETARY, DIETARY_GROUPS, DIETARY_BY_ID, COMMON_DIETARY } from "./dietary";
import type { ApiResponse } from "../services/api";
import type { api } from "../services/api";

export type State = ApiResponse<typeof api, "getState">;
export type { Ingredient };
export { INGREDIENTS };
export type UserRecipe = State["userRecipes"][number];
export type ShopItem = State["shopping"][number];

export interface RecipeIng { id: string; label: string; qty: number; unit: string }
export interface Recipe {
  ref: string; // "lib:<id>" | "user:<id>"
  source: "library" | "mine" | "community";
  userId?: number;
  ownerName?: string;
  visibility?: "public" | "private";
  title: string; cuisine: string; course: string; dishType: string; region: string;
  time: number; serves: number; level: string; diet: string; og: boolean; egg: boolean;
  color: string; desc: string; ing: RecipeIng[]; steps: string[]; tip: string;
  keywords: string; dietary: string[]; photo: string;
  ratingAvg: number; ratingCount: number; myStars: number;
  ownerId?: number;
  sourceCredit: string; copyrightAttested: boolean;
  rightsBasis: RightsBasis; photoRightsAttested: boolean;
  copyrightCheck: { status: string; similarity: number; closestTitle: string; checkedAt: string } | null;
  tested: "untested" | "self-tested";
  equipment: string[]; spice: string; budget: string; costPerServing: number;
  restMinutes: number; components: string[]; servingSuggestions: string;
}

export const EQUIPMENT = ["Air fryer", "Blender", "Grill", "No-cook", "Oven", "Pressure cooker", "Slow cooker", "Stovetop"];
export const APP_VERSION = "1.4.0-beta (build 2026-12-31)";

/** Derive equipment/spice/budget/cost for library recipes from course, steps and ingredients. */
export function deriveKitchen(course: string, steps: string[], ingIds: string[], diet: string): { equipment: string[]; spice: string; budget: string; costPerServing: number } {
  const text = steps.join(" ").toLowerCase();
  const equipment: string[] = [];
  if (/oven|bake|preheat/.test(text) || ["Baking", "Cookies", "Cakes"].includes(course)) equipment.push("Oven");
  if (/air fryer/.test(text)) equipment.push("Air fryer");
  if (/blend|processor|puree|purée/.test(text) || course === "Drinks") equipment.push("Blender");
  if (/slow cooker/.test(text)) equipment.push("Slow cooker");
  if (/pressure cooker|instant pot/.test(text)) equipment.push("Pressure cooker");
  if (/grill|barbecue|bbq/.test(text)) equipment.push("Grill");
  if (course === "Salads" || course === "Sauces & Dips" || /no-cook|no cook|chill/.test(text) && !/simmer|boil|fry|bake/.test(text)) equipment.push("No-cook");
  if (!equipment.length || /simmer|boil|fry|sauté|saute|pan|pot|skillet|wok/.test(text)) equipment.push("Stovetop");
  const hot = ingIds.some((i) => ["red-chilli-powder", "green-chilli", "chilli-flakes", "cayenne", "jalapeno", "habanero", "sriracha", "hot-sauce"].includes(i));
  const spice = hot ? "medium" : course === "Desserts" || course === "Drinks" || course === "Cakes" || course === "Cookies" ? "none" : "mild";
  const pricey = ingIds.some((i) => ["saffron", "salmon", "shrimp", "prawns", "lamb", "beef", "steak", "pine-nuts", "pistachios", "cashews", "almonds", "cream-cheese", "mascarpone"].includes(i));
  const budget = pricey ? "splurge" : diet === "nonveg" ? "everyday" : "budget";
  const costPerServing = budget === "splurge" ? 6.5 : budget === "everyday" ? 3.5 : 1.8;
  return { equipment: [...new Set(equipment)], spice, budget, costPerServing };
}

export const ING_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]));
export const CATEGORIES = ["Produce", "Dairy", "Pantry", "Spices", "Flours", "Herbs", "Bread", "Meat & Seafood"];
export const COURSES = ["Baking", "Breads", "Breakfast", "Cakes", "Components", "Cookies", "Desserts", "Drinks", "Main Course", "Mug Cakes", "Pancakes", "Pastries", "Salads", "Sauces & Dips", "Sides", "Snacks", "Soups", "Spice Blends", "Starters", "Stir-Fry"];
export const DISH_TYPES = ["Baked", "Biscuits", "Bread", "Cake", "Component", "Cookies", "Curry", "Dessert", "Dip / Sauce", "Drink", "Energy Bars", "Grilled / Roasted", "Loaf", "Muffins", "Mug Cake", "Other", "Pancake", "Pasta / Noodles", "Pastry", "Rice Dish", "Salad", "Sandwich / Wrap", "Snack", "Soup", "Spice Blend", "Stir-Fry"];
export const REGIONS = ["African", "East Asian", "European", "Global", "Latin American", "Mediterranean", "Middle Eastern", "North American", "South Asian", "Southeast Asian"];
export const POPULAR = ["tomato", "onion", "potato", "paneer", "chicken", "eggs", "rice", "spinach", "chickpeas", "cheese", "bell-pepper", "carrot", "lemon", "yogurt", "pasta", "garlic", "ginger", "peas", "avocado", "tofu"];
export const TIME_BUCKETS = [
  { id: "all", label: "Any time" },
  { id: "15", label: "Under 15 min" },
  { id: "30", label: "Under 30 min" },
  { id: "60", label: "Under 60 min" },
  { id: "over60", label: "Over 60 min" },
] as const;

export function deriveDishType(title: string, course: string): string {
  const t = title.toLowerCase();
  if (course === "Pastries") return "Pastry";
  if (course === "Pancakes") return "Pancake";
  if (course === "Mug Cakes") return "Mug Cake";
  if (course === "Components") return "Component";
  if (course === "Drinks" || /\b(juice|smoothie|lassi|chai|coffee|tea|shake|lemonade|mocktail|cooler)\b/.test(t)) return "Drink";
  if (course === "Soups" || /\b(soup|broth|shorba|bisque|chowder)\b/.test(t)) return "Soup";
  if (course === "Salads" || /\bsalad\b/.test(t)) return "Salad";
  if (/energy bar/.test(t)) return "Energy Bars";
  if (/\b(cookie|cookies|biscotti|macaron|alfajor)/.test(t)) return "Cookies";
  if (/\b(biscuit|biscuits|nankhatai|oatcake)/.test(t)) return "Biscuits";
  if (/\bmuffin/.test(t)) return "Muffins";
  if (/\b(loaf|banana bread|meatloaf)\b/.test(t)) return "Loaf";
  if (/\b(cake|cupcake|brownie|blondie|cheesecake)\b/.test(t)) return "Cake";
  if (course === "Sauces & Dips" || /\b(dip|sauce|chutney|hummus|salsa|raita|pesto|dressing)\b/.test(t)) return "Dip / Sauce";
  if (/\b(sandwich|wrap|burger|taco|burrito|quesadilla|roll|shawarma|gyro)\b/.test(t)) return "Sandwich / Wrap";
  if (/\b(pasta|noodle|noodles|spaghetti|penne|ramen|pad thai|hakka|chow mein|mac)\b/.test(t)) return "Pasta / Noodles";
  if (/\b(biryani|rice|pilaf|pulao|risotto|fried rice|khichdi|paella|jollof)\b/.test(t)) return "Rice Dish";
  if (course === "Stir-Fry" || /stir[- ]?fry/.test(t)) return "Stir-Fry";
  if (/\b(curry|masala|korma|dal|dahl|stew|tagine|rendang|vindaloo|butter chicken|tikka masala)\b/.test(t)) return "Curry";
  if (/\b(grilled|roast|roasted|tikka|kebab|skewer|bbq|barbecue)\b/.test(t)) return "Grilled / Roasted";
  if (course === "Breads" || /\b(bread|naan|roti|paratha|dosa|idli|pancake|flatbread|focaccia|pita)\b/.test(t)) return "Bread";
  if (course === "Baking" || /\b(baked|bake|pie|tart|lasagna|casserole)\b/.test(t)) return "Baked";
  if (course === "Desserts" || /\b(pudding|ice cream|kheer|halwa|mousse|trifle)\b/.test(t)) return "Dessert";
  if (course === "Snacks" || course === "Starters") return "Snack";
  return "Other";
}

/** Search aliases so marathi/bangla/asamese/moghlai find their cuisines. */
export const CUISINE_SEARCH_ALIASES: Record<string, string> = {
  Maharashtrian: " marathi maharashtra",
  "Mumbai Street Food": " marathi maharashtrian mumbai",
  Rajasthani: " rajasthan marwari",
  Bengali: " bangla bengal kolkata",
  "Kolkata Street Food": " bangla bengali kolkata",
  Assamese: " asamese assam",
  Mughlai: " moghlai mughal royal",
};

export const LIBRARY: Recipe[] = [...BUILTIN_RECIPES, ...MORE_RECIPES, ...BLEND_RECIPES, ...REGIONAL_RECIPES, ...DAILY_2026_12_17_RECIPES, ...CUISINE_2026_12_17_RECIPES, ...INDIAN_SWEETS_RECIPES, ...DAILY_2026_12_18_RECIPES, ...DAILY_2026_12_19_RECIPES, ...DAILY_2026_12_20_RECIPES, ...DAILY_2026_12_21_RECIPES, ...DAILY_2026_12_22_RECIPES, ...DAILY_2026_12_23_RECIPES, ...DAILY_2026_12_24_RECIPES, ...DAILY_2026_12_25_RECIPES, ...DAILY_2026_12_26_RECIPES, ...DAILY_2026_12_27_RECIPES, ...DAILY_2026_12_28_RECIPES, ...DAILY_2026_12_29_RECIPES, ...DAILY_2026_12_30_RECIPES, ...DAILY_2026_12_31_RECIPES].map((r) => {
  const dishType = r.dishType ?? deriveDishType(r.title, r.course);
  // Cookies and cakes get their own sections, including older library entries.
  const course = dishType === "Cookies" ? "Cookies"
    : dishType === "Cake" && (r.course === "Baking" || r.course === "Desserts") ? "Cakes"
    : /almond croissant|apple pie|baklava|spanakopita|empanada|lemon tart|key lime pie|banoffee|quiche|pot pie|tomato & goat cheese tart/i.test(r.title) ? "Pastries"
    : r.course;
  return {
    ref: `lib:${r.id}`,
    source: "library" as const,
    title: r.title, cuisine: r.cuisine, course, dishType,
    region: r.region, time: r.time, serves: r.serves, level: r.level, diet: r.diet,
    og: r.og, egg: r.egg, color: r.color, desc: r.desc,
    ing: r.ing.map(([id, qty, unit]) => ({ id, label: ING_BY_ID.get(id)?.name ?? id, qty, unit })),
    steps: r.steps, tip: r.tip ?? "",
    keywords: `${r.keywords ?? ""}${CUISINE_SEARCH_ALIASES[r.cuisine] ?? ""}${course === "Pastries" || /baklava|spanakopita|empanada|apple pie|almond croissant|tart|quiche|pot pie|spring roll|churro/i.test(r.title) ? " pastry pastries" : ""}${course === "Mug Cakes" ? " mug cake microwave cake microwave mug cake" : ""}${course === "Pancakes" ? " pancake pancakes" : ""}`,
    dietary: deriveDietary({ diet: r.diet, og: r.og, egg: r.egg, course, region: r.region, ingIds: r.ing.map((i) => i[0]), explicitTags: r.tags }),
    photo: "",
    ratingAvg: 0, ratingCount: 0, myStars: 0,
    sourceCredit: "MatchMyFridge library", copyrightAttested: true,
    rightsBasis: "original" as const, photoRightsAttested: false, copyrightCheck: null,
    tested: "untested" as const,
    restMinutes: r.restMinutes ?? 0, components: [], servingSuggestions: "",
    ...deriveKitchen(course, r.steps, r.ing.map((i) => i[0]), r.diet),
  };
});

export function userToRecipe(u: UserRecipe): Recipe {
  const d = u.data;
  return {
    ref: `user:${u.id}`,
    source: u.mine ? "mine" : "community",
    userId: u.id, ownerName: u.ownerName, visibility: u.visibility,
    title: d.title, cuisine: d.cuisine, course: d.course,
    dishType: d.dishType || deriveDishType(d.title, d.course),
    region: d.region, time: d.time, serves: d.serves, level: d.level, diet: d.diet,
    og: d.og, egg: d.egg, color: d.color, desc: d.desc,
    ing: d.ing, steps: d.steps, tip: d.tip,
    keywords: d.keywords ?? "",
    dietary: deriveDietary({ diet: d.diet, og: d.og, egg: d.egg, course: d.course, region: d.region, ingIds: d.ing.map((i) => i.id), explicitTags: d.dietary ?? [] }),
    photo: d.photo ?? "",
    ratingAvg: 0, ratingCount: 0, myStars: 0,
    ownerId: u.ownerId,
    sourceCredit: d.sourceCredit ?? "", copyrightAttested: d.copyrightAttested ?? false,
    rightsBasis: (d.rightsBasis ?? "undeclared") as RightsBasis,
    photoRightsAttested: d.photoRightsAttested ?? false,
    copyrightCheck: d.copyrightCheck ?? null,
    tested: d.tested ?? "untested",
    equipment: d.equipment?.length ? d.equipment : deriveKitchen(d.course, d.steps, d.ing.map((i) => i.id), d.diet).equipment,
    spice: d.spice ?? "mild", budget: d.budget ?? "everyday", costPerServing: d.costPerServing ?? 0,
    restMinutes: d.restMinutes ?? 0, components: d.components ?? [], servingSuggestions: d.servingSuggestions ?? "",
  };
}

export function fmtQty(q: number): string {
  if (!q) return "";
  const rounded = Math.round(q * 4) / 4;
  return Number.isInteger(rounded) ? String(rounded) : String(Math.round(rounded * 100) / 100);
}

