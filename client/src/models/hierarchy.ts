// MODEL layer: 3-tier ingredient hierarchy + essential matching schema fields.
//
// Tier 1 Macro Department > Tier 2 Functional Group > Tier 3 Canonical
// Ingredient, organised by how a cook shops/stores ingredients, not strict
// botanical rules. Every catalogue ingredient (existing + 195-country audit
// additions) maps to exactly one department and group; the old category
// (Pantry/Dairy/Produce/Spices/Flours/Herbs/Bread/Meat & Seafood) is kept on
// the ingredient and remains searchable, so nothing breaks.
//
// Also here: canonical_name + synonyms (aliases), pantry_staple_tier
// weighting, substitution_group_id and default_unit_type. Dietary flags are
// derived in dietary.ts (ingredientDietaryFlags) from the same classification
// sets as the 49 recipe restrictions, so they can never disagree.
import type { Ingredient } from "../data/ingredients";

export const DEPARTMENTS = [
  "Produce",
  "Grains, Legumes & Pasta",
  "Proteins",
  "Dairy & Alternatives",
  "Spices, Herbs & Seasonings",
  "Oils, Fats & Vinegars",
  "Condiments & Sauces",
  "Baking & Sweeteners",
  "Nuts & Seeds",
  "Canned, Jarred & Frozen",
] as const;
export type Department = (typeof DEPARTMENTS)[number];

/** Old category names kept as search aliases. */
export const OLD_CATEGORY_ALIASES = [
  "pantry", "dairy", "produce", "spices", "flours", "herbs", "bread", "meat",
  "meat & seafood", "seafood",
];

export interface Hierarchy {
  tier1: Department;
  tier2: string;
  /** Tier 3 canonical ingredient name. */
  tier3: string;
  canonical_name: string;
  synonyms: string[];
  pantry_staple_tier: 0 | 1 | 2;
  substitution_group_id: string | null;
  default_unit_type: "weight" | "volume" | "count";
}

/* ---------------- substitution groups ----------------
   Close equivalents the matcher may offer as a swap. A swap is only ever
   offered when the substitute is already in the cook's have-list and it
   does not violate the selected dietary restrictions (checked in
   controllers/search.ts against ingredientDietaryFlags). */
