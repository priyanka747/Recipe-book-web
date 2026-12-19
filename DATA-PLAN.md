# Data Plan

## Context provenance
- `Sign in ssignup / Real sign-in, recipes saved to account` (verbatim request; chosen over device-only sign-in in parent conversation)
- Full spec handed off: veg/non-veg + no onion-garlic filters, warm cream/tomato red/basil green, ingredient pills with fraction+percentage match (7/9 = 78%), world ingredient list by category (Pantry, Dairy, Produce, Spices, Flours, Herbs, Bread + Meat & Seafood), worldwide recipes by course (Starters, Main Course, Stir-Fry, Baking, Drinks, Desserts, breakfast, soups, salads, snacks, sides), typo-tolerant search ("eggless vanilla cake" must find it), per-missing-ingredient "I have it" (→inventory, match updates, removed from shopping list) and "Add to shopping list" plus add-all-missing, Create Recipe saved to account, editable/deletable by owner.
- Later addition: created recipes get Public/Private visibility (default Private, switchable on edit); public ones discoverable/searchable by everyone with creator shown and full match/check-have/shopping flows; private ones owner-only including search/matching; enforced in data layer.
- Existing user spaces reused as source data (read-only): `~/workspace/ts-spaces/recipe-book/index.html` (390 ingredients with ids/aliases/subcategories/regions; 34 fully-written recipes with quantities/steps) and `~/workspace/ts-spaces/story-book/index.html` (641-ingredient world catalogue by the user's categories). Probed with python3 regex counts: recipe-book ING=390 across Pantry 110/Produce 90/Spices 50/Protein 34/Bread 34/Dairy 26/Herbs 23/Flours 23; RECIPES=34 (Main 21, Stir-Fry 4, Breakfast 4, Salads 2, Sides/Snacks/Starters 1 each; no Baking/Desserts/Drinks/Soups yet, no eggless vanilla cake). So this build merges both catalogues and authors the missing worldwide recipes/courses.

## Tested sources
### Prior Recipe Book + Storybook catalogues (user's own spaces)
**Used by**: client-bundled ingredient catalogue + built-in recipe collection (static data files in client/src/data)
**Test command**: `python3` regex extraction over both index.html files (counts above); structures: recipe-book `ING: id -> [label, category, aliases, subcategory, region]`, `RECIPES: {id,title,cuisine,course,region,time,serves,level,diet,og,egg,color,desc,ing:[[id,qty,unit]],steps,tip}`; story-book `add(cat,sub,region,"Name,Name,...")` lists.
**Processing**: script-extract both, merge by normalized name (recipe-book ids/aliases win; story-book adds remaining world ingredients with slug ids), rename Protein→Meat & Seafood (eggs/tofu/paneer-type items kept findable via subcategory), author additional worldwide recipes in the same schema mapped to catalogue ids so match % works; validate every recipe ingredient id exists in catalogue and eggless vanilla cake is present in Baking/Desserts.

### Hero illustration (generated, decorative)
**Used by**: header/empty-state artwork only; recipe cards use per-recipe color + typographic design (100+ dishes cannot each carry a verified photo, and lookalike food photos would misrepresent dishes)
**Source**: `media.image_gen`, drawn/illustrated style, no text; output to client/src/assets, inspected before use.

## Account & data design
- Real in-app accounts in the artifact DB: `accounts` (name, email unique, PBKDF2 password hash+salt via WebCrypto in server action — never plaintext), `sessions` (hashed random token, expiry; token kept in client localStorage and sent with actions), `user_recipes` (owner, visibility public/private default private, full recipe JSON), `inventory` (account + ingredient id), `shopping_items` (account + ingredient id/label + qty note + source recipe), `saved_recipes` (account + recipe ref).
- Visibility enforced server-side: list/search feed returns built-ins (client) + public user recipes + viewer's own private recipes only when a valid session is presented; update/delete check ownership.
- Browsing/search/matching open to guests with ephemeral pill selection; saving inventory/shopping/created recipes requires sign-in, and guest selections merge into the account on sign-in. No email verification/password reset (no mail channel in-artifact) — stated plainly in the sign-up UI copy.

## Long-term data behavior
- **Refresh policy**: none; built-in catalogue/recipes ship with the app, user data changes only through user actions.
- **Growth**: user recipes/inventory/shopping rows per account; public recipes join everyone's feed.
- **Ordering**: recipes re-rank by match % then missing count when pills selected; otherwise course/cuisine browsing order.
- **Time semantics**: created/updated instants rendered viewer-local; recipe time is minutes, not a clock time.

## Rejected approaches
- **Tried**: relying only on the static recipe-book data as-is.
  **Why rejected**: only 34 recipes, missing Baking/Desserts/Drinks/Soups courses and the eggless vanilla cake the user named; catalogue smaller than the 641 world list she approved.
- **Tried**: platform viewer identity as the account.
  **Why rejected**: gives no sign-up/sign-in experience and no per-person accounts for other people using the app, which is exactly what she asked for; in-app accounts with hashed passwords deliver it.

## 17 December 2026 expansion provenance
- 351 additional recipes authored for this expansion in the existing schema,
  mapped to the 671-ingredient catalogue; no external recipe dataset copied.
  Total library 584. Uniqueness: title/slug checks against the full library
  plus ingredient-set similarity review; near-identical baked variants were
  differentiated by ingredients/method.
- Dietary tags derived from ingredients in `client/src/models/dietary.ts`
  (conservative; coconut = tree nut, oats = gluten risk, unknown/custom
  ingredients drop free-from claims). Nutrition/cost figures are estimates.
- User photos/screenshots are user-supplied, validated (JPEG/PNG/WebP,
  size-capped, resized) and stored with the recipe/report.
- Email verification/reset tokens are generated and hashed; sending requires
  a mail service configured at deployment (not configured in this beta).
- Feedback, comments, follows, households, versions, tester/plan flags added
  in migration 0004. Parked by user decision: domain/deployment setup,
  Google/Apple sign-in, grocery integration, premium payments.

## 17 December 2026 copyright/regions/API expansion provenance
- 291 additional recipes authored in original wording (library 620 → 911;
  ingredients 682 → 721): Gujarati/Punjabi/South Indian coverage incl. Dal
  Dhokli, 43 connected component recipes (batters, doughs, pastry sheet,
  paneer, pastes, sauces…), Pastries 39, Pancakes 34, Microwave Mug Cakes 31,
  and a gluten-free + eggless + dairy-free flavour range. No external recipe
  dataset copied; traditional dish names/ingredient facts only, methods in
  our own words. Gate: `bun scripts/check-copyright.ts`.
- Decision recorded: keep building our own library; do not scrape, copy or
  license competitor libraries (SuperCook, BigOven, Edamam, Spoonacular,
  Tarla Dalal, Tasty). At least 50 unique original recipes daily.
- Chef's Encyclopedia technique pages (46) and serving suggestions authored
  in original wording. Recommendation engine is an in-app scoring model
  (controller layer), no external AI service.
- Developer API snapshot (`server/src/api-data.ts`) is generated from the
  public library only by `scripts/sync-api-data.ts`; API keys stored hashed.

## 17 December 2026 rename to MatchMyFridge
- Product name locked: **MatchMyFridge**; domain **MatchMyFridge.com**
  (looked available in the check reported in chat; buy right before launch,
  not bought in this edit). Tagline: "What should I cook today? Cook from
  what you have. No more wastage."
- Renamed everywhere user-facing: website title/meta/SEO (word "App"
  removed), logo/header/footer, documentation/help, developer API docs
  (new API keys use the `mmf_` prefix; existing hashed keys keep working),
  enquiry, beta-tester text, sitemap/robots (base
  `https://matchmyfridge.com`), README and the GitHub export
  (`~/workspace/exports/recipe-book-web`, secret-scanned, ready to push to
  `priyanka747/Recipe-book-web`; repository name unchanged).
- Brief description shipped in meta/Help/README: ingredient match ranking
  (7/9, 78%), 49 dietary restrictions together, deep eggless baking,
  shopping-list / I-have-it, make-it-yourself components, Ingredient and
  Chef's Encyclopedia, private/public recipes, smart recommendations.
- Historical provenance above keeps the former working name where it
  describes earlier builds and source spaces.

## 17 December 2026 — 195-country ingredient audit
- Internal audit method only (not a site grouping): 193 UN members +
  Vatican City + Palestine, Taiwan/Kosovo culinary coverage noted.
  Signature ingredients matched by name/alias against the 721 catalogue;
  438 unique missing ingredients added (new total 1,159) in
  `client/src/data/ingredients-world.ts`, in the existing eight categories
  with subcategory, aliases/other-language names, origin/home regions,
  dietary/allergen flags folded into `client/src/models/dietary.ts`, and
  encyclopedia origin/flavour/uses facts. No duplicates or aliases
  re-added; no brand names; original wording throughout. Specific
  ingredients formerly aliases of generic entries (camembert, gorgonzola,
  emmental, cod, tilapia, habanero, pigeon peas, navy beans, soybeans,
  foxtail millet, fufu flour) became their own entries and the generic
  alias was removed. Sitemap/robots and API snapshot regenerated;
  documentation and GitHub export updated and secret-scanned.

## 17 December 2026 — 3-tier hierarchy + essential schema fields
- `client/src/models/hierarchy.ts` maps all 1,159 ingredients (0 unmapped)
  to Tier 1 department (Produce 337; Grains, Legumes & Pasta 263; Spices,
  Herbs & Seasonings 125; Proteins 102; Dairy & Alternatives 87;
  Condiments & Sauces 86; Baking & Sweeteners 53; Nuts & Seeds 40; Canned,
  Jarred & Frozen 36; Oils, Fats & Vinegars 30) and 58 Tier 2 functional
  groups, with canonical_name/synonyms, pantry_staple_tier (0:6, 1:180,
  2:973), substitution_group_id (46 groups, 487 ingredients) and
  default_unit_type (weight 626, count 430, volume 103). Butter/ghee under
  Oils, Fats & Vinegars with dietary flags unchanged. Old category names
  remain search aliases. UI: department chips + group sub-filter,
  encyclopedia breadcrumb/filters, shopping list by department, custom
  ingredient creation by hierarchy. Weighted matchOf (Tier 0 assumed,
  Tier 1 half weight labelled staple, Tier 2 full) with dietary-safe swap
  offers and accept-swap updating check-have/shopping. dietary_flags[]
  derived in dietary.ts from the 49-restriction classification sets.
  SQL migration 0008 adds the fields to custom_ingredients; API snapshot
  returns them for every ingredient. Docs/README/export updated.

## 17 December 2026 — text-only SVG hero (no binary files)
- User chose option 2: replaced the photographic `client/src/assets/hero.webp`
  with a hand-authored inline SVG/CSS hero (`client/src/views/HeroArt.tsx`,
  warm cream / tomato red / basil green / turmeric: curry bowl, flatbreads,
  tomatoes, basil, spice bowls) so the GitHub export contains only text
  files and everything pushes together with nothing skipped. hero.webp
  deleted from source and export; `*.webp` module declaration removed
  (user photo uploads still accept WebP at runtime — no binary ships).
  Build-cache `*.tsbuildinfo` files removed from the export and gitignored.
  Export refreshed and secret-scanned; verified zero binary files.

## 17 December 2026 — daily batch (+57 unique recipes)
- Starting library verified at 911 recipes / 1,159 ingredients (no duplicate
  ids/titles). Added 57 new recipes in
  `client/src/data/recipes-daily-2026-12-17.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`; new total 968 recipes, ingredients
  unchanged (all new recipes map to existing catalogue ids, so no new
  ingredient entries or encyclopedia pages were needed).
- Copyright: authored in original wording; traditional dish names and plain
  ingredient facts only, no copied text/headnotes/photos, no brand names in
  titles, no external source to credit. Gate `bun scripts/check-copyright.ts`
  passes (968 checked, 0 failures); closest new-vs-existing text similarity
  5% (8-word shingles), well under the 55% warning line.
- Uniqueness: id/title checks against all 911 existing recipes and within
  the batch (0 duplicates); ingredient-set Jaccard review confirmed distinct
  dishes, not renamed variants.
- Coverage: 19 courses (mains 16; starters/soups 4 each; snacks, breakfast,
  salads, breads, desserts 3 each; stir-fry, sides, baking, cookies, drinks,
  sauces, spice blends 2 each; cakes, pastries, pancakes, mug cakes 1 each)
  across 9 regions; 43 vegetarian / 14 non-vegetarian, with eggless, vegan,
  gluten-free, dairy-free, nut-free, mustard-free and no-onion-garlic
  variants derived from ingredients in `dietary.ts`.
- Sitemap/robots (`scripts/gen-sitemap.ts`) and Developer API snapshot
  (`scripts/sync-api-data.ts`) regenerated from the public library only;
  private recipes remain excluded from indexing.

## 2026-12-17 — Cloudflare adapter, paid-ready, shopping builder, weekly planner

- Deployment target added at Priyanka's request: Cloudflare Pages (free
  pages.dev URL for testers) + advanced-mode Worker + D1, from GitHub repo
  priyanka747/Recipe-book-web. Domain MatchMyFridge.com still to be bought
  right before launch. No external data source added; library remains the
  bundled catalogue (968 recipes, 1,159 ingredients), API snapshot split
  into ~300 KB chunks under server/src/api-data/.
