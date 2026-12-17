# MatchMyFridge — architecture & deployment

**What should I cook today? Cook from what you have. No more wastage.**

Select ingredients you have and see worldwide recipes ranked by match —
like 7/9 ingredients, 78% match. 49 dietary restrictions together,
including eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free,
no onion-garlic and Jain, with deep eggless baking. Missing ingredients go
to your shopping list, or tick "I have it" and the match updates.
Make-it-yourself components, the Ingredient Encyclopedia and Chef's
Encyclopedia, private/public recipes of your own, and smart recommendations
are built in. Others give recipes; MatchMyFridge answers what should I cook
today, from what you already have, exactly the way you eat.

- **Product name:** MatchMyFridge (locked 17 December 2026)
- **Domain:** MatchMyFridge.com — looked available when checked; **buy right
  before launch** (not bought yet). Sitemap/robots already reference
  `https://matchmyfridge.com`.
- **Code:** GitHub `priyanka747/Recipe-book-web` (repository name unchanged).

One MVC codebase, deployable to web, phone, tablet and iPhone/iPad, and
wrappable for Android/iOS app stores later without rewriting the app.

## MVC structure

```
client/src/
  models/       Recipe, Ingredient, Account, Inventory, ShoppingList types,
                category/cuisine/dish-type constants, catalogue data
                (data/ingredients.ts, data/recipes.ts). Pure TypeScript —
                no React, no network, no platform APIs.
  controllers/  Search (typo-tolerant), ingredient matching + percentage,
                and all filters (source, category, dish type, time,
                dietary, cuisine/region) as pure functions over models.
  views/        React components only: ingredient pills, recipe card,
                filters, recipe detail, create-recipe form, auth screens,
                shopping list, account. Data/actions arrive via props.
  services/     The ONLY platform-specific layer: how the client talks to
                the backend (api.ts) and where the session token is kept.
  App.tsx       Controller composition: wires models + controllers +
                services into views; owns account/inventory/shopping state.
server/src/
  schema.ts     Database models (accounts, sessions, user_recipes with
                public/private visibility, inventory, shopping_items,
                saved_recipes).
  actions.ts    Server controllers: auth (PBKDF2-hashed passwords, hashed
                session tokens), recipe CRUD with visibility enforced in
                the data layer, inventory check-have, shopping list.
```

## Deploying elsewhere

- **Web / PWA**: standard static build output (`client/dist`) plus the
  actions API. Phone-first responsive layout: bottom navigation and large
  touch targets on phones, multi-column recipe grid on tablets/desktops,
  safe-area insets for iPhone notch/home indicator. Add a web app manifest
  + icons at the hosting layer for installable PWA behaviour (iOS Safari
  "Add to Home Screen", Android install prompt); theme colour is declared
  in `client/index.html`.
- **Android / iOS apps**: wrap the same web build with Capacitor
  (`npx cap add android` / `npx cap add ios`, point `webDir` at the build
  output). No model/view/controller changes needed — only `services/api.ts`
  changes to call the deployed API base URL, configured per environment
  (e.g. `VITE_API_BASE_URL`) instead of the same-origin endpoint.
- **Another backend**: reimplement the action contract in `server/src/`
  (signup, signin, signout, getState, saveRecipe, deleteRecipe,
  setInventory, addShopping, updateShopping, toggleSaved) on any stack;
  the client only depends on that contract through `services/api.ts`.

## Configuration

Environment-specific values (API base URL, app name, theme) belong in the
hosting/config layer, never in models, views or controllers.

## 17 December 2026 expansion (v1.1.0-beta)

