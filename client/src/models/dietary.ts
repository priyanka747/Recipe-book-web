// MODEL layer: dietary restriction definitions and ingredient-derived tagging.
// Free-from tags are DERIVED from the ingredient list wherever possible so a
// recipe is never falsely certified: if a restricted ingredient is present,
// the tag is absent. Health/lifestyle and cultural tags that cannot be read
// off ingredients alone use conservative derivation plus explicit recipe tags.
import { INGREDIENTS } from "../data/ingredients";
import { WORLD_INGREDIENTS } from "../data/ingredients-world";

export interface DietaryDef { id: string; label: string; group: string; hint: string }
export const DIETARY_GROUPS = [
  "Diet type",
  "Allergies & free-from",
  "Health & lifestyle",
  "Cultural & religious",
] as const;

const D = (id: string, label: string, group: string, hint: string): DietaryDef => ({ id, label, group, hint });
export const DIETARY: DietaryDef[] = [
  D("vegetarian", "Vegetarian", "Diet type", "No meat, poultry or seafood"),
  D("vegan", "Vegan", "Diet type", "No animal products at all — also eggless and dairy-free"),
  D("eggless", "Eggless / Egg-Free", "Diet type", "Made without eggs"),
  D("pescatarian", "Pescatarian", "Diet type", "No meat or poultry; fish/seafood may be included"),
  D("non-vegetarian", "Non-Vegetarian", "Diet type", "Contains meat, poultry, seafood or egg as a main"),
  D("dairy-free", "Dairy-Free", "Allergies & free-from", "No milk, butter, cheese, yogurt, cream or ghee"),
  D("lactose-free", "Lactose-Free", "Allergies & free-from", "Dairy-free, or only low-lactose hard cheese/butter/ghee"),
  D("gluten-free", "Gluten-Free", "Allergies & free-from", "No wheat, barley, rye, semolina, pasta, bread or oats (cross-contact risk)"),
  D("wheat-free", "Wheat-Free", "Allergies & free-from", "No wheat ingredients (other grains may be present)"),
  D("peanut-free", "Peanut-Free", "Allergies & free-from", "No peanuts or peanut butter/oil"),
  D("tree-nut-free", "Tree-Nut-Free", "Allergies & free-from", "No tree nuts; coconut counted as a nut here to be safe"),
  D("nut-free", "Nut-Free", "Allergies & free-from", "No peanuts and no tree nuts (coconut included)"),
  D("soy-free", "Soy-Free", "Allergies & free-from", "No tofu, tempeh, edamame, miso or soy sauce"),
  D("sesame-free", "Sesame-Free", "Allergies & free-from", "No sesame seeds, oil or tahini"),
  D("mustard-free", "Mustard-Free", "Allergies & free-from", "No mustard seeds, oil, powder or sauce"),
  D("fish-free", "Fish-Free", "Allergies & free-from", "No fish or fish sauce"),
  D("shellfish-free", "Shellfish-Free", "Allergies & free-from", "No prawns, crab, lobster, clams, mussels or squid"),
  D("celery-free", "Celery-Free", "Allergies & free-from", "No celery"),
  D("corn-free", "Corn-Free", "Allergies & free-from", "No corn, cornmeal, polenta or cornflour"),
  D("seed-free", "Seed-Free", "Allergies & free-from", "No sesame, sunflower, pumpkin, flax, chia or poppy seeds"),
  D("legume-free", "Legume-Free", "Allergies & free-from", "No beans, lentils, peas, chickpeas, peanut or soy"),
  D("mushroom-free", "Mushroom-Free", "Allergies & free-from", "No mushrooms of any kind"),
  D("onion-free", "Onion-Free", "Allergies & free-from", "No onion, shallot, spring onion or leek"),
  D("garlic-free", "Garlic-Free", "Allergies & free-from", "No garlic in any form"),
  D("no-onion-garlic", "No Onion & Garlic", "Allergies & free-from", "Neither onion nor garlic (allium-free cooking)"),
  D("nightshade-free", "Nightshade-Free", "Allergies & free-from", "No tomato, potato, peppers, chillies or aubergine"),
  D("sulfite-free", "Sulfite-Free", "Allergies & free-from", "No dried fruit, vinegar, pickles or wine"),
  D("alcohol-free", "Alcohol-Free", "Allergies & free-from", "No wine, mirin or other alcohol"),
  D("caffeine-free", "Caffeine-Free", "Allergies & free-from", "No coffee, tea, matcha, chocolate or cocoa"),
  D("sugar-free", "Sugar-Free / No Added Sugar", "Health & lifestyle", "No added sugar, honey, jaggery or syrups"),
  D("diabetic-friendly", "Diabetic-Friendly", "Health & lifestyle", "Ingredient-based guide: no added sugar or refined flour/rice — not medical advice"),
  D("low-carb", "Low-Carb", "Health & lifestyle", "No grains, flour, rice, pasta, potato, legumes or added sugar"),
  D("keto", "Keto", "Health & lifestyle", "Very low carb with a fat/protein base — ingredient-based guide"),
  D("high-protein", "High-Protein", "Health & lifestyle", "Built around a protein-rich main ingredient"),
  D("low-fat", "Low-Fat", "Health & lifestyle", "No butter, ghee, cream, cheese or coconut milk"),
  D("low-sodium", "Low-Sodium", "Health & lifestyle", "Tagged recipes made without salty sauces/cheese — check seasoning"),
  D("low-calorie", "Low-Calorie", "Health & lifestyle", "Light soups, salads and drinks without cream, butter or added sugar"),
  D("low-fodmap", "Low-FODMAP", "Health & lifestyle", "Tagged recipes avoiding common FODMAP triggers"),
  D("paleo", "Paleo", "Health & lifestyle", "No grains, legumes, dairy, soy or added sugar"),
  D("raw", "Raw / No-Cook", "Health & lifestyle", "No cooking required"),
  D("mediterranean", "Mediterranean", "Health & lifestyle", "Mediterranean-region cooking style"),
  D("kid-friendly", "Kid-Friendly", "Health & lifestyle", "Mild, familiar flavours children tend to enjoy"),
  D("mild", "Mild / Not Spicy", "Health & lifestyle", "No chillies or hot spices"),
  D("jain", "Jain", "Cultural & religious", "Vegetarian, no onion/garlic, no root vegetables, mushroom or honey"),
  D("sattvic", "Sattvic", "Cultural & religious", "Vegetarian, no onion/garlic, mushroom, egg or chilli heat"),
  D("fasting-vrat", "Fasting / Vrat", "Cultural & religious", "Tagged fasting-day recipes (sabudana, millet flours, potato, peanut)"),
  D("halal-friendly", "Halal-Friendly", "Cultural & religious", "Ingredients-based only, not certified: no pork, alcohol or gelatin"),
  D("kosher-friendly", "Kosher-Friendly", "Cultural & religious", "Ingredients-based only, not certified: no pork/shellfish, no meat with dairy"),
];
export const DIETARY_BY_ID = new Map(DIETARY.map((d) => [d.id, d]));
export const COMMON_DIETARY = ["vegetarian", "vegan", "eggless", "gluten-free", "dairy-free", "nut-free", "mustard-free", "no-onion-garlic"];