- Paid-ready structure only: Free/Premium entitlements, subscriptions and
  billing_events tables, Stripe Checkout/Portal/webhook behind Cloudflare
  env vars (same setup pattern as her grocery project; test mode first).
  No real keys in repo, no charges; final prices not decided and are
  env-configurable. Keys are pasted by Priyanka into Cloudflare dashboard
  env vars/secrets only.
- Shopping list from recipes and weekly schedule + meal prep are computed
  deterministically from the bundled library, the user's inventory and
  their saved planner rows — no external source. Food-storage guidance is
  general (cooked food fridge 3–4 days, reheat 74°C/165°F, raw marinated
  protein within 24h).
- GitHub export refreshed text-only via scripts/export-github.mjs with a
  secret scan; export package.json has no @hatch/space-sdk dependency.

## 17 December 2026 — Maharashtrian, Rajasthani, Bengali, Assamese, Mughlai cuisines

- User request: add the five cuisines. Existing library checked first
  (968 recipes): Maharashtrian 8, Rajasthani 2, Bengali 6, Mughlai 1,
  Assamese 0 with masor tenga filed under Indian (retagged Assamese).
  No dish already present was duplicated or renamed (panchmel dal was
  caught by the copyright gate as an existing Gujarati recipe and the
  new copy removed rather than renamed).