- **Library: 584 recipes** (233 → +351 new unique dishes; titles/slugs checked,
  ingredient-combination similarity reviewed — no duplicates or renamed
  copies), **671 world ingredients**. Coverage by category: Main Course 139,
  Baking 66, Breakfast 37, Cookies 34, Cakes 34, Soups 34, Salads 34,
  Desserts 34, Drinks 28, Sides 26, Starters 25, Snacks 25, Breads 24,
  Sauces & Dips 23, Stir-Fry 21. Baked dish types: Cookies 34, Cake 34,
  Muffins 18, Loaf 18, Biscuits 17 (Indian/British + American), Energy Bars 12.
  Regions: South Asian 144, North American 120, European 112, East Asian 43,
  Latin American 40, Southeast Asian 31, Global 25, Mediterranean 24,
  African 24, Middle Eastern 21. Vegetarian 461 / non-vegetarian 123 by
  recipe flag. Daily batches of 50+ unique recipes continue on schedule,
  rotating cuisines/categories/baked sections/dietary variants.
- **Dietary system**: 49 grouped restrictions (diet type; allergies/free-from
  incl. vegan, gluten-free, dairy-free, nut-free, mustard-free; health/
  lifestyle; Jain/sattvic/fasting/halal-friendly/kosher-friendly),
  **multi-select — a recipe must satisfy ALL selected**, with active count
  and clear-all. Free-from tags derive from ingredients; halal/kosher are
  ingredients-based, not certified. Settable on created recipes.
- **Documentation**: in-app Help tab (overview, how-to, categories, dietary,
  SEO, MVC, deployment, security, privacy/terms/allergen, beta testers,
  launch checklist, changelog) plus this README.
- **SEO**: title `MatchMyFridge | What Should I Cook Today? Cook From What You Have`;
  meta description `Select ingredients you have and see worldwide recipes ranked
  by match — like 7/9 ingredients, 78% match. 49 dietary restrictions together:
  eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free, no
  onion-garlic and Jain. No more wastage.` Matching OG/Twitter, per-recipe
  titles/descriptions, Recipe JSON-LD, canonical, `public/robots.txt` +
  `public/sitemap.xml` (680 public URLs; regenerate from Help → SEO &
  sitemap as public recipes change; private/account pages noindex, never in
  the sitemap).
- **Security review fixes**: PBKDF2 100k→600k iterations with stored count +
  auto-upgrade, sessions 90→30 days hashed at rest, login/signup/reset/
  feedback/comment/household rate limits, enumeration-safe responses,
  constant-time compare, ownership checks incl. save/rate/comment/household
  by guessed ID, hex-validated colours, JSON-LD escaping, abuse caps,
  copyright attestation required to publish. Remaining: email sending needs
  a configured mail service; CSP/security headers are set at hosting;
  session token in localStorage (httpOnly cookies need backend support);
  admin/tester flags set by operator/admin.
- **Accounts & community**: recovery-code reset, email verification/reset
  token flows, change password (revokes other sessions), data export,
  account deletion, ratings/reviews, comments, follow creators, report/
  moderation with admin triage, feedback/bug reports with screenshots,
  tester onboarding/checklist/survey + tester badge, aggregate analytics,
  admin backup.
- **Cooking**: servings scaler, metric/imperial, substitutes, cooking mode
  with timers, nutrition estimates, photo upload (validated/resized),
  print/share, shopping quantities + share/print, equipment/difficulty/
  spice/budget filters + estimated cost per serving, festival/seasonal/
  kids-lunchbox collections, import from link/text/photo transcription with
  review, voice ingredient input, pantry quantities + expiry + reminders,
  fork/remix with credit + version history, household sharing (invite code,
  owner/member roles), meal planner, collections, barcode with manual
  fallback, offline cache, interface languages, accessibility pass.
- **Plans**: Free/Premium structure in app; no payment taken in beta.
  Parked by decision (not built): custom domain/public deployment setup,
  Google/Apple sign-in, grocery-store ordering, premium payments.
- **Performance**: paginated cards (48/page), cached search index per recipe,
  paginated ingredient pills — stays fast as the library grows daily.
- **Enquiry form**: prominent “Can't find it? Suggest it” in footer and empty
  search results; name/email/type/item/category/details/photo, prefilled when
  signed in, validated + rate limited for guests, admin review with
  new/reviewing/added/declined, duplicate counts, thank-you confirmation.
  Public copy calls it MatchMyFridge.