/* ---------------- ingredient classification ---------------- */
const S = (...ids: string[]) => new Set(ids);
const MEAT = S("bacon","beef","black-pudding","brisket","chorizo","goat","goat-meat","ham","lamb","minced-meat","pancetta","pepperoni","pork","prosciutto","pulled-pork","salami","sausage","steak-cuts","chicken","chicken-thighs","duck","ground-chicken","turkey","whole-chicken");
const FISH = S("anchovy","bombay-duck","dry-fish","eel","fish-roe","mackerel","pomfret","rohu","salmon","sardine","smoked-salmon","surmai","trout","tuna","white-fish","fish-sauce","dashi","worcestershire");
const SHELLFISH = S("clams","crab","lobster","mussels","octopus","scallops","sea-urchin","shrimp","squid","shrimp-paste","oyster-sauce","kimchi");
const DAIRY = S("butter","ghee","niter-kibbeh","salted-butter","unsalted-butter","white-butter","blue-cheese","brie","cheese","cheese-curds","cottage-cheese","cream-cheese","feta","goat-cheese","gruyere","halloumi","mascarpone","mozzarella","paneer","parmesan","ricotta","akkawi-cheese","american-cheese","burrata","chenna","cotija","gouda","khoya","manchego","monterey-jack","nabulsi-cheese","oaxaca-cheese","panela-cheese","pecorino","pepper-jack","provolone","queso-fresco","shanklish","shrikhand","buttermilk","condensed-milk","cream","cr-me-fra-che","evaporated-milk","milk","greek-yogurt","kefir","labneh","sour-cream","yogurt","brioche","croissant","milk-bread","pav","pav-2","bun-maska-buns","concha","p-o-de-queijo","ladyfingers","pastry-cream","cake-frosting","sandwich-cookies","chocolate-chips","hazelnut-spread","pastry-sheet","shortcrust-pastry","croissant-dough","danish-dough","brioche-dough","pie-crust","naan-dough");
const LOW_LACTOSE = S("butter","ghee","salted-butter","unsalted-butter","white-butter","parmesan","pecorino","gruyere");
const EGG = S("eggs","egg-whites","duck-eggs","quail-eggs","century-eggs","salted-duck-eggs","mayonnaise","egg-noodles","ladyfingers","brioche","challah","croissant","milk-bread","concha","pav","pav-2","pastry-cream","cake-frosting","choux-pastry","danish-dough","brioche-dough","pasta-dough","sandwich-cookies");
const GLUTEN = S("flour","bread-flour","cake-flour","durum-wheat-flour","rye-flour","self-raising-flour","semolina","semolina-flour","whole-wheat-flour","barley","bulgur","bulgur-2","couscous","freekeh","broken-wheat","pasta","macaroni","noodles","ramen-noodles","egg-noodles","lasagne-sheets","orzo","gnocchi","udon","udon-2","soba","soba-2","vermicelli","seitan","soy-sauce","dark-soy-sauce","hoisin","oats","oat-flour","breadcrumbs","gyoza-wrappers","ladyfingers","phyllo","pizza-dough","puff-pastry","tortilla-chips","bhature","flatbread","tortilla","tortilla-2","khubz","lavash","markook","naan","paratha","piadina","pita","puri","roti","saj-bread","taco-shells","thepla","tostada","focaccia-loaf","multigrain-bread","pain-de-campagne","pumpernickel","soda-bread","sourdough-loaf","whole-wheat-bread","baguette","brioche","challah","ciabatta","focaccia","rye-bread","bread","sourdough","bagel","bao-bun","burger-bun","croissant","english-muffin","english-muffin-2","pav","pav-2","bolillo","bun-maska-buns","concha","dinner-rolls","hot-dog-buns","mantou","milk-bread","injera","mandazi-dough","pastry-sheet","shortcrust-pastry","choux-pastry","croissant-dough","danish-dough","brioche-dough","pie-crust","thepla-dough","naan-dough","samosa-pastry","pasta-dough","bread-dough","sandwich-cookies");
const WHEAT = new Set([...GLUTEN].filter((id) => !["rye-flour","barley","pumpernickel","rye-bread","oats","oat-flour"].includes(id)));
const PEANUT = S("peanuts","peanut-butter","peanut-oil","groundnut-paste");
const TREE_NUT = S("almonds","cashews","hazelnuts","pecans","pine-nuts","pistachios","walnuts","almond-flour","coconut","coconut-2","desiccated-coconut","coconut-milk","canned-coconut-milk","coconut-cream","coconut-oil","coconut-flour","charoli-seeds","hazelnut-spread","dairy-free-hazelnut-spread");
const SOY = S("tofu","silken-tofu","tempeh","edamame","soya-chunks","miso","soy-sauce","dark-soy-sauce","kecap-manis","hoisin");
const SESAME = S("sesame-seeds","sesame-oil","tahini","dukkah");
const MUSTARD = S("mustard-seeds","mustard-oil","mustard","mustard-sauce");
const CORN = S("corn","canned-corn","baby-corn","cornmeal","blue-cornmeal","masa-harina","corn-tortilla","polenta","polenta-2","cornstarch","makki-flour");
const SEED = S("sesame-seeds","sunflower-seeds","pumpkin-seeds","flax-seeds","flaxseed","chia-seeds","poppy-seeds","nigella","fox-nuts");
const LEGUME = S("black-beans","chana-dal","chickpeas","canned-chickpeas","green-lentils","green-lentils-2","kidney-beans","moong-dal","pinto-beans","red-lentils","split-peas","toor-dal","urad-dal","white-beans","anasazi-beans","black-eyed-peas","butter-beans","cannellini-beans","kala-chana","lima-beans","soya-chunks","peas","green-beans","long-beans","cluster-beans","fava-beans","edamame","snow-peas","bean-sprouts","peanuts","peanut-butter","tofu","silken-tofu","tempeh","tamarind","tamarind-fruit","tamarind-pod","sev","valor-papdi");
const MUSHROOM = S("mushroom","mushroom-2","shiitake","shiitake-mushroom","enoki-mushroom","wood-ear-mushroom");
const ONION = S("onion","red-onion","shallot","spring-onion","onion-powder","leek","chives");
const GARLIC = S("garlic","garlic-powder","garlic-chives","ginger-garlic-paste");
const NIGHTSHADE = S("tomato","canned-tomatoes","tomato-paste","sun-dried-tomatoes","potato","eggplant","thai-eggplant","bell-pepper","green-chili","jalapeno","scotch-bonnet","dried-red-chili","chili-powder","kashmiri-chili","chili-flakes","paprika","smoked-paprika","gochugaru","chipotle-pepper","chipotle-in-adobo","poblano-pepper","tomatillo","ketchup","salsa","gochujang","sriracha","harissa","harissa-2","curry-paste","curry-paste-2","sweet-chili-sauce","chili-oil","chili-crisp","doubanjiang","shito-sauce","mole-paste","taco-seasoning","cajun","berbere","berbere-paste","sambal-oelek","tomato-sauce","cayenne");
const SULFITE = S("raisins","dried-apricots","dates","vinegar","balsamic","apple-cider-vinegar","rice-vinegar","pickles","pickle","sun-dried-tomatoes","shaoxing-wine","jam");
const ALCOHOL = S("shaoxing-wine","mirin");
const CAFFEINE = S("coffee","black-tea","matcha","chocolate","cocoa");
const ADDED_SUGAR = S("sugar","brown-sugar","powdered-sugar","honey","jaggery","jaggery-2","palm-jaggery","maple-syrup","golden-syrup","date-syrup","condensed-milk","jam","mishri","rose-syrup","ketchup","bbq-sauce","sweet-chili-sauce","hoisin","kecap-manis","mole-paste","sprinkles","sandwich-cookies","hazelnut-spread","caramel-sauce","cake-frosting","chocolate-chips","dairy-free-chocolate-chips","gf-sandwich-cookies","dairy-free-hazelnut-spread");
const GRAIN = S("rice","basmati-rice","brown-rice","jasmine-rice","sushi-rice","sushi-rice-2","arborio-rice","glutinous-rice","wild-rice","african-rice","idli-rice","poha","barley","bulgur","bulgur-2","couscous","quinoa","oats","millet","bajra","jowar","ragi","teff","sorghum","fonio","freekeh","broken-wheat","buckwheat-groats","polenta","polenta-2","cornmeal","sabudana","pasta","macaroni","noodles","ramen-noodles","egg-noodles","rice-noodles","glass-noodles","soba","soba-2","udon","udon-2","vermicelli","orzo","gnocchi","lasagne-sheets","barnyard-millet");
const FLOUR_ANY = S("flour","bread-flour","cake-flour","durum-wheat-flour","rye-flour","self-raising-flour","semolina","semolina-flour","whole-wheat-flour","almond-flour","rice-flour","oat-flour","chickpea-flour","coconut-flour","buckwheat-flour","cornmeal","blue-cornmeal","masa-harina","millet-flour","ragi-flour","makki-flour","singhara-flour","quinoa-flour","tapioca-flour","cassava-flour","sorghum-flour","teff-flour","plantain-flour","glutinous-rice-flour","pastry-sheet","shortcrust-pastry","choux-pastry","croissant-dough","danish-dough","brioche-dough","pie-crust");
const ROOT = S("potato","sweet-potato","carrot","beetroot","radish","turnip","yam","cassava","taro","parsnip","swede","daikon","ginger","turmeric","salsify","cocoyam","j-cama");
const CHILI = S("green-chili","jalapeno","scotch-bonnet","dried-red-chili","chili-powder","kashmiri-chili","chili-flakes","gochugaru","chipotle-pepper","chipotle-in-adobo","sriracha","harissa","harissa-2","gochujang","sambal-oelek","chili-oil","chili-crisp","doubanjiang","black-pepper","black-peppercorns","white-pepper","sichuan-pepper","sichuan-peppercorns");
const PORK = S("pork","bacon","ham","pepperoni","salami","prosciutto","pancetta","chorizo","black-pudding","pulled-pork","sausage");
const PROTEIN_MAIN = new Set([...MEAT, ...FISH, ...SHELLFISH, "eggs","paneer","tofu","silken-tofu","tempeh","seitan","soya-chunks","red-lentils","green-lentils","green-lentils-2","chickpeas","black-beans","kidney-beans","greek-yogurt","cottage-cheese"]);
const FAT_SOURCE = S("butter","ghee","cream","cheese","olive-oil","coconut-oil","avocado","eggs","cream-cheese","mascarpone");
const ANIMAL_OTHER = S("honey","gelatin","stock","dashi","kimchi","curry-paste","curry-paste-2","mole-paste");
/* 195-country audit additions carry their own dietary/allergen flags;
   fold them into the classification sets above so free-from derivation
   stays conservative for every new ingredient. */
