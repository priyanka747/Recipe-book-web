// MODEL layer: Ingredient Encyclopedia facts. Curated entries for major
// ingredients; category-level guidance for the rest, honestly labelled where
// details vary by variety. No medical claims.
import type { Ingredient } from "./recipe";
import { SUBSTITUTES } from "./kitchen";
import { WORLD_INFO } from "../data/ingredients-world";

export interface IngredientInfo {
  origin: string;
  history: string;
  grows: string;
  conditions: string;
  varieties: string;
  flavour: string;
  texture: string;
  nutrition: string;
  health: string;
  select: string;
  storage: string;
  preparation: string;
  uses: string;
  pairings: string;
  safety: string;
  funFact: string;
  specialist?: { label: string; value: string }[];
  heat?: { scoville: string; level: number; note: string }; // level 0-10
}

const CHILLI = (
  origin: string, scoville: string, level: number, flavour: string, uses: string, freshDried: string,
): Partial<IngredientInfo> => ({
  origin,
  history: "Chillies were domesticated in the Americas thousands of years ago and spread worldwide after the 1500s via Portuguese and Spanish trade routes; India, Thailand, China and Hungary adopted them so deeply they now feel native.",
  grows: "Grown across warm regions worldwide — India, China, Thailand, Mexico, Indonesia and Türkiye are among the largest producers. Exact origin varies by variety.",
  conditions: "Warm, frost-free weather, full sun and well-drained soil; plants fruit through the warm season and are killed by frost.",
  flavour,
  texture: freshDried,
  nutrition: "Very low in calories; fresh chillies provide vitamin C and vitamin A (beta-carotene), more when fully ripe and red.",
  health: "Capsaicin creates the heat sensation. Chillies are a flavouring, not a medicine — enjoy in amounts you tolerate.",
  select: "Firm, glossy skin with no soft spots or mould; dried chillies should be pliable and deeply coloured, not dusty or faded.",
  storage: "Fresh: fridge crisper up to 1–2 weeks, or freeze whole. Dried: airtight jar away from light, best within 6–12 months.",
  preparation: "Wash, remove stalk; seeds and white membrane carry most heat — remove them for milder dishes. Wear gloves for hot varieties and never touch your eyes.",
  uses,
  pairings: "Lime, coconut, tomato, garlic, coriander, yogurt and cooling dairy.",
  safety: "To reduce heat in a dish: add dairy (yogurt, cream, milk), coconut milk, sugar, acid (lime/vinegar) or more of the base ingredients. Water spreads capsaicin; milk or yogurt calms a burning mouth better.",
  funFact: "Heat is measured in Scoville Heat Units (SHU). Birds don't feel capsaicin heat, which is how wild chillies spread their seeds.",
  heat: { scoville, level, note: "Heat varies by variety, ripeness and growing conditions — ranges are typical, not exact for every pod." },
});

