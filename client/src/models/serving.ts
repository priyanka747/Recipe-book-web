// MODEL layer: serving suggestions — what to serve with a dish, garnish and
// plating ideas, occasion ideas, and dietary-safe alternatives that match the
// recipe's own flags. Items that are recipes link as connected recipes;
// ingredient items can be checked off or added to the shopping list.
import type { Recipe } from "./recipe";
import { SERVING_LINKS } from "./connected";

export interface ServingItem {
  label: string;
  kind: "topping" | "side" | "bread-rice" | "salad" | "chutney-raita" | "drink" | "garnish" | "occasion";
  ingredientId?: string;
  recipeRef?: string;
  note?: string;
}

const item = (label: string, kind: ServingItem["kind"], extra: Partial<ServingItem> = {}): ServingItem => ({ label, kind, ...extra });

export function servingSuggestions(recipe: Recipe, all: Recipe[]): ServingItem[] {
  const out: ServingItem[] = [];
  const byRef = new Map(all.map((r) => [r.ref, r]));
  const dairyFree = recipe.dietary.includes("dairy-free");
  const glutenFree = recipe.dietary.includes("gluten-free");
  const nutFree = recipe.dietary.includes("nut-free");
  const title = recipe.title.toLowerCase();
  const cuisine = recipe.cuisine.toLowerCase();

  // Creator-written suggestions come first, one per line.
  for (const line of recipe.servingSuggestions.split("\n").map((s) => s.trim()).filter(Boolean)) {
    out.push(item(line, "side"));
  }
  // Linked serving recipes (dosa + sambar, dal dhokli + chaas…).
  for (const ref of SERVING_LINKS[recipe.ref] ?? []) {
    const linked = byRef.get(ref);
    if (linked && linked.course !== "Components") {
      out.push(item(linked.title, "side", { recipeRef: ref, note: "Connected recipe" }));
    }
  }

  if (recipe.course === "Pancakes" || recipe.course === "Mug Cakes" || /pancake|waffle/.test(title)) {
    out.push(
      item("Maple syrup", "topping", { ingredientId: "maple-syrup", note: dairyFree ? "Dairy-free and vegan" : undefined }),
      item("Fresh berries", "topping", { ingredientId: "strawberry" }),
      item("Sliced fresh fruit", "topping", { ingredientId: "banana" }),
      item(dairyFree ? "Coconut yogurt" : "Greek yogurt", "topping", dairyFree ? { note: "Dairy-free alternative" } : { ingredientId: "greek-yogurt" }),
      item("Blueberry compote", "topping", { recipeRef: "lib:component-blueberry-compote", note: "Connected recipe" }),
      item("Whipped cream", "topping", dairyFree
        ? { note: "Use coconut whipped cream to stay dairy-free" }
        : { recipeRef: "lib:component-whipped-cream", note: "Connected recipe" }),
    );
    if (!nutFree) out.push(item("Nut butter drizzle", "topping", { ingredientId: "peanut-butter", note: "Contains nuts" }));
    out.push(item("Weekend brunch or kids' breakfast", "occasion"));
  } else if (/dosa|idli|uttapam|vada|paniyaram|pongal/.test(title)) {
    out.push(
      item("Sambar", "side", { recipeRef: "lib:sambar", note: "Connected recipe" }),
      item("Coconut chutney", "chutney-raita", { recipeRef: "lib:coconut-chutney", note: "Connected recipe" }),
      item("Filter coffee", "drink", { recipeRef: "lib:filter-coffee", note: "Connected recipe" }),
      item("Ghee on top", "garnish", dairyFree ? { note: "Skip or use sesame oil to stay dairy-free" } : { ingredientId: "ghee" }),
    );
  } else if (/dal dhokli/.test(title)) {
    out.push(
      item("Ghee on top (optional, dairy)", "garnish", { ingredientId: "ghee", note: "Optional — contains dairy" }),
      item("Roasted papad", "side"),
      item("Masala chaas", "drink", { recipeRef: "lib:masala-chaas-buttermilk", note: "Connected recipe" }),
      item("Sliced onion and lemon", "salad", { ingredientId: "lemon" }),
      item("Sunday one-pot lunch", "occasion"),
    );
  } else if (cuisine.includes("gujarati")) {
    out.push(
      item("Masala chaas", "drink", { recipeRef: "lib:masala-chaas-buttermilk", note: "Connected recipe" }),
      item("Roasted papad", "side"),
      item("Green chutney", "chutney-raita"),
      item(glutenFree ? "Bajra rotla or rice" : "Rotli or bajra rotla", "bread-rice", glutenFree ? { recipeRef: "lib:bajra-rotla" } : undefined),
    );
  } else if (cuisine.includes("punjabi")) {
    out.push(
      item(glutenFree ? "Jeera rice" : "Naan or roti", "bread-rice", glutenFree ? { recipeRef: "lib:jeera-rice" } : { recipeRef: "lib:garlic-naan" }),
      item("Onion salad with lemon", "salad", { ingredientId: "lemon" }),
      item(dairyFree ? "Coconut raita" : "Mint raita", "chutney-raita", dairyFree ? { note: "Dairy-free alternative" } : undefined),
      item("Sweet or salted lassi", "drink", dairyFree ? { note: "Use coconut-milk lassi to stay dairy-free" } : { recipeRef: "lib:sweet-lassi" }),
    );
  } else if (cuisine.includes("south indian") || cuisine.includes("kerala") || cuisine.includes("karnataka") || cuisine.includes("tamil") || cuisine.includes("andhra")) {
    out.push(
      item("Steamed rice", "bread-rice", { ingredientId: "rice" }),
      item("Coconut chutney", "chutney-raita", { recipeRef: "lib:coconut-chutney", note: "Connected recipe" }),
      item("Filter coffee", "drink", { recipeRef: "lib:filter-coffee", note: "Connected recipe" }),
      item("Curry leaves and mustard tempering", "garnish", { ingredientId: "curry-leaves" }),
    );
  } else if (cuisine.includes("maharashtrian") || cuisine.includes("mumbai")) {
    out.push(
      item(glutenFree ? "Jowar bhakri or steamed rice" : "Bhakri, phulka or steamed rice", "bread-rice", glutenFree ? { recipeRef: "lib:jowar-thalipeeth" } : undefined),
      item("Solkadhi", "drink", { recipeRef: "lib:solkadhi", note: "Connected recipe" }),
      item("Mirchi thecha", "chutney-raita", { recipeRef: "lib:mirchi-thecha", note: "Connected recipe" }),
      item("Khamang kakdi", "salad", { recipeRef: "lib:khamang-kakdi", note: "Connected recipe" }),
      item("Raw onion and lemon wedges", "salad", { ingredientId: "lemon" }),
    );
  } else if (cuisine.includes("rajasthani")) {
    out.push(
      item(glutenFree ? "Bajra roti" : "Bajra roti or missi roti", "bread-rice", { recipeRef: "lib:bajra-roti", note: "Connected recipe" }),
      item("Lehsun ki chutney", "chutney-raita", { recipeRef: "lib:lehsun-chutney", note: "Connected recipe" }),
      item(dairyFree ? "Coconut raita" : "Plain yogurt or chaas", "drink", dairyFree ? { note: "Dairy-free alternative" } : { ingredientId: "yogurt" }),
      item("Roasted papad", "side", { ingredientId: "papad" }),
      item("A spoon of melted ghee on top", "garnish", dairyFree ? { note: "Skip to stay dairy-free" } : { ingredientId: "ghee" }),
    );
  } else if (cuisine.includes("bengali") || cuisine.includes("kolkata")) {
    out.push(
      item(glutenFree ? "Steamed rice" : "Steamed rice or luchi", "bread-rice", glutenFree ? { ingredientId: "rice" } : { recipeRef: "lib:luchi", note: "Connected recipe" }),
      item("Shukto to start the meal", "side", { recipeRef: "lib:shukto", note: "Connected recipe" }),
      item("Mishti doi to finish", "side", { recipeRef: "lib:mishti-doi", note: "Connected recipe" }),
      item("Green chili and lemon wedge", "garnish", { ingredientId: "lemon" }),
      item("A spoon of ghee over the rice", "garnish", dairyFree ? { note: "Skip to stay dairy-free" } : { ingredientId: "ghee" }),
    );
  } else if (cuisine.includes("assamese")) {
    out.push(
      item("Steamed rice", "bread-rice", { ingredientId: "rice" }),
      item("Khar to start, tenga to finish", "occasion", { note: "Assamese meal order" }),
      item("Aloo pitika", "side", { recipeRef: "lib:aloo-pitika", note: "Connected recipe" }),
      item("Ronga saah (red tea)", "drink", { recipeRef: "lib:ronga-saah", note: "Connected recipe" }),
      item("Lemon wedge and green chili", "garnish", { ingredientId: "lemon" }),
    );
  } else if (cuisine.includes("mughlai")) {
    out.push(
      item(glutenFree ? "Jeera rice or steamed basmati" : "Sheermal, roomali roti or naan", "bread-rice", glutenFree ? { ingredientId: "basmati-rice" } : { recipeRef: "lib:sheermal", note: "Connected recipe" }),
      item("Burhani raita", "chutney-raita", { recipeRef: "lib:burhani-raita", note: "Connected recipe" }),
      item("Birista and ginger juliennes", "garnish", { recipeRef: "lib:component-birista", note: "Connected recipe" }),
      item("Shahi tukda or sheer khurma to finish", "side", { recipeRef: "lib:shahi-tukda", note: "Connected recipe" }),
      item("Kesar badam doodh", "drink", { recipeRef: "lib:kesar-badam-doodh", note: "Connected recipe" }),
    );
  } else if (recipe.course === "Pastries" || recipe.course === "Baking" || recipe.course === "Cakes" || recipe.course === "Cookies") {
    out.push(
      item("Fresh berries", "topping", { ingredientId: "strawberry" }),
      item(dairyFree ? "Coconut whipped cream" : "Whipped cream", "topping", dairyFree ? { note: "Dairy-free alternative" } : { recipeRef: "lib:component-whipped-cream" }),
      item("Chocolate sauce", "topping", { recipeRef: "lib:component-chocolate-sauce", note: "Connected recipe" }),
      item("Masala chai or coffee", "drink"),
      item("Afternoon tea or bake-sale table", "occasion"),
    );
  } else if (recipe.course === "Main Course" || recipe.course === "Stir-Fry") {
    out.push(
      item(glutenFree ? "Steamed rice or gluten-free flatbread" : "Steamed rice or warm flatbread", "bread-rice", { ingredientId: "rice" }),
      item("Crunchy green salad", "salad"),
      item(dairyFree ? "Coconut raita" : "Yogurt raita", "chutney-raita", dairyFree ? { note: "Dairy-free alternative" } : { ingredientId: "yogurt" }),
      item("Fresh coriander and lemon wedges", "garnish", { ingredientId: "coriander" }),
    );
  } else if (recipe.course === "Desserts") {
    out.push(
      item("Fresh fruit", "topping", { ingredientId: "mango" }),
      item(dairyFree ? "Coconut ice cream" : "Vanilla ice cream", "side", dairyFree ? { note: "Dairy-free alternative" } : undefined),
      item("Mint leaves", "garnish", { ingredientId: "mint" }),
      item("Festive sweet table", "occasion"),
    );
  } else if (recipe.course === "Snacks" || recipe.course === "Starters") {
    out.push(
      item("Mint chutney", "chutney-raita"),
      item("Tamarind chutney", "chutney-raita", { recipeRef: "lib:tamarind-chutney", note: "Connected recipe" }),
      item("Masala chai", "drink"),
      item("Tea-time snack plate", "occasion"),
    );
  } else if (recipe.course === "Breakfast") {
    out.push(
      item("Fresh fruit", "side", { ingredientId: "banana" }),
      item("Filter coffee or masala chai", "drink", { recipeRef: "lib:filter-coffee", note: "Connected recipe" }),
      item("Weekend breakfast", "occasion"),
    );
  } else {
    out.push(
      item("Fresh herbs and lemon wedges", "garnish", { ingredientId: "lemon" }),
      item("A crisp side salad", "salad"),
    );
  }

  // Deduplicate by label, keep first.
  const seen = new Set<string>();
  return out.filter((s) => {
    const key = s.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const SERVING_KIND_LABEL: Record<ServingItem["kind"], string> = {
  topping: "Topping",
  side: "Side",
  "bread-rice": "Bread / rice",
  salad: "Salad",
  "chutney-raita": "Chutney / raita",
  drink: "Drink",
  garnish: "Garnish & plating",
  occasion: "Occasion",
};