- **Custom ingredients**: create/edit/delete own ingredients (category,
  subcategory/region, aliases, unit type, allergen flags with not-sure),
  duplicate suggestions, private by default with submit-for-review and admin
  approve/merge/decline; works as pills/inventory/shopping/matching/recipes.
- **Spice Blends / Masalas**: 36 blend sub-recipes (library now **620
  recipes**, catalogue **682 ingredients** incl. 11 added blend ingredients).
  Every blend ingredient links “make it at home” from recipes using it, with
  whole-spice match; users create their own blends as Spice Blends recipes +
  custom ingredients. Included in daily rotation.


## Ingredient encyclopedia

Every catalogue ingredient has an info page (origin, history, growing,
varieties, flavour, nutrition, allergen flags, storage, preparation, uses,
pairings, substitutes, safety, fun facts, recipes using it with % match).
Chillies carry Scoville ranges and a heat meter; flours, cheeses, rice, oils,
sweeteners and leaveners carry specialist facts. Curated entries for major
ingredients live in `client/src/models/encyclopedia.ts`; the rest use honest
category-level guidance that says where details vary by variety. Ingredient
pages are in the sitemap with unique SEO titles.

## 17 December 2026 — copyright, regions, connected recipes, API

- **Library: 911 recipes, 721 ingredients** (620 → +291 unique, original-wording
  recipes). New sections: Pastries 39, Pancakes 34, Microwave Mug Cakes 31,
  Components 43. Gujarati 48, Punjabi 51, South Indian 43 (+ Kerala 11,
  Karnataka/Mangalore/Chettinad/Andhra/Hyderabadi) with cuisine collections.
  Dal Dhokli searchable as dal dhokli / daal dhokli / dal dhokali.
- **Gluten-free + eggless + dairy-free together: 262 recipes** (Cakes 13,
  Cookies 10, Baking/muffins-loaves 14, Pancakes 10, Mug Cakes 6, Pastries 4,
  Breads 7, Mains 50, Snacks 18, Desserts 11, plus more), many flavours,
  coeliac cross-contamination notes, never falsely tagged (derived tags).
- **Copyright check before adding**: rights declaration (original / family /
  adapted-with-permission / public domain / credited remix), required source
  credit, photo-rights attestation, live + server-side near-verbatim scan
  (block ≥85% shared 8-word shingles, warn ≥55%; private credited remix
  warns). Library gate: `bun scripts/check-copyright.ts` (duplicates, unknown
  ingredients, flag mismatches, GF-trio title/tag check, similarity).
- **Own-library decision**: do not scrape, copy or license competitor
  libraries (SuperCook, BigOven, Edamam, Spoonacular, Tarla Dalal, Tasty).
  Grow with original-wording, copyright-checked unique recipes, ≥50 daily.
- **Connected recipes**: `client/src/models/connected.ts` maps component
  ingredients (batters, doughs, pastry sheet, paneer/chenna/khoya, yogurt,
  ghee, coconut milk, pastes, sauces, stock, tortillas, frosting, caramel,
  condensed milk, spice blends) to make-your-own recipes; serving pairings
  (dosa+sambar/chutney, dal dhokli+chaas…) link dishes. Detail shows
  make-your-own vs buy-ready, component match %, missing check-have/shopping,
  rest/fermentation + total time. Creators can link components.
- **Pastry sheet**: own connected recipe + ingredient (flour, butter, salt,
  cold water, optional lemon/vinegar; laminating folds, chilling, 3–4 mm
  sheet ≈25×40 cm, fridge/freezer storage, thawing; eggless, gluten flagged;
  vegan version labelled), linked from every puff/pastry recipe.
- **Serving suggestions**: every recipe (`client/src/models/serving.ts`),
  dietary-safe alternatives, recipe links, check-have/shopping actions,
  creator-written suggestions supported.