const FLAG_SETS: Record<string, Set<string>> = {
  meat: MEAT, fish: FISH, shell: SHELLFISH, dairy: DAIRY, egg: EGG,
  gluten: GLUTEN, wheat: WHEAT, peanut: PEANUT, treenut: TREE_NUT, soy: SOY,
  sesame: SESAME, mustard: MUSTARD, corn: CORN, seed: SEED, legume: LEGUME,
  mushroom: MUSHROOM, onion: ONION, garlic: GARLIC, nightshade: NIGHTSHADE,
  sulfite: SULFITE, alcohol: ALCOHOL, caffeine: CAFFEINE, sugar: ADDED_SUGAR,
  grain: GRAIN, flour: FLOUR_ANY, root: ROOT, chili: CHILI, pork: PORK,
  animal: ANIMAL_OTHER, protein: PROTEIN_MAIN, fat: FAT_SOURCE,
  "low-lactose": LOW_LACTOSE,
};
for (const ing of WORLD_INGREDIENTS) {
  for (const flag of ing.flags) FLAG_SETS[flag]?.add(ing.id);
}
const CATALOGUE = new Map(INGREDIENTS.map((i) => [i.id, i]));

/** Custom-ingredient allergen flags registered from the signed-in account.
 *  "contains" = definitely contains, "free" = creator confirms free,
 *  "not-sure" = unknown, which never certifies free-from status. */