export const SUBSTITUTION_GROUPS: Record<string, string[]> = {
  "butter-ghee": ["unsalted-butter", "salted-butter", "butter", "ghee", "white-butter", "niter-kibbeh", "smen"],
  "citrus-juice": ["lemon", "lime", "calamansi", "yuzu", "sudachi", "kabosu", "makrut-lime", "dalandan", "meyer-lemon", "finger-lime", "desert-lime", "shikuwasa"],
  "milk": ["milk", "evaporated-milk", "coconut-milk", "canned-coconut-milk", "buttermilk"],
  "cream": ["cream", "sour-cream", "cr-me-fra-che", "greek-yogurt", "yogurt", "coconut-cream", "smetana", "kaymak", "ashta"],
  "yogurt-cultured": ["yogurt", "greek-yogurt", "kefir", "labneh", "skyr", "matsoni", "filmjolk", "viili", "ryazhenka"],
  "melting-cheese": ["mozzarella", "cheese", "monterey-jack", "provolone", "gouda", "emmental", "gruyere", "fontina", "raclette-cheese", "kasar-cheese", "kashkaval", "oaxaca-cheese", "havarti", "jarlsberg", "edam", "asiago"],
  "white-brined-cheese": ["feta", "beyaz-peynir", "sirene", "halloumi", "akkawi-cheese", "nabulsi-cheese", "queso-fresco", "panela-cheese", "cotija", "paneer"],
  "fresh-soft-cheese": ["ricotta", "cottage-cheese", "cream-cheese", "mascarpone", "quark", "fromage-blanc", "tvorog", "chenna", "burrata", "goat-cheese"],
  "blue-cheese": ["blue-cheese", "gorgonzola", "roquefort", "stilton"],
  "sugar": ["sugar", "brown-sugar", "powdered-sugar", "coconut-sugar", "date-sugar", "jaggery", "jaggery-2", "palm-jaggery", "mishri"],
  "liquid-sweetener": ["honey", "maple-syrup", "golden-syrup", "date-syrup", "birch-syrup", "sorghum-syrup", "carob-molasses", "grape-molasses", "rose-syrup"],
  "wheat-flour": ["flour", "bread-flour", "cake-flour", "self-raising-flour", "durum-wheat-flour", "whole-wheat-flour"],
  "rice": ["rice", "basmati-rice", "jasmine-rice", "brown-rice", "sushi-rice", "sushi-rice-2", "arborio-rice", "idli-rice", "african-rice"],
  "lentils": ["red-lentils", "green-lentils", "green-lentils-2", "moong-dal", "toor-dal", "chana-dal", "urad-dal", "split-peas"],
  "beans": ["black-beans", "kidney-beans", "pinto-beans", "white-beans", "cannellini-beans", "borlotti-beans", "navy-beans", "butter-beans", "lima-beans", "anasazi-beans", "gigante-beans", "flageolet-beans", "black-eyed-peas"],
  "chickpea": ["chickpeas", "canned-chickpeas", "kala-chana"],
  "tofu-protein": ["tofu", "silken-tofu", "tempeh", "seitan", "soya-chunks", "yuba", "natto"],
  "eggs": ["eggs", "duck-eggs", "quail-eggs", "egg-whites"],
  "chicken": ["chicken", "chicken-thighs", "whole-chicken", "ground-chicken", "turkey", "duck"],
  "red-meat": ["beef", "lamb", "goat", "goat-meat", "minced-meat", "brisket", "steak-cuts", "venison", "veal", "rabbit"],
  "white-fish": ["white-fish", "cod", "tilapia", "catfish", "haddock", "halibut", "sea-bass", "snapper", "pomfret", "rohu", "surmai"],
  "oily-fish": ["salmon", "smoked-salmon", "mackerel", "sardine", "tuna", "trout", "herring", "kippers", "sprats", "anchovy"],
  "shellfish": ["shrimp", "crab", "lobster", "clams", "mussels", "scallops", "squid", "octopus", "oysters", "crayfish", "langoustine"],
  "cooking-oil": ["vegetable-oil", "sunflower-oil", "olive-oil", "avocado-oil", "peanut-oil", "coconut-oil", "palm-oil", "mustard-oil", "sesame-oil", "argan-oil", "pumpkin-seed-oil", "walnut-oil"],
  "vinegar": ["vinegar", "apple-cider-vinegar", "rice-vinegar", "balsamic"],
  "soy-sauce": ["soy-sauce", "dark-soy-sauce", "tamari", "kecap-manis", "ponzu"],
  "hot-sauce": ["sriracha", "sambal-oelek", "harissa", "harissa-2", "gochujang", "sweet-chili-sauce", "peri-peri-sauce", "shito-sauce", "chili-oil", "chili-crisp"],
  "tomato-base": ["tomato", "canned-tomatoes", "tomato-paste", "tomato-sauce", "sun-dried-tomatoes", "ketchup"],
  "onion-family": ["onion", "red-onion", "shallot", "spring-onion", "leek", "chives", "ramps"],
  "fresh-herb-leaf": ["coriander", "parsley", "mint", "basil", "thai-basil", "holy-basil", "dill", "sawtooth-coriander", "culantro", "vietnamese-coriander", "vietnamese-mint"],
  "leafy-greens": ["spinach", "kale", "lettuce", "swiss-chard", "collard-greens", "mustard-greens", "amaranth-leaves", "malabar-spinach", "moringa-leaves", "jute-leaves", "sweet-potato-leaves", "pumpkin-leaves", "water-spinach", "bok-choy", "napa-cabbage", "arugula", "fenugreek-leaves", "taro-leaves"],
  "root-veg": ["potato", "sweet-potato", "purple-sweet-potato", "yam", "cassava", "taro", "ube", "malanga", "oca", "ulluco", "yacon", "arracacha", "turnip", "swede", "parsnip", "beetroot", "carrot", "daikon", "radish", "celeriac", "kohlrabi", "jerusalem-artichoke"],
  "mushrooms": ["mushroom", "mushroom-2", "shiitake", "shiitake-mushroom", "enoki-mushroom", "wood-ear-mushroom", "oyster-mushrooms", "king-oyster-mushrooms", "maitake-mushrooms", "morel-mushrooms", "chanterelle-mushrooms", "porcini-mushrooms", "matsutake-mushrooms"],
  "fresh-chillies": ["green-chili", "jalapeno", "serrano-pepper", "habanero-pepper", "scotch-bonnet", "bird-s-eye-chili", "piri-piri-chili", "ghost-pepper", "aji-amarillo", "rocoto-pepper", "poblano-pepper", "shishito-peppers", "padron-peppers", "banana-peppers"],
  "dried-chillies": ["dried-red-chili", "guajillo-chili", "ancho-chili", "pasilla-chili", "chile-de-arbol", "aji-panca", "chipotle-pepper", "kashmiri-chili"],
  "chilli-powder": ["chili-powder", "chili-flakes", "cayenne", "kashmiri-chili", "gochugaru", "aleppo-pepper", "urfa-biber", "paprika", "smoked-paprika"],
  "tree-nuts": ["almonds", "cashews", "walnuts", "pecans", "hazelnuts", "pistachios", "pine-nuts", "macadamia-nuts", "brazil-nuts", "chestnuts", "candle-nuts", "pili-nuts", "keluak"],
  "wrappers": ["lumpia-wrappers", "gyoza-wrappers", "rice-paper"],
  "seeds": ["sesame-seeds", "sunflower-seeds", "pumpkin-seeds", "flax-seeds", "flaxseed", "chia-seeds", "poppy-seeds", "hemp-seeds", "perilla-seeds", "basil-seeds", "nigella", "fox-nuts"],
  "nut-butter": ["peanut-butter", "hazelnut-spread", "dairy-free-hazelnut-spread", "groundnut-paste", "amlou", "tahini"],
  "flatbread": ["roti", "naan", "paratha", "pita", "lavash", "khubz", "markook", "saj-bread", "tortilla", "corn-tortilla", "flatbread", "thepla", "bhakri", "kulcha", "roomali-roti", "barbari-bread", "sangak-bread", "khobz", "msemen", "injera", "lefse", "cassava-bread", "bammy", "frybread"],
  "pasta-noodles": ["pasta", "macaroni", "noodles", "ramen-noodles", "egg-noodles", "rice-noodles", "glass-noodles", "udon", "udon-2", "soba", "soba-2", "vermicelli", "orzo", "lasagne-sheets", "lagman-noodles", "beshbarmak-noodles", "rechta-noodles", "shirataki-noodles"],
  "berries": ["strawberry", "raspberry", "blueberry", "blackberries", "blackcurrants", "redcurrants", "gooseberries", "cranberry", "huckleberry", "boysenberries", "saskatoon-berries", "haskap-berries", "bilberries", "lingonberries", "cloudberries", "mulberries", "elderberries"],
  "tropical-fruit": ["mango", "pineapple", "papaya", "banana", "plantain", "coconut", "jackfruit", "durian", "mangosteen", "rambutan", "lychee", "longan", "dragon-fruit", "passion-fruit", "guava", "breadfruit", "ackee", "soursop", "cherimoya", "sugar-apple", "custard-apple", "lucuma", "tamarillo", "feijoa", "santol", "langsat", "cempedak", "marang"],
  "stock": ["stock", "vegetable-stock", "chicken-stock", "dashi"],
  "fermented-paste": ["miso", "doenjang", "ssamjang", "chunjang", "fermented-tofu", "fermented-black-beans", "shrimp-paste", "belacan", "bagoong", "prahok", "padaek", "dawadawa", "ogiri"],
  "pickles": ["pickles", "pickle", "cornichons", "pickled-onions", "pickled-jalapenos", "giardiniera", "atchara", "curtido", "escabeche", "mango-pickle", "lime-pickle", "mango-atchar", "kimchi", "kkakdugi", "dongchimi", "sauerkraut-cabbage", "umeboshi", "pickled-ginger", "preserved-lemon", "preserved-mustard-greens"],
};

