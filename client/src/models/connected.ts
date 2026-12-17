// MODEL layer: connected recipes. Component ingredients (batters, doughs,
// paneer, pastes, sauces, pastry sheet, spice blends…) link to a make-your-own
// recipe; serving pairings link dishes that belong together (dosa + sambar).
import { BLEND_RECIPE_BY_INGREDIENT, LIBRARY, type Recipe } from "./recipe";

/** Ingredient id -> component recipe ref ("lib:<id>"). */
export const COMPONENT_BY_INGREDIENT: Record<string, string> = {
  ...BLEND_RECIPE_BY_INGREDIENT,
  "dosa-batter": "lib:component-dosa-batter",
  "dosa-batter-2": "lib:component-dosa-batter",
  "idli-batter": "lib:component-idli-batter",
  "appam-batter": "lib:component-appam-batter",
  "dhokla-batter": "lib:component-dhokla-batter",
  "handvo-batter": "lib:component-handvo-batter",
  "thepla-dough": "lib:component-thepla-dough",
  "pizza-dough": "lib:homemade-pizza-dough",
  "pasta-dough": "lib:component-pasta-dough",
  "bread-dough": "lib:component-bread-dough",
  "naan-dough": "lib:component-naan-dough",
  "naan": "lib:garlic-naan",
  "samosa-pastry": "lib:component-samosa-pastry",
  "puff-pastry": "lib:component-puff-pastry",
  "pastry-sheet": "lib:component-puff-pastry",
  "shortcrust-pastry": "lib:component-shortcrust-pastry",
  "choux-pastry": "lib:component-choux-pastry",
  "croissant-dough": "lib:component-croissant-dough",
  "danish-dough": "lib:component-danish-dough",
  "brioche-dough": "lib:component-brioche-dough",
  "pie-crust": "lib:component-pie-crust",
  "pastry-cream": "lib:component-pastry-cream",
  paneer: "lib:component-paneer",
  chenna: "lib:component-chenna",
  khoya: "lib:component-khoya",
  yogurt: "lib:component-yogurt",
  buttermilk: "lib:component-yogurt",
  ghee: "lib:component-ghee",
  "coconut-milk": "lib:component-coconut-milk",
  "canned-coconut-milk": "lib:component-coconut-milk",
  tamarind: "lib:component-tamarind-paste",
  "tamarind-paste": "lib:component-tamarind-paste",
  "ginger-garlic-paste": "lib:component-ginger-garlic-paste",
  "tomato-sauce": "lib:component-tomato-sauce",
  pesto: "lib:basil-pesto",
  mayonnaise: "lib:component-mayonnaise",
  ketchup: "lib:component-ketchup",
  jam: "lib:component-mixed-fruit-jam",
  stock: "lib:component-vegetable-stock",
  "vegetable-stock": "lib:component-vegetable-stock",
  "chicken-stock": "lib:component-chicken-stock",
  "curry-paste": "lib:component-thai-curry-paste",
  "curry-paste-2": "lib:component-thai-curry-paste",
  tortilla: "lib:flour-tortillas",
  "tortilla-2": "lib:flour-tortillas",
  "cake-frosting": "lib:component-buttercream-frosting",
  "caramel-sauce": "lib:component-caramel-sauce",
  "condensed-milk": "lib:component-condensed-milk",
  sev: "lib:component-sev",
};

/** Dishes that belong together: recipe ref -> linked serving recipe refs. */
export const SERVING_LINKS: Record<string, string[]> = {
  "lib:masala-dosa": ["lib:sambar", "lib:coconut-chutney", "lib:component-dosa-batter"],
  "lib:plain-dosa": ["lib:sambar", "lib:coconut-chutney", "lib:filter-coffee"],
  "lib:rava-dosa": ["lib:coconut-chutney", "lib:sambar"],
  "lib:set-dosa": ["lib:coconut-chutney", "lib:sambar"],
  "lib:idli-sambar": ["lib:coconut-chutney", "lib:component-idli-batter"],
  "lib:onion-uttapam": ["lib:coconut-chutney", "lib:sambar"],
  "lib:mixed-vegetable-uttapam": ["lib:coconut-chutney", "lib:sambar"],
  "lib:medu-vada": ["lib:sambar", "lib:coconut-chutney"],
  "lib:kuzhi-paniyaram": ["lib:coconut-chutney", "lib:component-dosa-batter"],
  "lib:dal-dhokli": ["lib:masala-chaas-buttermilk"],
  "lib:gujarati-khichdi": ["lib:gujarati-kadhi"],
  "lib:vaghareli-khichdi": ["lib:gujarati-kadhi", "lib:masala-chaas-buttermilk"],
  "lib:sev-tameta": ["lib:bajra-rotla", "lib:masala-chaas-buttermilk"],
  "lib:fafda": ["lib:jalebi"],
  "lib:jalebi": ["lib:fafda"],
  "lib:khaman": ["lib:sev-khamani"],
  "lib:chole-bhature": ["lib:salted-lassi"],
  "lib:amritsari-chole": ["lib:amritsari-kulcha", "lib:sweet-lassi"],
  "lib:sarson-saag": ["lib:makki-di-roti"],
  "lib:rajma-chawal": ["lib:salted-lassi"],
  "lib:ven-pongal": ["lib:coconut-chutney", "lib:sambar", "lib:filter-coffee"],
  "lib:bisibelebath": ["lib:curd-rice"],
  "lib:avial": ["lib:kerala-sambar"],
  "lib:puttu": ["lib:component-coconut-milk"],
  "lib:idiyappam": ["lib:component-coconut-milk"],
};

const LIB_BY_REF = new Map(LIBRARY.map((r) => [r.ref, r]));

/** Component recipe for an ingredient, if one exists in the library. */
export function componentForIngredient(ingredientId: string): Recipe | null {
  const ref = COMPONENT_BY_INGREDIENT[ingredientId];
  return ref ? LIB_BY_REF.get(ref) ?? null : null;
}

/** All connected recipes for a dish: explicit links, serving pairings and
 *  components for its ingredients (deduplicated, excluding itself). */
export function connectedRecipes(recipe: Recipe, all: Recipe[]): Recipe[] {
  const byRef = new Map(all.map((r) => [r.ref, r]));
  const refs = new Set<string>([
    ...recipe.components,
    ...(SERVING_LINKS[recipe.ref] ?? []),
    ...recipe.ing.map((i) => COMPONENT_BY_INGREDIENT[i.id]).filter((x): x is string => Boolean(x)),
  ]);
  refs.delete(recipe.ref);
  return [...refs].map((ref) => byRef.get(ref)).filter((r): r is Recipe => Boolean(r));
}

/** Ingredient ids needed to make a component ingredient at home. */
export function componentIngredientIds(ingredientId: string): string[] {
  const comp = componentForIngredient(ingredientId);
  return comp ? [...new Set(comp.ing.map((i) => i.id))] : [];
}

/** True when the cook can make this component from what they have. */
export function canMakeComponent(ingredientId: string, have: Set<string>): boolean {
  const ids = componentIngredientIds(ingredientId);
  return ids.length > 0 && ids.every((id) => have.has(id));
}