export const CUSTOM_FLAGS = new Map<string, Record<string, string>>();
export function registerCustomIngredients(list: { ingredientId: string; flags: Record<string, string> }[]) {
  CUSTOM_FLAGS.clear();
  for (const c of list) CUSTOM_FLAGS.set(c.ingredientId, c.flags);
}
const FLAG_FOR_SET = new Map<Set<string>, string>();

export interface DietaryInput {
  diet: string; og: boolean; egg: boolean; course: string; region: string;
  ingIds: string[]; explicitTags?: string[];
}

/** Derives the full dietary tag set for a recipe. Explicit tags (from the
 *  library data or the recipe creator) can add health/cultural tags, but a
 *  free-from/diet tag that contradicts the ingredients is always dropped. */
export function deriveDietary(r: DietaryInput): string[] {
  const ids = new Set(r.ingIds);
  if (!FLAG_FOR_SET.size) {
    FLAG_FOR_SET.set(MEAT, "meat"); FLAG_FOR_SET.set(FISH, "fish"); FLAG_FOR_SET.set(SHELLFISH, "shellfish");
    FLAG_FOR_SET.set(DAIRY, "dairy"); FLAG_FOR_SET.set(EGG, "egg"); FLAG_FOR_SET.set(GLUTEN, "gluten");
    FLAG_FOR_SET.set(WHEAT, "wheat"); FLAG_FOR_SET.set(PEANUT, "peanut"); FLAG_FOR_SET.set(TREE_NUT, "tree-nut");
    FLAG_FOR_SET.set(SOY, "soy"); FLAG_FOR_SET.set(SESAME, "sesame"); FLAG_FOR_SET.set(MUSTARD, "mustard");
    FLAG_FOR_SET.set(ONION, "onion"); FLAG_FOR_SET.set(GARLIC, "garlic"); FLAG_FOR_SET.set(MUSHROOM, "mushroom");
    FLAG_FOR_SET.set(CORN, "corn"); FLAG_FOR_SET.set(SEED, "seed"); FLAG_FOR_SET.set(LEGUME, "legume");
  }
  const has = (set: Set<string>) => [...ids].some((id) => {
    if (set.has(id)) return true;
    const flag = FLAG_FOR_SET.get(set);
    return Boolean(flag && CUSTOM_FLAGS.get(id)?.[flag] === "contains");
  });
  // Unknown or "not sure" custom ingredients cannot certify free-from tags.
  const custom = r.ingIds.some((id) => {
    if (CATALOGUE.has(id)) return false;
    const flags = CUSTOM_FLAGS.get(id);
    if (!flags) return true;
    return Object.values(flags).includes("not-sure") || Object.keys(flags).length < 10;
  });
  const tags = new Set<string>();

  const meat = has(MEAT), fish = has(FISH), shell = has(SHELLFISH);
  const dairy = has(DAIRY), eggIng = has(EGG);
  const vegetarian = r.diet === "veg" && !meat && !fish && !shell;
  const eggless = !r.egg && !eggIng;
  if (vegetarian) tags.add("vegetarian");
  if (eggless) tags.add("eggless");
  if (vegetarian && eggless && !dairy && !has(ANIMAL_OTHER)) tags.add("vegan");
  if (!meat) tags.add("pescatarian");
  if (r.diet === "nonveg" || meat || fish || shell) tags.add("non-vegetarian");

  if (!dairy) tags.add("dairy-free");
  if (!dairy || [...ids].filter((id) => DAIRY.has(id)).every((id) => LOW_LACTOSE.has(id))) tags.add("lactose-free");
  if (!has(GLUTEN)) tags.add("gluten-free");
  if (!has(WHEAT)) tags.add("wheat-free");
  if (!has(PEANUT)) tags.add("peanut-free");
  if (!has(TREE_NUT)) tags.add("tree-nut-free");
  if (!has(PEANUT) && !has(TREE_NUT)) tags.add("nut-free");
  if (!has(SOY)) tags.add("soy-free");
  if (!has(SESAME)) tags.add("sesame-free");
  if (!has(MUSTARD)) tags.add("mustard-free");
  if (!fish) tags.add("fish-free");
  if (!shell) tags.add("shellfish-free");
  if (!ids.has("celery")) tags.add("celery-free");
  if (!has(CORN)) tags.add("corn-free");
  if (!has(SEED)) tags.add("seed-free");
  if (!has(LEGUME)) tags.add("legume-free");
  if (!has(MUSHROOM)) tags.add("mushroom-free");
  const onion = has(ONION), garlic = has(GARLIC);
  if (!onion && !r.og) tags.add("onion-free");
  if (!garlic && !r.og) tags.add("garlic-free");
  if (!onion && !garlic && !r.og) tags.add("no-onion-garlic");
  if (!has(NIGHTSHADE)) tags.add("nightshade-free");
  if (!has(SULFITE)) tags.add("sulfite-free");
  if (!has(ALCOHOL)) tags.add("alcohol-free");
  if (!has(CAFFEINE)) tags.add("caffeine-free");

  const sugar = has(ADDED_SUGAR);
  if (!sugar) tags.add("sugar-free");
  const refined = has(S("flour","bread-flour","cake-flour","self-raising-flour","rice","basmati-rice","jasmine-rice","sushi-rice","arborio-rice","pasta","macaroni","noodles","ramen-noodles","potato","poha","sabudana"));
  if (!sugar && !refined && !["Desserts","Drinks","Baking","Cookies","Cakes"].includes(r.course)) tags.add("diabetic-friendly");
  const carbHeavy = sugar || has(GRAIN) || has(FLOUR_ANY) || ids.has("potato") || ids.has("sweet-potato") || has(CORN) || has(LEGUME) || has(S("banana","mango","pineapple","dates","raisins","apple","pear","grapes"));
  if (!carbHeavy) tags.add("low-carb");
  if (!carbHeavy && (has(FAT_SOURCE) || meat || fish || eggIng)) tags.add("keto");
  if (has(PROTEIN_MAIN) && ["Main Course","Breakfast","Salads","Soups","Stir-Fry","Snacks","Starters"].includes(r.course)) tags.add("high-protein");
  if (!has(S("butter","ghee","cream","cheese","coconut-milk","canned-coconut-milk","coconut-cream","cream-cheese","mascarpone","paneer","condensed-milk"))) tags.add("low-fat");
  if (["Salads","Soups","Drinks"].includes(r.course) && !sugar && !has(S("butter","ghee","cream","cheese","coconut-milk","mayonnaise"))) tags.add("low-calorie");
  if (!has(GRAIN) && !has(FLOUR_ANY) && !has(LEGUME) && !dairy && !sugar && !has(SOY)) tags.add("paleo");
  if (r.region === "Mediterranean") tags.add("mediterranean");
  // Low-sodium (conservative): no salty/processed ingredients; sweet bakes,
  // drinks, salads and plain cooked dishes qualify, sauces/curries with
  // stock or soy sauce do not.
  const salty = has(S("soy-sauce","stock","cheese","feta","parmesan","olives","capers","pickles","bacon","ham","sausage","pepperoni","salami","prosciutto","chorizo","anchovies","fish-sauce","miso","miso-paste","baking-soda","self-raising-flour"));
  if (!salty && ["Cookies","Cakes","Baking","Drinks","Desserts","Salads","Breakfast"].includes(r.course)) tags.add("low-sodium");
  // Low-FODMAP (conservative): no onion/garlic, legumes, wheat, dairy,
  // mushroom, honey or high-FODMAP fruit/veg.
  const fodmap = onion || garlic || r.og || has(LEGUME) || has(WHEAT) || dairy || has(MUSHROOM)
    || has(S("honey","apple","pear","mango","cauliflower","cabbage","watermelon","cherries","peaches","plums","raisins","dates","cashews","pistachios","asparagus","beetroot","sweet-corn","corn"));
  if (!fodmap) tags.add("low-fodmap");
  // Kid-friendly: mild, familiar formats.
  if (!has(CHILI) && !has(CAFFEINE) && !has(ALCOHOL) && ["Cookies","Snacks"].includes(r.course)) tags.add("kid-friendly");
  // Fasting/vrat: traditional vrat ingredients, vegetarian, no onion-garlic.
  if (vegetarian && !onion && !garlic && !r.og && has(S("sabudana","kuttu-flour","singhara-flour","water-chestnut-flour","makhana","fox-nuts","samak-rice","barnyard-millet"))) tags.add("fasting-vrat");
  if (!has(CHILI)) tags.add("mild");

  if (vegetarian && eggless && !onion && !garlic && !r.og && !has(ROOT) && !has(MUSHROOM) && !ids.has("honey")) tags.add("jain");
  if (vegetarian && !onion && !garlic && !r.og && !has(MUSHROOM) && eggless && !has(CHILI)) tags.add("sattvic");
  if (!has(PORK) && !has(ALCOHOL) && !ids.has("gelatin")) tags.add("halal-friendly");
  if (!has(PORK) && !shell && !(meat && dairy) && !ids.has("gelatin")) tags.add("kosher-friendly");

  // Explicit tags: health/cultural only, and never overriding ingredient facts.
  const DERIVED_ONLY = new Set(DIETARY.filter((d) => d.group === "Diet type" || d.group === "Allergies & free-from").map((d) => d.id));
  for (const t of r.explicitTags ?? []) {
    if (DIETARY_BY_ID.has(t) && !DERIVED_ONLY.has(t) && t !== "jain" && t !== "sattvic" && t !== "halal-friendly" && t !== "kosher-friendly") tags.add(t);
  }
  // Unknown/custom ingredients: free-from claims cannot be verified, so drop
  // the allergy tags rather than risk a false certification.
  if (custom) {
    for (const d of DIETARY) if (d.group === "Allergies & free-from") tags.delete(d.id);
    tags.delete("vegan");
  }
  return [...tags];
}

