// MODEL layer: unit conversion, ingredient substitutes and nutrition estimates.
import type { Recipe } from "./recipe";

/* ---------------- metric / imperial conversion ---------------- */
export type UnitSystem = "metric" | "imperial";
const CONVERSIONS: Record<string, { to: string; factor: number }> = {
  g: { to: "oz", factor: 0.035274 },
  kg: { to: "lb", factor: 2.20462 },
  ml: { to: "fl oz", factor: 0.033814 },
  l: { to: "cups", factor: 4.22675 },
  litre: { to: "cups", factor: 4.22675 },
  litres: { to: "cups", factor: 4.22675 },
};
export function convertQty(qty: number, unit: string, system: UnitSystem): { qty: number; unit: string } {
  if (system === "metric" || !qty) return { qty, unit };
  const head = unit.trim().split(/[\s,]/)[0]?.toLowerCase() ?? "";
  const conv = CONVERSIONS[head];
  if (!conv) return { qty, unit };
  const rest = unit.trim().slice(head.length).trim();
  // Large gram amounts read better in pounds; large ml in cups.
  if (head === "g" && qty >= 450) return { qty: qty / 453.592, unit: `lb${rest ? ` ${rest}` : ""}` };
  if (head === "ml" && qty >= 240) return { qty: qty / 236.588, unit: `cups${rest ? ` ${rest}` : ""}` };
  return { qty: qty * conv.factor, unit: `${conv.to}${rest ? ` ${rest}` : ""}` };
}
export function fmtQtySystem(qty: number, unit: string, system: UnitSystem): string {
  const c = convertQty(qty, unit, system);
  if (!c.qty) return c.unit;
  const rounded = Math.round(c.qty * 4) / 4;
  const text = Number.isInteger(rounded) ? String(rounded) : String(Math.round(rounded * 100) / 100);
  return `${text} ${c.unit}`.trim();
}