- **Chef's Encyclopedia**: 46 technique pages (`client/src/models/techniques.ts`)
  linked from recipe steps; what/why/how, temperatures & timings (blanching
  chart incl. spinach + ice bath), equipment, signs, mistakes/fixes, safety,
  variations, cuisines, related techniques, recipes using it; browsable/
  searchable index, per-technique SEO, sitemap entries.
- **Recommendations**: `client/src/controllers/recommend.ts` scoring over
  pills/inventory, dietary, viewed/saved/cooked/rated, created, favourite
  cuisines/categories/flavours, time, shopping list, pairings, season/time.
  Sections: best matches, almost there, because you liked X, complete the
  meal, try something new, use-it-up. Plain-word reasons, hard dietary rule,
  no others' private recipes, diversity, refresh/not-interested/more-like-this
  per account, guest + cold-start modes, personalisation off + clear history.
- **Developer API (future revenue)**: portable versioned layer
  `server/src/api.ts` (`/api/v1` recipes search/detail, serving suggestions,
  ingredients encyclopedia, dietary, techniques, recommendations; stable
  slugs, pagination, JSON errors) over a generated public snapshot
  (`bun scripts/sync-api-data.ts` after library batches). API key generator:
  shown once, stored hashed + prefix, name, test/live, scopes, expiry,
  optional IP/domain restrictions, rotate/revoke, last used. Plans/quotas:
  Free/Test 1k, Starter 25k, Growth 250k, Enterprise 2M calls/month;
  120/min rate limit, usage metering/logs, 429 over-limit, admin usage view,
  audit log. Private recipes/personal data never exposed. Developer docs page
  with endpoints, examples, auth, errors, terms (display + attribution, no
  bulk copying/scraping), changelog/versioning. Payments parked pre-launch.
- **SEO/sitemap**: `bun scripts/gen-sitemap.ts` regenerates
  `public/sitemap.xml` + robots (1,795 URLs incl. recipes, ingredients,
  techniques, collections, developer API; private excluded).

## 17 December 2026 — renamed to MatchMyFridge (v1.2.0-beta)

- Product name locked: **MatchMyFridge**; domain **MatchMyFridge.com**
  (looked available when checked; buy right before launch — not bought yet).
- Tagline everywhere: "What should I cook today? Cook from what you have.
  No more wastage." Title/meta/SEO, logo/header/footer, documentation/help,
  developer API docs, enquiry and beta-tester text renamed; the word "App"
  removed from the title. Sitemap (1,795 URLs) and robots regenerated on
  `https://matchmyfridge.com`. New API keys use the `mmf_` prefix; existing
  hashed keys keep working. Data-export filenames renamed to
  `matchmyfridge-*.json`.
- GitHub export refreshed and secret-scanned, ready to push to
  `priyanka747/Recipe-book-web` (repository name unchanged).

## 17 December 2026 — 195-country ingredient audit

- Method (internal only): signature ingredients for 193 UN member states +
  Vatican City + Palestine (195), with Taiwan and Kosovo culinary coverage
  noted too, were matched by name and alias against the existing
  721-ingredient catalogue. **438 genuinely unique missing ingredients were
  added; new total 1,159.** Aliases of existing ingredients were not
  re-added as separate ingredients, and no brand names were used. A few
  specific ingredients previously hidden as aliases of generic entries
  (camembert under brie, gorgonzola under blue cheese, emmental under
  gruyère, cod/tilapia under white fish, habanero under scotch bonnet,
  pigeon peas under toor dal, navy beans under white beans, soybeans under
  edamame, foxtail millet under millet, fufu flour under cassava flour)
  now have their own entries, with the generic alias removed.
- On the site nothing is grouped by country: additions sit in the existing
  categories — Produce +130 (297), Pantry +135 (345), Dairy +41 (98),
  Bread +43 (122), Meat & Seafood +42 (90), Spices +18 (106), Herbs +20
  (57), Flours +9 (44) — with subcategory, aliases/other-language names,
  origin/home regions and dietary/allergen flags (folded into the dietary
  derivation sets) and an Ingredient Encyclopedia page each
  (`client/src/data/ingredients-world.ts`).