/* ---- per-ingredient dietary_flags[] (essential schema field) ----
   Derived from the same classification sets as the 49 recipe restrictions,
   so an ingredient flag can never disagree with recipe filtering. A flag
   means "this ingredient is compatible with that restriction". Snake-case
   aliases (egg_free, nut_free, gluten_free, no_onion_garlic, ...) are
   included alongside the canonical restriction ids for API consumers. */
const FLAG_ALIASES: Record<string, string> = {
  eggless: "egg_free",
  "nut-free": "nut_free",
  "gluten-free": "gluten_free",
  "dairy-free": "dairy_free",
  "no-onion-garlic": "no_onion_garlic",
  "mustard-free": "mustard_free",
  "peanut-free": "peanut_free",
  "tree-nut-free": "tree_nut_free",
  "soy-free": "soy_free",
  "sesame-free": "sesame_free",
  "wheat-free": "wheat_free",
  "lactose-free": "lactose_free",
};
const ingredientFlagCache = new Map<string, string[]>();
export function ingredientDietaryFlags(id: string): string[] {
  const cached = ingredientFlagCache.get(id);
  if (cached) return cached;
  const tags = deriveDietary({
    diet: "veg", og: false, egg: false, course: "Other", region: "Global", ingIds: [id],
  });
  const flags = [...new Set([...tags, ...tags.map((t) => FLAG_ALIASES[t]).filter(Boolean) as string[]])];
  ingredientFlagCache.set(id, flags);
  return flags;
}