- 94 new recipes authored in original wording in
  `client/src/data/recipes-cuisines-2026-12-17.ts` (library 968 → 1,062);
  traditional dish names and plain ingredient facts only, no external
  recipe dataset copied, no brand names in titles. Gate:
  `bun scripts/check-copyright.ts` passes (1,062 recipes, 1,171
  ingredients, 0 failures; no similarity warnings involving new recipes).
- 12 regional ingredients added to `client/src/data/ingredients-world.ts`
  (ingredients 1,159 → 1,171): ker berries, sangri pods, khar, elephant
  apple (ou tenga), thekera, puffed rice (muri), banana stem (posola),
  hilsa (ilish), white peas (safed matar), kala masala, Bengali garam
  masala (gorom moshla), papad — aliases/other-language names, origin,
  encyclopedia note and dietary/allergen flags each; hierarchy and
  dietary derivation pick them up automatically.
- Five cuisine collections added to CURATED in
  `client/src/controllers/search.ts` (Maharashtrian incl. Mumbai Street
  Food 28, Rajasthani 19, Bengali incl. Kolkata Street Food 26,
  Assamese 21, Mughlai 22); search aliases marathi/bangla/asamese/
  moghlai (+ maharashtra/bengal/assam/mughal/marwari) appended to library
  keywords via CUISINE_SEARCH_ALIASES in `client/src/models/recipe.ts`.
  Typo-tolerant prefix matching tightened so "assamese" does not match
  the word "a" and "mughlai" does not match mug cakes.