/** Curated facts for major ingredients. */
const CURATED: Record<string, Partial<IngredientInfo>> = {
  "green-chili": CHILLI("India (widely grown across South and Southeast Asia)", "roughly 5,000–50,000 SHU depending on variety", 4, "Bright, grassy, sharp heat; unripe fruit flavour.", "Indian curries, chutneys, stir-fries, pickles; slit and tempered in oil or finely chopped.", "Fresh: crisp and juicy. Dried green chillies are less common; most are used fresh or pickled."),
  "jalapeno": CHILLI("Mexico (Veracruz region)", "2,500–8,000 SHU", 3, "Green, vegetal, medium heat; ripe red ones are sweeter.", "Salsas, nachos, pickling, poppers, Tex-Mex cooking.", "Fresh: thick-walled and crisp. Dried/smoked ripe jalapeños become chipotles."),
  "scotch-bonnet": CHILLI("Caribbean (Jamaica and neighbouring islands)", "100,000–350,000 SHU", 8, "Fruity, almost apricot-like aroma with fierce heat.", "Jerk marinades, Caribbean curries, hot sauces; a little goes a very long way.", "Fresh: small, lantern-shaped, thin-walled. Often used whole in pots and removed before serving."),
  "dried-red-chili": CHILLI("India and China are major producers; varieties worldwide", "roughly 5,000–100,000 SHU depending on variety", 5, "Smoky, concentrated heat; toasting deepens flavour.", "Tempering (tadka), chilli oils, Sichuan and Indian cooking, spice blends.", "Dried: leathery pods; soak in hot water to soften for pastes, or toast and grind."),
  "kashmiri-chili": CHILLI("Kashmir region (grown across India)", "1,000–2,000 SHU (mild)", 2, "Deep red colour with gentle warmth and fruity notes — prized for colour over heat.", "Tandoori marinades, butter chicken, rogan josh, any dish wanting red colour without much heat.", "Usually sold as a fine, vivid red powder; whole dried pods also available."),
  "gochugaru": CHILLI("Korea", "1,500–10,000 SHU (mild to medium)", 3, "Sweet, smoky, fruity Korean chilli flakes.", "Kimchi, gochujang, Korean soups and marinades.", "Dried flakes, coarse or fine; sun-dried types are prized for kimchi."),
  "chili-flakes": CHILLI("Varieties worldwide; commonly Turkish, Italian and Indian types", "roughly 5,000–30,000 SHU depending on blend", 4, "Direct, toasty heat.", "Pizza, pasta, chilli oil, finishing sprinkle.", "Dried crushed chillies, often with seeds."),
  "chili-powder": CHILLI("Blend styles vary by country (Indian, Tex-Mex, Korean)", "roughly 1,000–30,000 SHU depending on blend", 4, "Earthy heat; Tex-Mex blends add cumin, oregano and garlic.", "Curries, taco seasoning, rubs and marinades. Check whether yours is pure chilli or a blend.", "Ground dried chillies; colour fades with age and light."),
  "turmeric": {
    origin: "South Asia (India is the largest producer).",
    history: "Used in Ayurvedic tradition and Indian cooking for thousands of years; also a historic dye.",
    flavour: "Earthy, warm, slightly bitter and peppery; fresh root is brighter and gingery.",
    nutrition: "Contains curcumin, the compound behind its colour. Small culinary amounts are a flavouring, not a treatment.",
    storage: "Fresh root: fridge 2–3 weeks or freeze. Powder: airtight, dark, best within a year.",
    funFact: "Turmeric stains almost everything yellow — including, temporarily, skin and chopping boards.",
    specialist: [{ label: "Colour compound", value: "Curcumin" }, { label: "Fresh vs powder", value: "About 1 tbsp grated fresh ≈ 1 tsp powder (approximate)" }],
  },
  "turmeric-powder": {
    origin: "South Asia (India is the largest producer).",
    flavour: "Earthy, warm, slightly bitter; blooming in hot oil or ghee rounds it out.",
    storage: "Airtight jar away from light; best within a year — faded powder is weak powder.",
    funFact: "A pinch of black pepper is traditionally paired with turmeric in Indian cooking.",
  },
  "cumin": {
    origin: "Eastern Mediterranean to South Asia; now grown widely, India and Türkiye among major producers.",
    flavour: "Warm, earthy, nutty; toasting whole seeds makes them fragrant and sweet.",
    uses: "Curries, dals, Mexican and Middle Eastern dishes, tempering, spice blends like garam masala and taco seasoning.",
    funFact: "Cumin seeds were found in ancient Egyptian tombs and were a taxed spice in medieval Europe.",
  },
  "cardamom-pods": {
    origin: "Western Ghats of India; Guatemala is now the largest producer.",
    flavour: "Intensely aromatic — eucalyptus, citrus and warm spice. Green cardamom is sweet; black cardamom is smoky.",
    storage: "Whole pods keep aroma far longer than ground; grind seeds fresh.",
    funFact: "Cardamom is one of the world's most expensive spices by weight, after saffron and vanilla.",
  },
  "saffron": {
    origin: "Iran produces most of the world's saffron; also Kashmir, Spain and Afghanistan.",
    flavour: "Honeyed, hay-like, slightly bitter; a few strands colour a whole pot golden.",
    preparation: "Steep strands in warm water or milk 15–30 minutes before adding.",
    funFact: "Each crocus flower gives just three stigmas — it takes roughly 150 flowers for one gram.",
    specialist: [{ label: "Use", value: "A pinch (10–20 strands) per dish is usually enough" }],
  },
  "paneer": {
    origin: "Indian subcontinent.",
    flavour: "Mild, milky, faintly sweet; absorbs surrounding spices.",
    texture: "Firm, squeaky fresh cheese that holds its shape when fried or grilled — it does not melt.",
    nutrition: "Good source of protein and calcium; fat content varies by milk used.",
    storage: "Fridge in water (changed daily) up to a week, or freeze cubed for a month.",
    specialist: [{ label: "Milk", value: "Cow or buffalo milk, acid-set (lemon/vinegar)" }, { label: "Ageing", value: "None — fresh cheese" }],
  },
  "mozzarella": {
    origin: "Italy (Campania); traditionally buffalo milk, widely made from cow's milk today.",
    flavour: "Milky, delicate, lightly tangy.",
    texture: "Soft and stretchy when melted; fresh balls are moist, low-moisture blocks grate and brown better.",
    specialist: [{ label: "Milk", value: "Buffalo (traditional) or cow" }, { label: "Ageing", value: "Fresh to a few weeks (low-moisture)" }],
  },
  "parmesan": {
    origin: "Parma/Reggio Emilia, Italy (Parmigiano Reggiano is protected-origin).",
    flavour: "Savoury, nutty, crystalline umami.",
    specialist: [{ label: "Milk", value: "Cow" }, { label: "Ageing", value: "Minimum 12 months; often 24–36" }],
    storage: "Wrapped in the fridge for weeks; freeze grated for months. Rinds flavour soups.",
  },
  "feta": {
    origin: "Greece.",
    flavour: "Salty, tangy, sharp.",
    specialist: [{ label: "Milk", value: "Sheep, often with some goat (Greek PDO)" }, { label: "Ageing", value: "Brined at least 2 months" }],
    storage: "Keep submerged in brine in the fridge.",
  },
  "cheddar": {
    origin: "Somerset, England.",
    flavour: "From mild and buttery to sharp and crystalline as it ages.",
    specialist: [{ label: "Milk", value: "Cow" }, { label: "Ageing", value: "Months to several years" }],
  },
  "flour": {
    origin: "Wheat was domesticated in the Fertile Crescent; flour milling is global.",
    specialist: [{ label: "Protein", value: "Roughly 9–11% (all-purpose/plain)" }, { label: "Gluten strength", value: "Medium — cakes, cookies, quick breads" }],
    storage: "Airtight, cool and dry; best within 6–8 months. Freeze to deter pantry pests.",
  },
  "bread-flour": {
    specialist: [{ label: "Protein", value: "Roughly 12–14%" }, { label: "Gluten strength", value: "Strong — breads, pizza, chewy bakes" }],
    flavour: "Neutral; strength comes from gluten development, not flavour.",
  },
  "cake-flour": {
    specialist: [{ label: "Protein", value: "Roughly 7–9%" }, { label: "Gluten strength", value: "Weak — tender cakes and sponges" }],
  },
  "whole-wheat-flour": {
    specialist: [{ label: "Protein", value: "Roughly 13–14%, with bran and germ" }, { label: "Gluten strength", value: "Strong but bran cuts gluten strands — denser crumb" }],
    nutrition: "More fibre than white flour; germ oils mean it stales faster — store cool.",
  },
  "rice": {
    origin: "Domesticated in Asia (Yangtze region); grown on every continent except Antarctica.",
    specialist: [{ label: "Grain/starch", value: "Varies: long-grain = fluffy, short-grain = sticky" }],
    storage: "Airtight and dry, a year or more for white rice; brown rice stales faster.",
  },
  "basmati-rice": {
    origin: "Himalayan foothills (India/Pakistan); protected-origin in those regions.",
    flavour: "Naturally fragrant — nutty, popcorn-like aroma.",
    specialist: [{ label: "Grain", value: "Extra-long; elongates rather than swells" }, { label: "Starch", value: "Lower amylose surface starch — grains stay separate" }],
    preparation: "Rinse until water runs clearer; soak 20–30 minutes for longest grains.",
  },
  "olive-oil": {
    origin: "Mediterranean basin; Spain, Italy, Greece and Türkiye are major producers.",
    specialist: [{ label: "Smoke point", value: "Extra virgin roughly 190–210°C (varies); refined higher" }],
    flavour: "Extra virgin: grassy, peppery, fruity. Refined: neutral.",
    storage: "Dark bottle, cool cupboard, away from the stove; use within a year of opening.",
  },
  "coconut-oil": {
    specialist: [{ label: "Smoke point", value: "Virgin roughly 175°C; refined roughly 205°C" }],
    flavour: "Virgin: clearly coconut. Refined: neutral.",
    funFact: "Coconut oil is solid below about 24°C and liquid above it — a built-in room thermometer.",
  },
  "mustard-oil": {
    origin: "South Asia (Bengal especially).",
    flavour: "Pungent, horseradish-like; heating to smoking point mellows it.",
    safety: "Sold as massage oil in some countries due to erucic acid rules; in South Asia it is a traditional cooking oil. Follow your local food guidance.",
    specialist: [{ label: "Smoke point", value: "Roughly 250°C" }],
  },
  "ghee": {
    origin: "Indian subcontinent.",
    flavour: "Nutty, caramelised butter without milk solids.",
    specialist: [{ label: "Smoke point", value: "Roughly 250°C" }, { label: "Lactose", value: "Trace only — most is removed with milk solids" }],
    storage: "Shelf-stable for months in a sealed jar; keep water and crumbs out.",
  },
  "sugar": {
    specialist: [{ label: "Sweetness", value: "Reference sweetness = 1.0 (sucrose)" }],
    origin: "Sugarcane from New Guinea/South Asia; sugar beet from Europe.",
    storage: "Airtight and dry; sugar itself keeps indefinitely if kept dry.",
  },
  "honey": {
    specialist: [{ label: "Sweetness", value: "Roughly 1.0–1.3× sugar by weight (varies)" }],
    safety: "Never give honey to babies under 12 months (botulism risk).",
    funFact: "Sealed honey found in ancient Egyptian tombs was still edible — it almost never spoils.",
  },
  "baking-powder": {
    specialist: [{ label: "Leavening strength", value: "Double-acting: rises when wet and again when heated; about 1 tsp per 120 g flour (typical)" }],
    storage: "Dry and sealed; test with hot water — it should fizz vigorously. Replace after ~6–12 months open.",
  },
  "baking-soda": {
    specialist: [{ label: "Leavening strength", value: "About 4× baking powder; needs an acid (yogurt, lemon, vinegar) to work" }],
    safety: "Too much tastes soapy and metallic — measure carefully.",
  },
  "tomato": {
    origin: "Western South America; domesticated in Mexico.",
    flavour: "Sweet-acid balance varies hugely by variety and ripeness.",
    nutrition: "Source of vitamin C and lycopene, more available when cooked with a little fat.",
    storage: "Room temperature for flavour; fridge only once very ripe or cut.",
    funFact: "Tomatoes are botanically a fruit (a berry), legally a vegetable in the US since an 1893 court case.",
  },
  "onion": {
    origin: "Central Asia; cultivated for thousands of years.",
    flavour: "Raw: sharp and sulfurous. Slow-cooked: sweet and jammy as sugars caramelise.",
    safety: "The gas released when cutting (syn-propanethial-S-oxide) makes eyes water — chill onions or cut near running water.",
    storage: "Cool, dark, ventilated; keep away from potatoes.",
  },
  "garlic": {
    origin: "Central Asia.",
    flavour: "Raw: hot and pungent. Roasted: sweet and mellow. Burnt: bitter — add late in stir-fries.",
    nutrition: "Contains allicin, formed when cloves are crushed and left a few minutes.",
    storage: "Whole bulbs at room temperature with airflow; peeled cloves in the fridge briefly.",
  },
  "ginger": {
    origin: "Southeast Asia / southern China.",
    flavour: "Warm, citrusy heat; young ginger is milder and juicier.",
    storage: "Fridge wrapped, or freeze whole and grate from frozen.",
  },
  "potato": {
    origin: "Andes of Peru/Bolivia; thousands of native varieties.",
    specialist: [{ label: "Starch", value: "Floury types mash fluffy; waxy types hold shape in salads/curries" }],
    safety: "Green skin and sprouts contain solanine — cut away generously or discard heavily greened potatoes.",
    storage: "Cool, dark, ventilated; not in the fridge (starch turns to sugar).",
  },
  "chickpeas": {
    origin: "Fertile Crescent; a staple across South Asia, the Middle East and Mediterranean.",
    nutrition: "Fibre, plant protein, folate and iron.",
    preparation: "Dried: soak 8–12 hours, cook until tender (45–90 min). Canned: rinse and use.",
    funFact: "The liquid from canned chickpeas (aquafaba) whips like egg white for vegan meringue.",
  },
  "tofu": {
    origin: "China, over 2,000 years ago.",
    flavour: "Mild and beany; takes on marinades and sauces.",
    texture: "Silken (custardy) to extra-firm (meaty); press firm tofu to improve browning.",
    nutrition: "Complete plant protein; calcium-set tofu is a useful calcium source.",
  },
  "eggs": {
    nutrition: "Complete protein; yolk carries most vitamins (A, D, B12, choline).",
    storage: "Fridge, pointy end down; use the float test only as a rough guide — when in doubt, crack into a separate bowl.",
    safety: "Cook until whites and yolks are firm for young children, pregnant people and anyone immunocompromised, unless eggs are pasteurised/lion-marked per local guidance.",
  },
  "milk": {
    nutrition: "Protein, calcium, B12 and (where fortified) vitamin D.",
    storage: "Fridge at or below 4°C; keep in the main body, not the door.",
  },
  "yogurt": {
    origin: "Central Asia / Middle East; cultured milk traditions are worldwide.",
    flavour: "Tangy from lactic acid bacteria; Greek-style is strained and thicker.",
    nutrition: "Protein and calcium; live cultures vary by brand — check the label.",
  },
  "lemon": {
    origin: "Probably northern India/Myanmar/China; spread via Persia and the Mediterranean.",
    flavour: "Bright acid; zest carries aromatic oils without extra sourness.",
    funFact: "A lemon at room temperature, rolled firmly, gives noticeably more juice.",
  },
  "avocado": {
    origin: "Mexico/Central America.",
    texture: "Buttery when ripe; ripens after picking, never on the tree.",
    nutrition: "Monounsaturated fats, fibre, potassium and folate.",
    select: "Gentle pressure yields slightly; check under the stem cap for green, not brown.",
  },
  "spinach": {
    origin: "Persia (modern Iran).",
    nutrition: "Folate, vitamin K, vitamin A and some iron (better absorbed with vitamin C).",
    preparation: "Wilts to a fraction of its volume — a big bag cooks down to a cup.",
  },
  "mushrooms": {
    safety: "Only ever eat mushrooms positively identified by an expert or bought as food — wild lookalikes can be deadly.",
    flavour: "Savoury umami; browning in a dry-ish hot pan deepens it. Don't crowd the pan.",
  },
  "banana": {
    origin: "Southeast Asia.",
    funFact: "Bananas are berries botanically, and the plant is a giant herb, not a tree.",
    storage: "Room temperature; refrigerate only to hold ripe bananas (skin blackens, flesh fine).",
  },
  "mango": {
    origin: "South Asia (India/Myanmar); India's national fruit.",
    varieties: "Alphonso (rich, saffron-fleshed), Kesar, Ataulfo/Champagne (honeyed), Tommy Atkins (firm, fibrous) among hundreds.",
    select: "Fragrance at the stem end matters more than colour; slight give when ripe.",
  },
  "coconut": {
    origin: "Indo-Pacific tropics.",
    nutrition: "Rich in saturated fat and fibre; coconut water is a light, potassium-containing drink.",
    safety: "Coconut counts as a tree nut for some allergy labelling — check local guidance if nut-allergic.",
  },
  "peanuts": {
    origin: "South America.",
    safety: "Peanut is a legume, not a tree nut — but a major allergen. Always label clearly.",
    funFact: "Peanuts flower above ground, then push their pods underground to ripen.",
  },
  "almonds": {
    origin: "Middle East/Central Asia; California grows most of the world's supply today.",
    nutrition: "Vitamin E, magnesium, fibre and plant protein.",
    safety: "Tree-nut allergen. Bitter almonds are not a food ingredient.",
  },
  "cashews": {
    origin: "Brazil; Vietnam and India process much of the crop.",
    funFact: "The cashew 'nut' hangs below a cashew apple fruit, and its shell contains a caustic oil removed during processing.",
  },
  "sesame-seeds": {
    origin: "Africa and India; one of the oldest oilseed crops.",
    safety: "Sesame is a major allergen in many countries' labelling laws.",
    flavour: "Nutty, especially toasted; tahini is ground sesame paste.",
  },
  "soy-sauce": {
    origin: "China (jiangyou), refined in Japan as shoyu.",
    flavour: "Salty umami; light soy is saltier, dark soy is sweeter and for colour.",
    safety: "Usually brewed with wheat — not gluten-free unless labelled tamari/gluten-free. High in sodium.",
  },
  "tamarind": {
    origin: "Tropical Africa; long naturalised across South and Southeast Asia.",
    flavour: "Sweet-sour, fruity tang — the backbone of sambar, pad thai and chaat chutneys.",
    preparation: "Soak pulp in hot water, squeeze and strain; concentrate is stronger — use less.",
  },
  "kokum": {
    origin: "Western Ghats coast of India (Goa, Maharashtra, Karnataka).",
    flavour: "Deep purple, sour-fruity; colours sol kadhi pink.",
    uses: "Sol kadhi, Goan fish curries, cooling drinks.",
  },
  "asafoetida": {
    origin: "Iran/Afghanistan (hing resin).",
    flavour: "Raw: intensely sulfurous. Bloomed in hot ghee/oil: savoury onion-garlic depth — a Jain and no-onion-garlic staple.",
    safety: "Use a pinch only; compounded hing often contains wheat flour — check if gluten-free matters.",
  },
  "mustard-seeds": {
    origin: "Mediterranean and South Asia.",
    flavour: "Black/brown seeds: hot and nutty when crackled in oil. Yellow seeds: milder, for pickling and Western mustard.",
    safety: "Mustard is a major allergen in many labelling laws.",
  },
  "fenugreek-seeds": {
    flavour: "Maple-like aroma, bitter edge; a little goes far in tadka and pickles.",
    funFact: "Fenugreek is why some curries — and maple-flavoured syrups — smell faintly of maple.",
  },
  "bay-leaves": {
    flavour: "Indian bay (tej patta) is cinnamon-clove-like; Mediterranean bay is herbal and eucalyptus-like. They are different plants.",
    safety: "Remove whole leaves before serving — they stay stiff and sharp.",
  },
  "curry-leaves": {
    origin: "Indian subcontinent.",
    flavour: "Citrusy, nutty, unmistakable when crackled in hot oil; no relation to curry powder.",
    storage: "Fridge wrapped in paper for a week, or freeze — dried leaves lose most aroma.",
  },
  "kasuri-methi": {
    flavour: "Dried fenugreek leaves: bittersweet, maple-herbal finish for butter chicken and dals.",
    preparation: "Crush between palms over the finished dish to release aroma.",
  },
  "amchur": {
    flavour: "Dried green mango powder: sharp, fruity sourness without liquid.",
    uses: "Chaat masala, samosa filling, dry curries.",
  },
  "jaggery": {
    origin: "South Asia.",
    flavour: "Unrefined cane/palm sugar: caramel, molasses depth.",
    specialist: [{ label: "Sweetness", value: "Similar to sugar; grate or melt, it varies in moisture" }],
  },
  "quinoa": {
    origin: "Andes (Peru/Bolivia).",
    nutrition: "Complete plant protein and fibre — unusual for a grain-like seed.",
    preparation: "Rinse well to remove bitter saponin coating; cook 1 part quinoa to 1.5 parts water.",
  },
  "oats": {
    specialist: [{ label: "Gluten", value: "Naturally gluten-free but often cross-contaminated — buy certified GF if needed" }],
    nutrition: "Beta-glucan soluble fibre; filling and slow-release.",
  },
  "salmon": {
    nutrition: "Oily fish: omega-3 fats, protein, vitamin D.",
    safety: "Cook to 63°C/145°F or until opaque and flaking; buy sushi-grade only from trusted sources for raw use.",
  },
  "chicken": {
    safety: "Cook to 74°C/165°F throughout; never wash raw chicken (spreads bacteria); chill leftovers within 2 hours.",
    storage: "Fridge 1–2 days raw; freeze for longer.",
  },
};