- Examples by region: Europe — camembert, roquefort, raclette, bryndza,
  oscypek, skyr, matsoni, venison, cod, kippers, lingonberries,
  cloudberries, kohlrabi, celeriac, morels, chanterelles, pretzel, lefse;
  Middle East & Central Asia — beyaz peynir, kaşar, kaymak, ayran, doogh,
  kashk, jameed, qurt, koumiss, shubat, sucuk, pastirma, black lime,
  barberries, mahleb, simit, barbari and sangak breads, tarhana;
  Africa — smen, argan oil, merguez, boerewors, biltong, kiwano, kola nut,
  Bambara groundnuts, dawadawa, ogiri, garri, fufu and yam flours, mealie
  meal, samp, matoke, jute and pumpkin leaves, msemen, baghrir, chakalaka,
  peri-peri sauce; South Asia — chhurpi, ghost pepper, radhuni, shahi
  jeera, black salt, karonda, phalsa, moth beans, horse gram, sattu,
  papadum, kulcha, sheermal, roomali roti, idli podi, mango and lime
  pickles; East & Southeast Asia — katsuobushi, kombu, hijiki, sea grapes,
  matsutake, maitake, pomelo, santol, langsat, cempedak, bilimbi, adzuki
  and black soybeans, doenjang, ssamjang, tamari, ponzu, yuzu kosho,
  umeboshi, natto, yuba, fermented tofu and black beans, XO and shacha
  sauces, sambal terasi, padaek, prahok, bagoong, belacan, ube, petai;
  Latin America — ackee, soursop, cherimoya, açaí, jabuticaba, tamarillo,
  feijoa, golden berry, aji amarillo/panca, rocoto, guajillo, ancho,
  pasilla, serrano, habanero, huitlacoche, hoja santa, chipilín, loroco,
  culantro, chimichurri, sofrito, recado rojo, llajua, cassava bread,
  chipa, pan de yuca, cachapa batter, horchata, chicha morada, mate;
  North America & Oceania — bison-style game via venison/rabbit, crayfish,
  saskatoon and haskap berries, Jerusalem artichoke, fiddleheads, ramps,
  frybread, bannock, macadamia, finger and desert limes, quandong,
  Davidson and Kakadu plums, lilly pilly, riberry, muntries, lemon and
  anise myrtle, Tasmanian pepper, wattleseed, breadfruit.
- Search and pills stay fast: ingredient pills paginate (90, then +120),
  encyclopedia results paginate (60), and filtering is a single linear pass
  over 1,159 entries with name/alias/origin matching.
- Sitemap (2,233 URLs) and robots regenerated on `https://matchmyfridge.com`
  (every new ingredient gets an encyclopedia URL); Developer API snapshot regenerated
  (911 recipes, 1,159 ingredients, 46 techniques). GitHub export refreshed
  and secret-scanned again after this audit.

## 17 December 2026 — 3-tier hierarchy + essential schema fields (v1.4.0-beta)