- Connected components/pairings (kala masala, gorom moshla, kola khar,
  birista ingredient links; puran poli ↔ katachi amti, dal baati ↔
  panchmel dal/churma, luchi ↔ alur dom, khar/tenga meal order, biryani
  ↔ burhani raita) and per-cuisine serving suggestions added.
- Sitemap/robots and Developer API snapshot regenerated from the public
  library only; Docs changelog, README and GitHub export updated and
  secret-scanned.

## 17 December 2026 — Indian sweets & desserts from Wikipedia list

- User request: add all sweets from
  https://en.wikipedia.org/wiki/List_of_Indian_sweets_and_desserts
  (fetched and read in full: North/East/South/West/Pan-Indian tables).
  Correction from user: ingredients stay in code, NOT moved to database.
- Names and plain ingredient facts only; all 84 new recipes authored in
  original wording in `client/src/data/recipes-indian-sweets-2026-12-17.ts`
  (library 1,062 → 1,146). No Wikipedia text/headnotes/photos copied.
  Sweets already present (gulab jamun, jalebi, falooda, ghevar, nankhatai,
  phirni, sheera, mishti doi, rosogolla, sandesh, mysore pak, kesari bath,
  sheer khurma, basundi, mohanthal, puran poli, shrikhand, ukdiche modak,
  kuzhi paniyaram, gajar halwa, sweet lassi, rice kheer, kulfi) checked
  first, not duplicated. Generic entries added as specific dishes.