const GROUP_OF = new Map<string, string>();
for (const [group, ids] of Object.entries(SUBSTITUTION_GROUPS)) {
  for (const id of ids) if (!GROUP_OF.has(id)) GROUP_OF.set(id, group);
}
export function substitutionGroupOf(id: string): string | null {
  return GROUP_OF.get(id) ?? null;
}
export function substitutesFor(id: string): string[] {
  const g = GROUP_OF.get(id);
  return g ? (SUBSTITUTION_GROUPS[g] ?? []).filter((x) => x !== id) : [];
}

/* ---------------- pantry staple tiers ----------------
   Tier 0 Assumed/Free: water (not a catalogue ingredient), salt, black
   pepper, basic cooking oil — assumed in every kitchen, never counted as
   missing. Tier 1 Common Staples: counted, at half weight, labelled
   "staple". Tier 2 Core Ingredients: full weight. */
const TIER0 = new Set(["salt", "black-pepper", "black-peppercorns", "vegetable-oil", "rock-salt", "black-salt"]);
const TIER1_IDS = new Set([
  "butter", "unsalted-butter", "salted-butter", "ghee", "sugar", "brown-sugar",
  "powdered-sugar", "flour", "whole-wheat-flour", "bread-flour", "cake-flour",
  "self-raising-flour", "rice", "basmati-rice", "pasta", "noodles", "oats",
  "milk", "eggs", "yogurt", "cheese", "olive-oil", "sunflower-oil",
  "baking-powder", "baking-soda", "yeast", "vinegar", "apple-cider-vinegar",
  "soy-sauce", "ketchup", "mayonnaise", "honey", "onion", "garlic", "ginger",
  "potato", "tomato", "lemon", "lime", "carrot", "peas", "chickpeas",
  "red-lentils", "green-lentils", "kidney-beans", "cumin", "cumin-powder",
  "turmeric", "turmeric-powder", "coriander-seeds", "ground-coriander",
  "chili-powder", "chili-flakes", "garam-masala", "cinnamon", "cardamom",
  "mustard-seeds", "paprika", "bay-leaves", "dried-oregano", "dried-thyme",
  "dried-basil", "dried-parsley", "dried-mint", "canned-tomatoes",
  "tomato-paste", "peanut-butter", "mustard", "greek-yogurt", "vanilla", "bread", "tortilla", "cornmeal",
  "cornstarch", "semolina", "rice-flour", "chickpea-flour", "cocoa",
  "vanilla", "stock", "vegetable-stock",
]);
export function stapleTierOf(ing: Ingredient): 0 | 1 | 2 {
  if (TIER0.has(ing.id)) return 0;
  if (TIER1_IDS.has(ing.id)) return 1;
  // Basic spices, dried herbs, flours, sugars, oils, vinegars and leaveners
  // are common staples; specialty blends stay core.
  if (ing.cat === "Flours") return 1;
  if (ing.cat === "Spices" && ing.sub !== "Spice blends" && ing.sub !== "Blends") return 1;
  if (ing.cat === "Herbs" && ing.sub === "Dried herbs") return 1;
  return 2;
}
export const STAPLE_WEIGHT: Record<number, number> = { 0: 0, 1: 0.5, 2: 1 };