/* ---------------- ingredient substitutes ---------------- */
export const SUBSTITUTES: Record<string, string> = {
  butter: "Ghee, coconut oil, or a neutral oil (use ¾ the amount for oil)",
  ghee: "Butter or coconut oil",
  milk: "Any plant milk, or yogurt thinned with water",
  yogurt: "Greek yogurt, sour cream, or coconut yogurt",
  cream: "Coconut cream, or milk with a knob of butter",
  buttermilk: "Milk + 1 tbsp lemon juice or vinegar, rested 5 minutes",
  eggs: "Per egg: 1 tbsp ground flax + 3 tbsp water, or 60 g yogurt, or ½ mashed banana (sweet bakes)",
  flour: "Whole-wheat flour (add a splash more liquid), or a gluten-free blend",
  "whole-wheat-flour": "Plain flour, or half plain + half oats blitzed fine",
  sugar: "Jaggery, brown sugar, honey or maple syrup (reduce liquid slightly for syrups)",
  "brown-sugar": "White sugar + 1 tbsp molasses or jaggery",
  honey: "Maple syrup, jaggery syrup or golden syrup",
  paneer: "Extra-firm tofu, halloumi, or ricotta pressed firm",
  tofu: "Paneer, tempeh, or chickpeas",
  chicken: "Turkey, tofu, paneer, soya chunks or cauliflower (adjust cooking time)",
  "chicken-thighs": "Chicken breast (cook a little less), turkey, tofu or soya chunks",
  beef: "Lamb, minced turkey, mushrooms + lentils, or soya chunks",
  "minced-meat": "Minced turkey/chicken, crumbled tofu, lentils or soya granules",
  shrimp: "Chicken pieces, firm tofu, or mushrooms",
  salmon: "Trout, mackerel, or firm white fish",
  "white-fish": "Any firm fish, chicken breast, or tofu steaks",
  cheese: "Any melting cheese; nutritional yeast + cashew cream for dairy-free",
  mozzarella: "Provolone, Monterey Jack, or grated paneer (won't stretch)",
  parmesan: "Pecorino, aged cheddar, or nutritional yeast",
  "cream-cheese": "Hung yogurt, mascarpone, or blended cashews with lemon",
  "sour-cream": "Greek yogurt",
  "coconut-milk": "Cream thinned with water, or cashew milk",
  "soy-sauce": "Tamari (gluten-free), coconut aminos, or salt + a pinch of sugar",
  "fish-sauce": "Soy sauce + lime juice, or mushroom sauce",
  "oyster-sauce": "Soy sauce + sugar + a little cornflour",
  tamarind: "Lemon or lime juice with a pinch of brown sugar",
  lemon: "Lime, or 2 tbsp vinegar",
  lime: "Lemon juice",
  tomato: "Canned tomatoes (400 g ≈ 4 medium), or tomato puree + water",
  onion: "Shallots, spring onion whites, or leek (for no-onion cooking: asafoetida + extra ginger)",
  garlic: "Garlic powder (⅛ tsp per clove), or asafoetida for no-garlic cooking",
  ginger: "Ground ginger (½ tsp per tbsp fresh)",
  "green-chili": "Jalapeño, chilli flakes, or black pepper for heat without chilli",
  "garam-masala": "Curry powder + a pinch of cinnamon and cloves",
  "cumin": "Ground cumin (same amount), or caraway for a different note",
  "mustard-seeds": "Mustard powder (½ tsp) — or skip and add curry leaves (mustard-free)",
  peanuts: "Cashews, almonds, or sunflower seeds (nut-free)",
  "peanut-butter": "Almond butter, tahini, or sunflower-seed butter (nut-free)",
  almonds: "Cashews, hazelnuts, or pumpkin seeds (nut-free)",
  walnuts: "Pecans, almonds, or sunflower seeds (nut-free)",
  cashews: "Almonds, or sunflower seeds soaked and blended (nut-free)",
  tahini: "Peanut butter thinned with oil, or sunflower-seed butter",
  rice: "Quinoa, couscous, bulgur or cauliflower rice (low-carb)",
  pasta: "Any pasta shape, rice noodles, or zucchini noodles (low-carb/gluten-free)",
  oats: "Quinoa flakes, or rice flakes (gluten-free)",
  breadcrumbs: "Crushed cornflakes, panko, ground oats, or almond flour (gluten-free)",
  "baking-powder": "Baking soda + cream of tartar (1 tsp = ¼ tsp soda + ½ tsp tartar), or yogurt + soda",
  "baking-soda": "Baking powder (use 3× the amount)",
  vanilla: "Vanilla sugar, cardamom, or citrus zest",
  cocoa: "Melted dark chocolate (reduce sugar and fat slightly)",
  chocolate: "Cocoa + butter + sugar, or carob chips",
  spinach: "Kale, chard, methi leaves, or frozen spinach (squeeze dry)",
  potato: "Sweet potato, cauliflower, or turnip (low-carb)",
  "sweet-potato": "Pumpkin, butternut squash, or potato",
  cauliflower: "Broccoli, cabbage, or paneer/tofu for curries",
  eggplant: "Zucchini, mushrooms, or jackfruit",
  mushroom: "Cauliflower, paneer, tofu, or jackfruit (mushroom-free)",
  "bell-pepper": "Zucchini, carrots, or tomatoes",
  chickpeas: "White beans, black beans, or soya chunks",
  "red-lentils": "Moong dal or split peas (cook a little longer)",
  "kidney-beans": "Black beans, pinto beans, or chickpeas",
  quinoa: "Rice, couscous, millet or bulgur",
  couscous: "Quinoa, bulgur, or cauliflower rice",
  "olive-oil": "Any neutral oil; mustard oil for Indian dishes",
  "mustard-oil": "Neutral oil + a pinch of mustard powder (skip powder if mustard-free)",
  "sesame-oil": "Neutral oil + toasted sesame seeds (skip both if sesame-free)",
  "curry-leaves": "Bay leaves + a strip of lime zest (not identical, but aromatic)",
  "coriander": "Parsley, or mint for a different freshness",
  basil: "Thai basil, mint, or parsley + a pinch of fennel",
  mint: "Basil or coriander leaves",
  "kasuri-methi": "Dried fenugreek is unique — use a pinch of celery leaves or skip",
  saffron: "Turmeric for colour (flavour differs)",
  "rose-water": "Orange-blossom water, or cardamom",
  raisins: "Dried cranberries, chopped dates, or dried apricots",
  dates: "Raisins, dried figs, or jaggery",
  banana: "Applesauce or mango puree in bakes (same weight)",
  avocado: "Hummus or mashed peas for spreads; coconut cream for richness",
  corn: "Peas, diced peppers, or edamame (corn-free)",
  peas: "Corn, edamame, or diced green beans",
  carrot: "Sweet potato, pumpkin, or parsnip",
  zucchini: "Cucumber (raw dishes), bottle gourd, or eggplant",
  pumpkin: "Butternut squash or sweet potato",
  mango: "Peach, papaya, or pineapple",
  coconut: "Desiccated coconut rehydrated, or chopped nuts/seeds",
  "desiccated-coconut": "Ground almonds or oat flour (texture differs)",
  "almond-flour": "Oat flour, rice flour, or ground sunflower seeds (nut-free)",
  "rice-flour": "Cornflour, tapioca flour, or fine semolina (contains gluten)",
  "chickpea-flour": "Lentil flour, rice flour, or plain flour",
  semolina: "Fine polenta, rice flour, or couscous (not for idli)",
  yeast: "Baking powder for quick breads (texture differs); sourdough starter if you keep one",
  "puff-pastry": "Phyllo layers brushed with butter, or shortcrust pastry",
  tortilla: "Flatbread, roti, or lettuce leaves (low-carb)",
  pita: "Naan, flatbread, or tortilla wraps",
  naan: "Pita, roti, or flatbread",
  stock: "Water + extra seasoning, or vegetable/chicken bouillon",
  wine: "Grape juice + a splash of vinegar, or stock",
  mirin: "Sugar dissolved in water with a splash of rice vinegar",
  "rice-vinegar": "Apple-cider vinegar or lemon juice",
  vinegar: "Lemon or lime juice",
  ketchup: "Tomato puree + sugar + vinegar",
  mayonnaise: "Greek yogurt + mustard, or mashed avocado",
  mustard: "Mustard powder + water (skip entirely if mustard-free; use horseradish for heat)",
  "chili-flakes": "Chilli powder, fresh chilli, or black pepper",
  turmeric: "Saffron for colour, or curry powder",
  cinnamon: "Mixed spice, or cardamom + cloves",
  cardamom: "Cinnamon + nutmeg, or vanilla",
};