- 5 ingredients added to code catalogue (1,171 → 1,176): black rice,
  ash gourd, sugar palm fruit (taal), milk powder, chhena.
- Gate `bun scripts/check-copyright.ts` passes (1,146 / 1,176, 0
  failures; closest new wording similarity 20%). Dietary derived:
  84 veg + no-onion-garlic, 83 eggless (bebinca egg), 49 gluten-free,
  29 nut-free, 8 vegan/dairy-free, 81 Jain.
- "Indian Sweets & Mithai" collection added; sitemap/robots and API
  snapshot regenerated; Docs changelog, README and GitHub export updated.

## 18 December 2026 — daily batch (+57 unique recipes)
- Starting library verified at 1,146 recipes / 1,176 ingredients (no
  duplicate ids/titles). Added 57 new recipes in
  `client/src/data/recipes-daily-2026-12-18.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`; new total 1,203 recipes. One new
  catalogue ingredient in `client/src/data/ingredients-world.ts` (dried
  limes/loomi, for ghormeh sabzi) with aliases, origin and encyclopedia
  note; 3-tier hierarchy, canonical name/synonyms, pantry staple tier,
  dietary flags and default unit type derive in `models/hierarchy.ts` /
  `models/dietary.ts` as for the rest of the catalogue. Ingredient total
  1,177.