/* ---------------- default unit type ---------------- */
export function defaultUnitTypeOf(ing: Ingredient): "weight" | "volume" | "count" {
  const n = ing.name.toLowerCase();
  if (/\b(oil|vinegar|syrup|extract|juice|sauce|milk|cream|stock|broth|ketchup|mayonnaise|honey|molasses|ayran|doogh|kefir|kvass|horchata|atole|chicha|kava)\b/.test(n)) return "volume";
  if (/rose water|orange blossom water|kewra water|coconut water/.test(n)) return "volume";
  if (ing.sub === "Oils" || ing.sub === "Vinegars & tangy" || ing.sub === "Drinks") return "volume";
  if (ing.cat === "Dairy" && (ing.sub === "Milk & cream" || ing.sub === "Yogurt & cultured")) return "volume";
  if (ing.sub === "Eggs" || ing.cat === "Bread") return "count";
  if (ing.sub === "Fruits" || ing.sub === "Chilies & peppers") return "count";
  if (ing.sub === "Canned & jarred") return "count";
  if (ing.cat === "Produce" && ing.sub === "Vegetables") return ROOTVEG.test(n) ? "weight" : "count";
  if (ing.cat === "Herbs" && ing.sub === "Fresh herbs") return "count";
  return "weight";
}

/* ---------------- Tier 1 / Tier 2 mapping ---------------- */
const CITRUS = /lemon|lime|orange|grapefruit|pomelo|yuzu|sudachi|kabosu|calamansi|dalandan|bergamot|shikuwasa|citron|kumquat/;
const BERRY = /berr|currant|gooseberr|elderberr|mulberr|haskap|saskatoon|boysen|cloudberr|lingon|bilberr|sea buckthorn|sloe/;
const TROPICAL = /mango|pineapple|papaya|banana|plantain|coconut|jackfruit|durian|mangosteen|rambutan|lychee|longan|dragon|passion|guava|breadfruit|ackee|soursop|cherimoya|custard|sapodilla|chikoo|lucuma|tamarillo|feijoa|santol|langsat|cempedak|marang|pulasan|bilimbi|kiwano|golden berry|naranjilla|camu|granadilla|rose apple|wax apple|star fruit|snake fruit|açaí|acai|cupua|jabuticaba|acerola|baobab|marula|african pear|tamarind fruit|wood apple|jamun|ber\b|loquat|persimmon|fig|date|pomegranate|kiwi/;
const AROMATIC = /^(onion|red onion|shallot|spring onion|leek|garlic|ginger|chives|ramps|galangal|lemongrass|horseradish|wasabi)/;
const ROOTVEG = /potato|sweet potato|yam|cassava|taro|ube|malanga|oca|ulluco|yacon|arracacha|turnip|swede|parsnip|beetroot|carrot|daikon|radish|celeriac|kohlrabi|sunchoke|jerusalem|burdock|salsify|scorzonera|cocoyam|konjac|water chestnut|lotus root|jícama|jicama|drumstick|arrowroot/;
const SOLID_FAT = /^(unsalted |salted |white )?butter$|ghee|lard|tallow|duck fat|suet|smen|niter|shortening|margarine|cocoa butter|shea butter/;
const PLANT_MILK = /coconut milk|oat milk|almond milk|soy milk|canned coconut/;
const NUT_NAME = /almond|cashew|walnut|pecan|hazelnut|pistachio|pine nut|macadamia|brazil nut|chestnut|candle nut|pili|peanut|groundnut|kola|charoli|fox nut|makhana/;
const SEED_NAME = /seed|sesame|sunflower|pumpkin|flax|chia|poppy|hemp|perilla|nigella|egusi|melon seed|basil seed|psyllium/;
const DRIED_FRUIT = /raisin|date|fig|apricot|cranberr|prune|barberr|sour cherr|goji|jujube|hawthorn|tamarind|kokum|anardana|amchur|dried/;
const SUGAR_NAME = /sugar|jaggery|honey|syrup|molasses|mishri|stevia|gulkand|sugarcane|jam|preserves|halva|turkish delight|lokum/;
const LEAVENER = /baking powder|baking soda|yeast|cream of tartar|agar|gelatin|pectin|psyllium/;
const CHOCOLATE = /chocolate|cocoa|cacao/;
const EXTRACT = /extract|essence|rose water|orange blossom|kewra|pandan extract|vanilla/;
const TEA_COFFEE = /coffee|tea|matcha|mate|guaran|chamomile|hibiscus|kava/;
const STOCK_NAME = /stock|broth|dashi|bouillon/;
const FERMENTED = /soy|tamari|ponzu|miso|doenjang|ssamjang|chunjang|fish sauce|padaek|prahok|bagoong|belacan|shrimp paste|fermented|natto|kimchi|dawadawa|ogiri|kecap|hoisin|oyster sauce|worcestershire|garum|colatura|bottarga|katsuobushi/;
const PASTE = /paste|puree|purée|tahini|hummus|pesto|mole|recado|adjika|ajvar|lutenitsa|zacusca|muhammara|romesco|chimichurri|sofrito|tapenade|sambal|nam prik|jaew|harissa|gochujang|doubanjiang|chutney|relish|chakalaka|atchar|shito|curry paste|berbere|mole/;
const TABLE_CONDIMENT = /ketchup|mayonnaise|mustard|sriracha|hot sauce|bbq|barbecue|salsa|peri-peri|piri|banana ketchup|yeast extract|speculoos|amlou|hazelnut spread|jam|aji sauce|llajua|pebre|escabeche/;