- **3-tier category hierarchy** (`client/src/models/hierarchy.ts`): Tier 1
  Macro Department > Tier 2 Functional Group > Tier 3 Canonical Ingredient,
  organised by how a cook shops/stores ingredients. All 1,159 ingredients
  mapped, **0 unmapped**. Counts per department: Produce 337; Grains,
  Legumes & Pasta 263; Spices, Herbs & Seasonings 125; Proteins 102;
  Dairy & Alternatives 87; Condiments & Sauces 86; Baking & Sweeteners 53;
  Nuts & Seeds 40; Canned, Jarred & Frozen 36; Oils, Fats & Vinegars 30.
  58 functional groups (Leafy Greens, Root Veg, Aromatics, Citrus, Berries,
  Tropical Fruit, Fresh Herbs, Rice & Grains, Dried Beans & Lentils, Pasta &
  Noodles, Flours, Breads & Tortillas, Doughs & Wrappers, Poultry, Red Meat,
  Cured Meats & Sausages, Seafood, Eggs, Tofu & Plant Proteins, Milk &
  Cream, Cheeses, Yogurt & Cultured, Plant Milks, Whole/Ground Spices,
  Dried Herbs, Spice Blends, Salts, Cooking Oils, Solid Fats & Butter —
  butter/ghee live here, dietary flags unchanged — Vinegars, Pastes &
  Purees, Fermented & Soy, Table Condiments, Sauces & Marinades, Sugars &
  Syrups, Leaveners, Chocolate & Cocoa, Extracts & Flavourings, Tea,
  Coffee & Drinks, Tree Nuts, Seeds, Nut Butters, Dried Fruit, Canned
  Tomatoes & Veg, Canned Beans & Legumes, Canned Seafood, Pickles &
  Fermented, Broths & Stocks, …).
- **UI**: department chips + functional-group sub-filter on the ingredient
  picker (pills grouped accordingly), department/group filters and a
  hierarchy breadcrumb in the Ingredient Encyclopedia, shopping list grouped
  by department, custom-ingredient creation uses department → group.
  Old category search aliases (pantry/dairy/produce/spices/flours/herbs/
  bread/meat) preserved in ingredient search.
- **Essential schema fields** on every canonical ingredient:
  `canonical_name` + `synonyms[]` (617 ingredients carry synonyms;
  cilantro↔coriander leaves, garbanzo↔chickpeas, aubergine↔eggplant,
  maida↔all-purpose flour resolve to one ID); `pantry_staple_tier`
  (Tier 0 assumed/free 6 catalogue entries — salt, black pepper, basic
  cooking oil, rock/black salt, plus water conceptually; Tier 1 common
  staples 180; Tier 2 core 973); `dietary_flags[]` derived from the same
  classification sets as the 49 restrictions (vegetarian, vegan, egg_free,
  nut_free, gluten_free, no_onion_garlic, …); `substitution_group_id`
  (46 groups covering 487 ingredients — butter/ghee, citrus juice, milks,
  creams, yogurts, melting/brined/soft/blue cheeses, sugars, flours, rice,
  lentils, beans, tofu proteins, eggs, poultry, red meat, white/oily fish,
  shellfish, cooking oils, vinegars, soy sauces, hot sauces, tomato base,
  onion family, fresh herbs, leafy greens, root veg, mushrooms, fresh/
  dried chillies, chilli powders, tree nuts, seeds, nut butters,
  flatbreads, pasta/noodles, berries, tropical fruit, stocks, fermented
  pastes, pickles); `default_unit_type` (weight 626, count 430, volume
  103) used for quantities and shopping-list merging by canonical ID.
- **Weighted matching** (`matchOf`): Tier 0 assumed and shown as assumed,
  never missing; Tier 1 counted at half weight and labelled "staple";
  Tier 2 full weight. Fraction stays plain (7/9), percentage is the
  weighted figure, explained in the picker, recipe cards and recipe page.
  Swap offers ("100% match with 1 swap — ghee for butter") only use
  ingredients already in the have-list and never violate selected dietary
  restrictions (a vegan selection blocks a ghee swap); accepting a swap
  marks the substitute as have-it and removes the missing item from the
  shopping list.
- **SQL**: migration `0008` adds canonical_name, synonyms, tier1, tier2,
  pantry_staple_tier, dietary_flags, substitution_group_id and
  default_unit_type to `custom_ingredients`; the save action derives
  canonical name/synonyms/dietary flags (not-sure never certifies) and
  getState returns them. Catalogue ingredients carry the same fields in
  code and in the Developer API snapshot (`tier1/tier2/tier3`,
  `canonical_name`, `synonyms`, `pantry_staple_tier`, `dietary_flags`,
  `substitution_group_id`, `default_unit_type`).
- Documentation and GitHub export updated and secret-scanned again.