- Copyright: authored in original wording; traditional dish names and
  plain ingredient facts only, no copied text/headnotes/photos, no brand
  names in titles, no external source to credit. Gate
  `bun scripts/check-copyright.ts` passes (1,203 checked, 0 failures);
  closest new-vs-existing text similarity 7% (8-word shingles), well
  under the 55% warning line.
- Uniqueness: id/title checks against all 1,146 existing recipes and
  within the batch (0 duplicates); ingredient-set Jaccard review
  confirmed distinct dishes, not renamed variants (highest pair is two
  simple yeasted doughs, msemen vs puff puff, sharing pantry staples).
- Coverage: 19 courses (mains 16; soups/breakfast 4 each; starters,
  breads, sides, snacks, baking, desserts, drinks 3 each; salads,
  stir-fry, spice blends 2 each; pancakes, cookies, pastries, cakes,
  sauces, components 1 each) across 6 regions, leaning African (19),
  Middle Eastern (13) and Southeast Asian (10) to rebalance a
  South-Asian-heavy library; 38 vegetarian / 19 non-vegetarian, with
  eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free and
  no-onion-garlic variants derived from ingredients in `dietary.ts`.
- Sitemap/robots (`scripts/gen-sitemap.ts`, 2,543 URLs) and Developer
  API snapshot (`scripts/sync-api-data.ts`) regenerated from the public
  library only; private recipes remain excluded from indexing.

## 19 December 2026 — daily batch (+60 unique recipes)
- Starting library verified at 1,203 recipes / 1,177 ingredients (no
  duplicate ids/titles; no build/edit running when checked). Added 60 new
  recipes in `client/src/data/recipes-daily-2026-12-19.ts`, wired into
  `LIBRARY` in `client/src/models/recipe.ts`; new total 1,263 recipes.
  Four new catalogue ingredients in `client/src/data/ingredients-world.ts`
  (taro/dasheen leaves, purple corn/maíz morado, keluak, lumpia wrappers)
  with aliases, origin and encyclopedia notes; 3-tier hierarchy, canonical
  name/synonyms, pantry staple tier, dietary flags, substitution groups
  (leafy-greens, tree-nuts, new wrappers group) and default unit type
  derive in `models/hierarchy.ts` / `models/dietary.ts` as for the rest of
  the catalogue. Ingredient total 1,181.
- Copyright: authored in original wording; traditional dish names and
  plain ingredient facts only, no copied text/headnotes/photos, no brand
  names in titles, no external source to credit. Gate
  `bun scripts/check-copyright.ts` passes (1,263 checked, 0 failures);
  closest new-vs-existing text similarity 10% (8-word shingles), well
  under the 55% warning line.
- Uniqueness: id/title checks against all 1,203 existing recipes and
  within the batch (0 duplicates); ingredient-set Jaccard review
  confirmed distinct dishes, not renamed variants (highest pair is
  baursak vs dinner rolls, two simple yeasted doughs sharing staples).
- Coverage: 17 courses (mains 20; soups 8; desserts 7; sides 3; starters,
  breakfast, snacks, salads, stir-fry, baking, cookies, breads, drinks 2
  each; pancakes, pastries, cakes, spice blends 1 each) across 5 regions,
  leaning Latin American/Caribbean (15), Eastern European/Caucasus (17),
  Central Asian (10, filed under Middle Eastern in the region taxonomy)
  and Filipino/Indonesian/Pacific (18) after yesterday's African/Middle
  Eastern/Mediterranean rotation; 32 vegetarian / 28 non-vegetarian,
  with eggless (44), vegan (17), gluten-free (31), dairy-free (40),
  nut-free (41), mustard-free (59) and no-onion-garlic (19) variants
  derived from ingredients in `dietary.ts`.
- Sitemap/robots (`scripts/gen-sitemap.ts`, 2,607 URLs) and Developer
  API snapshot (`scripts/sync-api-data.ts`, 1,263 recipes / 1,181
  ingredients) regenerated from the public library only; private recipes
  remain excluded from indexing.