export function hierarchyOf(ing: Ingredient): Hierarchy {
  const n = ing.name.toLowerCase();
  const base = {
    tier3: ing.name,
    canonical_name: ing.name,
    synonyms: ing.aliases,
    pantry_staple_tier: stapleTierOf(ing),
    substitution_group_id: substitutionGroupOf(ing.id),
    default_unit_type: defaultUnitTypeOf(ing),
  };
  const H = (tier1: Department, tier2: string): Hierarchy => ({ tier1, tier2, ...base });

  // Cross-category placements first (how a cook shops/stores them).
  if (SOLID_FAT.test(n) && (ing.cat === "Dairy" || ing.cat === "Pantry" || ing.cat === "Meat & Seafood")) {
    return H("Oils, Fats & Vinegars", "Solid Fats & Butter");
  }
  if (PLANT_MILK.test(n)) return H("Dairy & Alternatives", "Plant Milks");
  if (ing.sub === "Eggs") return H("Proteins", "Eggs");
  if (["tofu", "silken-tofu", "tempeh", "seitan", "soya-chunks", "natto", "yuba", "fermented-tofu"].includes(ing.id)) {
    return H("Proteins", "Tofu & Plant Proteins");
  }
  if (/\bsalt\b|kala namak|sendha/.test(n) && ing.cat !== "Produce") return H("Spices, Herbs & Seasonings", "Salts");
  if (ing.sub === "Oils" || (/\boil\b/.test(n) && ing.cat === "Pantry")) return H("Oils, Fats & Vinegars", "Cooking Oils");
  if (ing.sub === "Vinegars & tangy" || /vinegar|balsamic|verjuice/.test(n)) return H("Oils, Fats & Vinegars", "Vinegars");

  switch (ing.cat) {
    case "Produce": {
      if (ing.sub === "Leafy greens") return H("Produce", "Leafy Greens");
      if (ing.sub === "Mushrooms") return H("Produce", "Mushrooms");
      if (ing.sub === "Chilies & peppers") return H("Produce", "Peppers & Chillies");
      if (ing.sub === "Roots & tubers" || ROOTVEG.test(n)) return H("Produce", "Root Veg");
      if (AROMATIC.test(n)) return H("Produce", "Aromatics");
      if (ing.sub === "Beans & peas") return H("Produce", "Beans & Peas");
      if (ing.sub === "Fruits") {
        if (CITRUS.test(n)) return H("Produce", "Citrus");
        if (BERRY.test(n)) return H("Produce", "Berries");
        if (TROPICAL.test(n)) return H("Produce", "Tropical Fruit");
        return H("Produce", "Other Fruit");
      }
      if (/seaweed|kombu|hijiki|arame|dulse|wakame|nori|samphire|sea grapes|kelp/.test(n)) return H("Produce", "Sea Vegetables");
      return H("Produce", "Vegetables");
    }
    case "Dairy": {
      if (ing.sub === "Butter & ghee") return H("Oils, Fats & Vinegars", "Solid Fats & Butter");
      if (ing.sub === "Milk & cream") return H("Dairy & Alternatives", "Milk & Cream");
      if (ing.sub === "Yogurt & cultured") return H("Dairy & Alternatives", "Yogurt & Cultured");
      return H("Dairy & Alternatives", "Cheeses");
    }
    case "Meat & Seafood": {
      if (ing.sub === "Poultry") return H("Proteins", "Poultry");
      if (ing.sub === "Seafood") return H("Proteins", "Seafood");
      if (/bacon|ham|salami|pepperoni|prosciutto|pancetta|chorizo|sausage|biltong|pastrami|mortadella|guanciale|speck|jamón|jamon|nduja|merguez|boerewors|sucuk|pastirma|kielbasa|bratwurst|blood sausage|pulled pork|black pudding/.test(n)) {
        return H("Proteins", "Cured Meats & Sausages");
      }
      return H("Proteins", "Red Meat");
    }
    case "Bread": {
      if (ing.sub === "Batters, doughs & wrappers") return H("Grains, Legumes & Pasta", "Doughs & Wrappers");
      if (ing.sub === "Pastries & buns" && /croissant|danish|kouign|pain au|semla|concha|pão|pao/.test(n)) {
        return H("Grains, Legumes & Pasta", "Breads & Tortillas");
      }
      return H("Grains, Legumes & Pasta", "Breads & Tortillas");
    }
    case "Flours":
      return H("Grains, Legumes & Pasta", "Flours");
    case "Herbs":
      return ing.sub === "Dried herbs"
        ? H("Spices, Herbs & Seasonings", "Dried Herbs")
        : H("Produce", "Fresh Herbs");
    case "Spices": {
      if (ing.sub === "Whole spices" || ing.sub === "Chilies") return H("Spices, Herbs & Seasonings", "Whole Spices");
      if (ing.sub === "Ground spices") return H("Spices, Herbs & Seasonings", "Ground Spices");
      return H("Spices, Herbs & Seasonings", "Spice Blends");
    }
    case "Pantry": {
      if (/peanut butter|hazelnut spread|nut butter|amlou|tahini|groundnut paste/.test(n)) return H("Nuts & Seeds", "Nut Butters");
      if (STOCK_NAME.test(n)) return H("Canned, Jarred & Frozen", "Broths & Stocks");
      if (ing.sub === "Canned & jarred") {
        if (/tomato/.test(n)) return H("Canned, Jarred & Frozen", "Canned Tomatoes & Veg");
        if (/chickpea|bean|lentil/.test(n)) return H("Canned, Jarred & Frozen", "Canned Beans & Legumes");
        if (/pickle|kimchi|atchara|curtido|escabeche|giardiniera|cornichon|umeboshi|ginger|preserved|olive|caper|pepperoncini|roasted pepper/.test(n)) {
          return H("Canned, Jarred & Frozen", "Pickles & Fermented");
        }
        if (/shrimp|fish|anchov|sardine|tuna|katsuobushi|bottarga|conpoy/.test(n)) return H("Canned, Jarred & Frozen", "Canned Seafood");
        return H("Canned, Jarred & Frozen", "Canned & Jarred Goods");
      }
      if (/beans|lentils|dal|legumes/.test(ing.sub.toLowerCase()) || ing.sub === "Beans, lentils & dal" || ing.sub === "Legumes") {
        return H("Grains, Legumes & Pasta", "Dried Beans & Lentils");
      }
      if (ing.sub === "Pasta & noodles" || /pasta|noodle|macaroni|spaghetti|ramen|udon|soba|vermicelli|orzo|lasagne|gnocchi/.test(n)) return H("Grains, Legumes & Pasta", "Pasta & Noodles");
      if (ing.sub.startsWith("Grains")) return H("Grains, Legumes & Pasta", "Rice & Grains");
      if (ing.sub === "Plant protein") return H("Proteins", "Tofu & Plant Proteins");
      if (ing.sub.startsWith("Nuts")) {
        if (/butter|spread|paste/.test(n) && NUT_NAME.test(n)) return H("Nuts & Seeds", "Nut Butters");
        if (SEED_NAME.test(n)) return H("Nuts & Seeds", "Seeds");
        if (DRIED_FRUIT.test(n) && !NUT_NAME.test(n)) return H("Nuts & Seeds", "Dried Fruit");
        return H("Nuts & Seeds", "Tree Nuts");
      }
      if (ing.sub === "Spreads") {
        if (/peanut|hazelnut|amlou|almond|nut/.test(n)) return H("Nuts & Seeds", "Nut Butters");
        return H("Condiments & Sauces", "Table Condiments");
      }
      if (ing.sub === "Sauces & pastes" || ing.sub === "Sauces & oils" || ing.sub === "Seasoning") {
        if (FERMENTED.test(n)) return H("Condiments & Sauces", "Fermented & Soy");
        if (TABLE_CONDIMENT.test(n)) return H("Condiments & Sauces", "Table Condiments");
        if (PASTE.test(n)) return H("Condiments & Sauces", "Pastes & Purees");
        return H("Condiments & Sauces", "Sauces & Marinades");
      }
      if (ing.sub === "Drinks" || TEA_COFFEE.test(n)) return H("Baking & Sweeteners", "Tea, Coffee & Drinks");
      if (ing.sub === "Snacks") return H("Grains, Legumes & Pasta", "Snacks & Crackers");
      if (ing.sub === "Baking & sweet" || ing.sub === "Baking" || ing.sub === "Sweeteners") {
        if (LEAVENER.test(n)) return H("Baking & Sweeteners", "Leaveners");
        if (CHOCOLATE.test(n)) return H("Baking & Sweeteners", "Chocolate & Cocoa");
        if (EXTRACT.test(n)) return H("Baking & Sweeteners", "Extracts & Flavourings");
        if (SUGAR_NAME.test(n)) return H("Baking & Sweeteners", "Sugars & Syrups");
        if (TEA_COFFEE.test(n)) return H("Baking & Sweeteners", "Tea, Coffee & Drinks");
        return H("Baking & Sweeteners", "Baking Essentials");
      }
      // Remaining pantry items by name, then a safe department fallback.
      if (FERMENTED.test(n)) return H("Condiments & Sauces", "Fermented & Soy");
      if (PASTE.test(n) || TABLE_CONDIMENT.test(n)) return H("Condiments & Sauces", "Pastes & Purees");
      if (SUGAR_NAME.test(n)) return H("Baking & Sweeteners", "Sugars & Syrups");
      if (NUT_NAME.test(n)) return H("Nuts & Seeds", "Tree Nuts");
      if (SEED_NAME.test(n)) return H("Nuts & Seeds", "Seeds");
      return H("Condiments & Sauces", "Sauces & Marinades");
    }
    default:
      // Custom ingredients with a free-text category still map somewhere
      // sensible; catalogue ingredients never reach here.
      return H("Condiments & Sauces", "Sauces & Marinades");
  }
}