/* ---------------- nutrition estimates ---------------- */
// Approximate nutrition per 100 g for common ingredients. Estimates only —
// actual values vary by brand, variety and cooking method.
const NUTRI: Record<string, [number, number, number, number]> = {
  // id: [kcal, protein g, carbs g, fat g]
  flour: [364, 10, 76, 1], "whole-wheat-flour": [340, 13, 72, 2], "rice-flour": [366, 6, 80, 1],
  "almond-flour": [571, 21, 21, 50], oats: [389, 17, 66, 7], rice: [365, 7, 80, 1],
  "basmati-rice": [360, 7, 79, 1], "brown-rice": [370, 8, 77, 3], pasta: [371, 13, 75, 2],
  noodles: [350, 11, 72, 2], quinoa: [368, 14, 64, 6], couscous: [376, 13, 77, 1],
  sugar: [387, 0, 100, 0], "brown-sugar": [380, 0, 98, 0], "powdered-sugar": [389, 0, 100, 0],
  honey: [304, 0, 82, 0], jaggery: [383, 0, 98, 0], "maple-syrup": [260, 0, 67, 0],
  butter: [717, 1, 0, 81], ghee: [900, 0, 0, 100], "olive-oil": [884, 0, 0, 100],
  "vegetable-oil": [884, 0, 0, 100], "coconut-oil": [862, 0, 0, 100], "mustard-oil": [884, 0, 0, 100],
  milk: [61, 3, 5, 3], yogurt: [59, 4, 5, 3], "greek-yogurt": [97, 9, 4, 5], cream: [195, 3, 4, 19],
  cheese: [402, 25, 1, 33], mozzarella: [280, 28, 3, 17], paneer: [265, 18, 4, 20],
  "cream-cheese": [342, 6, 4, 34], feta: [264, 14, 4, 21], parmesan: [431, 38, 4, 29],
  eggs: [143, 13, 1, 10], chicken: [165, 31, 0, 4], "chicken-thighs": [209, 26, 0, 11],
  beef: [250, 26, 0, 15], "minced-meat": [254, 26, 0, 16], lamb: [294, 25, 0, 21],
  pork: [242, 27, 0, 14], turkey: [189, 29, 0, 7], salmon: [208, 20, 0, 13],
  tuna: [132, 28, 0, 1], shrimp: [99, 24, 0, 0], "white-fish": [105, 22, 0, 1],
  tofu: [76, 8, 2, 5], tempeh: [193, 19, 9, 11], chickpeas: [364, 19, 61, 6],
  "red-lentils": [352, 25, 60, 1], "green-lentils": [352, 25, 60, 1], "black-beans": [341, 22, 62, 1],
  "kidney-beans": [333, 24, 60, 1], peanuts: [567, 26, 16, 49], "peanut-butter": [588, 25, 20, 50],
  almonds: [579, 21, 22, 50], walnuts: [654, 15, 14, 65], cashews: [553, 18, 30, 44],
  pistachios: [562, 20, 28, 45], chocolate: [546, 5, 61, 31], cocoa: [228, 20, 58, 14],
  potato: [77, 2, 17, 0], "sweet-potato": [86, 2, 20, 0], onion: [40, 1, 9, 0],
  tomato: [18, 1, 4, 0], carrot: [41, 1, 10, 0], spinach: [23, 3, 4, 0],
  cauliflower: [25, 2, 5, 0], broccoli: [34, 3, 7, 0], peas: [81, 5, 14, 0],
  corn: [96, 3, 21, 2], banana: [89, 1, 23, 0], apple: [52, 0, 14, 0], mango: [60, 1, 15, 0],
  avocado: [160, 2, 9, 15], coconut: [354, 3, 15, 33], "desiccated-coconut": [660, 7, 24, 65],
  "coconut-milk": [230, 2, 6, 24], raisins: [299, 3, 79, 0], dates: [282, 2, 75, 0],
  bread: [265, 9, 49, 3], "canned-tomatoes": [16, 1, 3, 0], "tomato-paste": [82, 4, 19, 0],
  "chickpea-flour": [387, 22, 58, 7], semolina: [360, 13, 73, 1], cornmeal: [362, 8, 77, 4],
  "condensed-milk": [321, 8, 54, 9], khoya: [413, 15, 25, 26], tahini: [595, 17, 21, 54],
  "sunflower-seeds": [584, 21, 20, 51], "pumpkin-seeds": [559, 30, 11, 49],
  "flax-seeds": [534, 18, 29, 42], "chia-seeds": [486, 17, 42, 31], "sesame-seeds": [573, 18, 23, 50],
  zucchini: [17, 1, 3, 0], eggplant: [25, 1, 6, 0], mushroom: [22, 3, 3, 0],
  "bell-pepper": [31, 1, 6, 0], cucumber: [15, 1, 4, 0], lettuce: [15, 1, 3, 0],
  cabbage: [25, 1, 6, 0], "green-beans": [31, 2, 7, 0], pumpkin: [26, 1, 7, 0],
  "butternut-squash": [45, 1, 12, 0], beetroot: [43, 2, 10, 0], kale: [49, 4, 9, 1],
  blueberry: [57, 1, 14, 0], strawberry: [32, 1, 8, 0], orange: [47, 1, 12, 0],
  lemon: [29, 1, 9, 0], pineapple: [50, 1, 13, 0], grapes: [69, 1, 18, 0],
  "soya-chunks": [345, 52, 33, 1], seitan: [143, 25, 4, 2], bacon: [541, 37, 1, 42],
  sausage: [301, 12, 2, 27], ham: [145, 21, 2, 6], duck: [337, 19, 0, 28],
  "coconut-cream": [330, 3, 7, 34], "sour-cream": [198, 2, 5, 19], buttermilk: [40, 3, 5, 1],
  mascarpone: [429, 4, 4, 44], ricotta: [174, 11, 3, 13], halloumi: [321, 22, 2, 25],
  "goat-cheese": [364, 22, 0, 30], "blue-cheese": [353, 21, 2, 29], brie: [334, 21, 0, 28],
};
// Rough gram weight of one unit, by unit word.
function gramsFor(qty: number, unit: string, id: string): number | null {
  const u = unit.toLowerCase();
  if (/\bg\b|gram/.test(u)) return qty;
  if (/kg/.test(u)) return qty * 1000;
  if (/ml/.test(u)) return qty;
  if (/\bl\b|litre|liter/.test(u)) return qty * 1000;
  if (/tbsp|tablespoon/.test(u)) return qty * 15;
  if (/tsp|teaspoon/.test(u)) return qty * 5;
  if (/cup/.test(u)) return qty * 240;
  if (/can/.test(u)) return qty * 400;
  if (/clove/.test(u)) return qty * 5;
  if (/slice/.test(u)) return qty * 30;
  if (/medium|large|small|whole|piece|head|bunch|stalk|sprig|leaf|leaves|pod|stick|fillet|breast|thigh/.test(u) || u === "") {
    const piece: Record<string, number> = {
      eggs: 50, onion: 150, tomato: 150, potato: 180, carrot: 80, lemon: 60, lime: 45,
      banana: 120, apple: 180, mango: 300, avocado: 150, cucumber: 200, zucchini: 200,
      eggplant: 300, "bell-pepper": 160, cauliflower: 800, cabbage: 900, pumpkin: 1200,
      orange: 160, pineapple: 900, coconut: 400, "sweet-potato": 200, beetroot: 120,
      chicken: 900, "whole-chicken": 1200, bread: 400, baguette: 250, pita: 60, tortilla: 45,
    };
    return qty * (piece[id] ?? 100);
  }
  return null;
}
export interface Nutrition { kcal: number; protein: number; carbs: number; fat: number; coverage: number }
export function estimateNutrition(r: Recipe): Nutrition | null {
  let kcal = 0, protein = 0, carbs = 0, fat = 0, known = 0;
  for (const ing of r.ing) {
    const n = NUTRI[ing.id];
    const grams = gramsFor(ing.qty, ing.unit, ing.id);
    if (!n || grams === null || !ing.qty) continue;
    known++;
    kcal += (n[0] * grams) / 100; protein += (n[1] * grams) / 100;
    carbs += (n[2] * grams) / 100; fat += (n[3] * grams) / 100;
  }
  if (!known || !r.serves) return null;
  return {
    kcal: Math.round(kcal / r.serves),
    protein: Math.round(protein / r.serves),
    carbs: Math.round(carbs / r.serves),
    fat: Math.round(fat / r.serves),
    coverage: Math.round((known / r.ing.length) * 100),
  };
}