function categoryDefaults(ing: Ingredient): IngredientInfo {
  const cat = ing.cat;
  const sub = ing.sub;
  const base: IngredientInfo = {
    origin: `Associated with ${ing.region} cooking traditions. Exact origin varies by variety — this entry describes the ingredient generally.`,
    history: `A long-standing ${sub.toLowerCase()} ingredient in ${ing.region} kitchens; cultivation and trade spread it widely over centuries.`,
    grows: `Produced in suitable climates worldwide today; ${ing.region} remains a key region for this ingredient.`,
    conditions: "Conditions vary by variety and producer — see specialist notes where given.",
    varieties: "Multiple varieties exist; flavour, size and keeping quality vary between them.",
    flavour: "See recipe usage and specialist notes; flavour varies by variety, ripeness and preparation.",
    texture: "Varies by variety and cooking method.",
    nutrition: "Nutritional profile varies by variety and preparation; see packaging or a nutrition database for exact values.",
    health: "Part of a varied diet. This page gives general food information, not medical advice.",
    select: "Choose fresh, undamaged items with good colour and aroma for the type; avoid mould, off smells or sliminess.",
    storage: "Store as directed on packaging; generally cool, dry and airtight for dry goods, refrigerated for fresh items.",
    preparation: "Wash fresh produce; prepare according to the recipe.",
    uses: `Used across ${ing.region} and fusion cooking; see recipes below.`,
    pairings: "See recipes below for classic pairings.",
    safety: "Check allergen flags below and packaging labels; when in doubt for allergies, don't serve it.",
    funFact: `${ing.name} sits in the ${cat} category (${sub}) of the MatchMyFridge catalogue.`,
  };
  if (cat === "Produce") {
    base.conditions = "Seasonal in temperate climates; availability and flavour peak in its local season, though imports extend the season.";
    base.storage = "Most fresh produce keeps best refrigerated in the crisper, unwashed until use; tropical fruit ripens at room temperature.";
    base.nutrition = "Fresh produce generally provides fibre, water, vitamin C and potassium in varying amounts.";
  }
  if (cat === "Spices" || cat === "Herbs") {
    base.storage = "Airtight, dark and away from stove heat. Whole spices keep a year or more; ground spices and dried herbs are best within 6–12 months.";
    base.flavour = "Aroma fades with age and light — if it smells faint in the jar, it will taste faint in the dish.";
    base.preparation = "Whole spices: toast briefly in a dry pan or bloom in hot oil. Ground: add with liquids or near the end to avoid scorching.";
  }
  if (cat === "Dairy") {
    base.storage = "Keep refrigerated at or below 4°C and use by the date on packaging.";
    base.safety = "Contains milk (allergen) unless labelled otherwise. Keep chilled and don't leave out over 2 hours.";
    base.nutrition = "Dairy generally provides protein and calcium; fat and salt vary widely by type.";
  }
  if (cat === "Flours") {
    base.storage = "Airtight, cool and dry; wholegrain and nut flours stale faster — refrigerate or freeze.";
    base.safety = "Raw flour is not ready-to-eat — bake/cook thoroughly. Wheat flours contain gluten.";
  }
  if (cat === "Bread") {
    base.storage = "Room temperature in a bag for 2–3 days, or freeze sliced; avoid the fridge, which stales bread faster.";
    base.safety = "Most breads contain gluten (wheat); enriched breads may contain milk, egg and sesame — check labels.";
  }
  if (cat === "Meat & Seafood") {
    base.storage = "Fridge at or below 4°C, use within 1–2 days (seafood same day where possible), or freeze.",
    base.safety = "Cook thoroughly to safe internal temperatures, avoid cross-contamination, and chill leftovers within 2 hours.";
    base.nutrition = "Provides protein and B12; fat, omega-3 and sodium vary by cut and species.";
  }
  if (cat === "Pantry") {
    base.storage = "Cool, dark, dry and airtight; rotate stock and check dates on oils, nuts and seeds, which go rancid.";
  }
  return base;
}

export function ingredientInfo(ing: Ingredient): IngredientInfo {
  return { ...categoryDefaults(ing), ...(WORLD_INFO[ing.id] ?? {}), ...(CURATED[ing.id] ?? {}) };
}

export function substituteFor(id: string): string | undefined {
  return SUBSTITUTES[id];
}