/** Groups present in a department, in a stable shopping order. */
export function groupsFor(department: string, ingredients: Ingredient[]): string[] {
  const seen: string[] = [];
  for (const ing of ingredients) {
    const h = hierarchyOf(ing);
    if (h.tier1 === department && !seen.includes(h.tier2)) seen.push(h.tier2);
  }
  return seen.sort((a, b) => a.localeCompare(b));
}

/** Old storage category for a hierarchy choice (custom ingredients). */
export function storageCategoryFor(tier1: string, tier2: string): string {
  if (tier1 === "Produce") return tier2 === "Fresh Herbs" ? "Herbs" : "Produce";
  if (tier1 === "Grains, Legumes & Pasta") {
    if (tier2 === "Flours") return "Flours";
    if (tier2 === "Breads & Tortillas" || tier2 === "Doughs & Wrappers") return "Bread";
    return "Pantry";
  }
  if (tier1 === "Proteins") {
    if (tier2 === "Eggs") return "Dairy";
    if (tier2 === "Tofu & Plant Proteins") return "Pantry";
    return "Meat & Seafood";
  }
  if (tier1 === "Dairy & Alternatives") return "Dairy";
  if (tier1 === "Spices, Herbs & Seasonings") return tier2 === "Dried Herbs" ? "Herbs" : "Spices";
  if (tier1 === "Oils, Fats & Vinegars") return tier2 === "Solid Fats & Butter" ? "Dairy" : "Pantry";
  return "Pantry";
}

/** Search text for an ingredient: canonical, synonyms, hierarchy and the
 *  old category names, so "pantry", "dairy", "cilantro" all still work. */
export function ingredientSearchText(ing: Ingredient): string {
  const h = hierarchyOf(ing);
  return [ing.name, ...ing.aliases, ing.cat, ing.sub, ing.region, h.tier1, h.tier2]
    .join(" ").toLowerCase();
}
