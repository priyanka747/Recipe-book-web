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

## Deploy on Cloudflare Pages (free pages.dev URL for testers)

The Cloudflare adapter lives in `cloudflare/`. The same client/server source
runs in the Muse preview and on Cloudflare: the Cloudflare build aliases
`@hatch/space-sdk` to small local shims (`cloudflare/shims/`), so there is
**no Muse SDK dependency in the GitHub repo**. Runtime shape:

- **Cloudflare Pages** serves the Vite build from `dist/`.
- **`dist/_worker.js`** (Pages advanced mode, built from
  `cloudflare/worker.ts`) handles `POST /api/actions` (all app actions),
  `GET /api/v1/*` (Developer API, Bearer key), `/api/billing/*` (Stripe),
  `GET /api/health`, SPA fallback to `index.html`, and security
  headers/CSP on every response (`cloudflare/_headers` carries the same
  headers for static assets).
- **Cloudflare D1** (SQL) holds accounts, recipes, inventory, shopping,
  planner, subscriptions and API keys, using the existing
  `drizzle/*.sql` migrations. Binding name is **`DB`**.
- `public/sitemap.xml` + `public/robots.txt` are copied into `dist/`.
  The API library snapshot is split into ~300 KB chunks under
  `server/src/api-data/` (regenerate with `npm run sync-api-data`), so no
  single file is too large for GitHub.

### Step 1 — Push this repo

Push the export to GitHub `priyanka747/Recipe-book-web` (text files only;
`node scripts/export-github.mjs` refreshes and secret-scans the export).
After the first `npm install` locally or on Cloudflare, commit the
generated `package-lock.json` so builds are reproducible.

### Step 2 — Create the D1 database

In the Cloudflare dashboard: **Workers & Pages → D1 SQL Database → Create**
→ name it exactly **`matchmyfridge`**. Copy its **Database ID**.

Then either:

- **Dashboard only:** in the Pages project (Step 3) go to
  **Settings → Functions → D1 database bindings** → add binding name
  **`DB`** → database `matchmyfridge`. Apply migrations from your computer
  once (Step 4), or
- **Wrangler:** put the Database ID into `wrangler.toml`
  (`database_id = "…"`, replacing `REPLACE_WITH_D1_DATABASE_ID`), commit,
  and the binding is picked up from `wrangler.toml`. CLI alternative:
  `npx wrangler d1 create matchmyfridge`.

### Step 3 — Connect Pages to GitHub

Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to
Git** → repository **`priyanka747/Recipe-book-web`** → production branch
`main`, then set exactly:

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `npm run build:cloudflare` |
| Build output directory | `dist` |
| Root directory | `/` (leave blank) |
| Node version | 20 or newer (`NODE_VERSION=20` env var if needed) |

### Step 4 — Apply database migrations

From a local clone (once, and again whenever a new `drizzle/*.sql` lands):

```sh
npm install
npx wrangler login
npm run db:migrate:remote   # applies drizzle/0001…0010 to D1
```

For local development instead: `npm run db:migrate:local` then
`npm run dev:cloudflare` (Wrangler Pages dev on the built `dist/`).

### Step 5 — Environment variables

Pages project → **Settings → Environment variables** (Production, and
Preview if you want testers on preview URLs). Names and meanings are in
`.env.example`. **Paste secret values only into the Cloudflare dashboard —
never into GitHub, chat, or this README.**

| Variable | Type | Value for testers |
|---|---|---|
| `SITE_URL` | plain | `https://matchmyfridge.pages.dev` (your real pages.dev URL) |
| `STRIPE_PUBLISHABLE_KEY` | plain | Stripe **test** publishable key (`pk_test_…`) |
| `STRIPE_SECRET_KEY` | **secret/encrypted** | Stripe **test** secret key (`sk_test_…`) |
| `STRIPE_WEBHOOK_SECRET` | **secret/encrypted** | webhook signing secret (`whsec_…`) |
| `STRIPE_PRICE_PREMIUM_MONTHLY` | plain | test-mode monthly price ID (`price_…`) |
| `STRIPE_PRICE_PREMIUM_YEARLY` | plain | test-mode yearly price ID (`price_…`) |
| `PREMIUM_PRICE_MONTHLY_DISPLAY` | plain | e.g. `$4.99/month` — leave blank until prices are decided |
| `PREMIUM_PRICE_YEARLY_DISPLAY` | plain | e.g. `$39.99/year` — leave blank until decided |
| `PREMIUM_TRIAL_DAYS` | plain | `0` = no trial, or e.g. `14` |
| `BILLING_GRACE_DAYS` | plain | `7` |

If the Stripe variables are absent, checkout/portal return "payments are
not enabled yet" and the pricing page says prices are announced at
launch — **no charge can happen**. Test mode is the default; going live
at launch is only swapping these values for live-mode ones.

### Step 6 — Stripe setup (same pattern as the grocery project)

1. Stripe Dashboard, **Test mode** on → **Product catalogue → Add
   product**: "MatchMyFridge Premium", with a monthly and a yearly
   recurring price. Copy both `price_…` IDs into the env vars above.
2. **Developers → API keys**: copy the test publishable key and test
   secret key into the Cloudflare env vars (Step 5).
3. **Developers → Webhooks → Add endpoint**:
   `https://matchmyfridge.pages.dev/api/billing/webhook` with events
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`.
   Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
4. **Settings → Billing → Customer portal**: enable it (cancel/update
   payment method) so "Manage billing" works.
5. Test with card `4242 4242 4242 4242`, any future date/CVC: sign up →
   Account tab → Upgrade → Stripe Checkout → back on the site as Premium
   (the webhook writes the subscription; `GET /api/health` shows
   `"payments":"test"`).

### Step 7 — Deploy and test checklist

**Deploy** (Pages → your project → Deployments → Retry/Redeploy, or push
to `main`). You get a free `*.pages.dev` URL for testers. Check:

- [ ] `GET /api/health` → `{"ok":true,…,"payments":"disabled"|"test"}`
- [ ] Sign up, sign out, sign in; recovery code saved
- [ ] Search "eggless vanilla cake" and "dal dhokli"; dietary filters
      (eggless + vegan + gluten-free together) narrow correctly
- [ ] Tick ingredients you have → match % updates; missing → shopping
- [ ] Create a private recipe (only you see it), then make it public
- [ ] Shopping tab: pick 2–3 recipes + servings → one combined list,
      grouped by department, have-it subtracted; save a named list
- [ ] Plan tab: schedule a week, copy week, swap meals, generate the
      week's shopping list, open the meal-prep checklist and tick tasks
- [ ] "Can't find it?" enquiry + Report/Feedback submit
- [ ] Developer page: create an API key, call
      `GET /api/v1/recipes?q=dal` with `Authorization: Bearer <key>`,
      plus `/api/v1/shopping-list` and `/api/v1/meal-prep`
- [ ] Account tab pricing: checkout disabled without keys; with test
      keys, test-card upgrade → Premium status; admin can grant Premium
      to a tester by email
- [ ] Phone layout: bottom nav, no sideways scrolling, large tap targets

### Launch later (not now)

Buy **MatchMyFridge.com** right before launch → Pages → Custom domains →
add it → set `SITE_URL=https://matchmyfridge.com`, regenerate
sitemap/robots (`npm run gen-sitemap`), submit the sitemap in Google
Search Console, and swap Stripe env vars to **live** keys/prices/webhook.
Final Premium prices are decided then — they are env-configurable, not
hardcoded.

### Paid-ready structure (no real payments yet)

- Plans: **Free** and **Premium**; entitlements are enforced in server
  controllers (`server/src/billing.ts`), not just hidden in the UI:
  Free = 10 collections, 3 API keys, free API quota; Premium = 50
  collections, 10 API keys, Developer API starter quota included,
  advanced exports, priority support. Admin accounts get Premium +
  enterprise API quota.
- `subscriptions` table: plan, status (`none`, `trialing`, `active`,
  `past_due`, `grace`, `canceled`, `incomplete`, `admin_grant`),
  provider/customer/subscription/price IDs, period end, trial end,
  grace-until, cancel-at-period-end. `billing_events` makes webhook
  handling idempotent. Trial, grace and cancel states are all honoured
  when computing whether Premium is active.
- Payment provider abstraction is Stripe-ready: Checkout + Customer
  Portal + signature-verified webhooks in `cloudflare/worker.ts` /
  `server/src/billing.ts`, disabled until keys are configured.
- Admins can grant/revoke Premium for testers from the Account tab
  (`adminGrantPremium` action) without Stripe.
- Developer API plans (free/starter/growth/enterprise quotas) align with
  account tiers: a key can never exceed the owner's entitlement.

### Shopping list from recipes + weekly schedule & meal prep

- **Shopping builder** (Shopping tab): select recipes from search, saved,
  meal planner or recommendations; set servings each; one combined list
  aggregates the same ingredient across recipes, converts units within
  weight (g/kg/oz/lb) and volume (ml/l/tsp/tbsp/cup) using each
  ingredient's `default_unit_type`, counts whole items rounded up,
  subtracts your have-it inventory, marks Tier 0 assumed staples, groups
  by Tier 1 department → Tier 2 group, and supports tick-off, quantity
  edit, remove, share/print/copy, add-to-main-list and named lists saved
  to the account (`shopping_lists` tables). Single-recipe "add missing"
  still works. Dietary chips filter the picker (all must match).
- **Weekly schedule** (Plan tab): Mon–Sun × breakfast/lunch/dinner/snack,
  add from search/saved/recommendations with servings and dietary
  filters, copy previous/next week, swap, change, remove — saved to the
  account (`meal_plan.servings`). Generate the week's combined shopping
  list (same aggregation, inventory subtracted, department-grouped).
- **Meal prep after shopping**: prep sessions grouped by day/session —
  wash/chop produce, soak/ferment, marinate, cook grains in batch, make
  components/batters/sauces/blends, portion/store with fridge (cooked
  3–4 days), freezer and use-by guidance, night-before and cooking-day
  tasks, estimated prep minutes, tick-off checklist saved per week
  (`prep_checks`), share/print, and browser reminders where supported.
- API: `GET /api/v1/shopping-list?recipes=slug:servings,…&ingredients=have,ids`
  and `GET /api/v1/meal-prep?recipes=slug:servings,…` (scope
  `recipes:read`, dietary filter supported).

### Notes and caveats

- Password hashing uses PBKDF2; Cloudflare Workers caps iterations at
  100,000, so new Cloudflare accounts hash at 100k (stored per account).
  Accounts created in the Muse preview at a higher count cannot sign in
  on Cloudflare until they use their recovery code, which rehashes.
  Fresh D1 signups are unaffected.
- `npm run typecheck` typechecks the Cloudflare build
  (`cloudflare/tsconfig.json`); `npm run build:cloudflare` builds
  `dist/` + `dist/_worker.js`.
- Other targets still work from the same source: wrap the web build with
  Capacitor for Android/iOS later; only `services/api.ts` would change.

## Configuration

Environment-specific values belong in the hosting layer (Cloudflare env
vars above, `.env.example` documents them), never in models, views or
controllers, and secrets never in the repo.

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

## 17 December 2026 — daily batch (+57 unique recipes)

- **Library: 911 → 968 recipes** (+57 new unique dishes in
  `client/src/data/recipes-daily-2026-12-17.ts`); ingredients unchanged at
  1,159 (every new recipe maps to the existing world catalogue, so no new
  ingredient entries were needed).
- **Copyright check before adding**: all 57 written in original wording —
  traditional dish names and plain ingredient facts only, no copied recipe
  text, headnotes, method wording or photos, no brand/trademark names in
  titles. `bun scripts/check-copyright.ts` passes (968 recipes, 0 failures;
  closest new-vs-existing wording similarity 5%).
- **Uniqueness check**: no duplicate ids/titles against the 911-recipe
  library or within the batch; ingredient-set and text-similarity review
  found no renamed or near-duplicate variants.
- **Coverage**: starters 4, snacks 3, mains 16, stir-fry 2, breakfast 3,
  soups 4, salads 3, sides 2, breads 3, baking 2 (incl. a gluten-free +
  eggless + dairy-free sorghum ginger loaf), cookies/biscuits 2, cakes 1,
  pastries 1, pancakes 1, mug cakes 1, desserts 3, drinks 2, sauces 2,
  spice blends 2 — across South Asian, East/Southeast Asian, Middle
  Eastern, Mediterranean, European, African, Latin American and global
  kitchens, vegetarian and non-vegetarian, with eggless, vegan,
  gluten-free, dairy-free, nut-free, mustard-free and no-onion-garlic
  variants tagged from ingredients.
- Sitemap/robots and Developer API snapshot regenerated from the public
  library (968 recipes, 1,159 ingredients); private recipes excluded.

## 17 December 2026 — Cloudflare adapter + paid-ready + shopping/planner

- **Cloudflare adapter** (`cloudflare/`): Pages + advanced-mode Worker +
  D1 (binding `DB`, existing `drizzle/` migrations), `wrangler.toml`,
  `.env.example`, security headers/CSP, SPA fallback, sitemap/robots.
  Build command `npm run build:cloudflare`, output `dist`. The Muse SDK
  is aliased to local shims at build time; the GitHub export has no SDK
  dependency. API data split into ~300 KB chunks — no 5 MB file, nothing
  too large for GitHub push. Free `pages.dev` URL for testers; domain
  purchase still right before launch.
- **Paid-ready, no real payments yet**: Free/Premium entitlements enforced
  in controllers, `subscriptions` + `billing_events` tables
  (migration 0009), Stripe Checkout/Portal/webhook wired behind env vars
  (same setup pattern as the grocery project: publishable test key in
  client config, `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` as Cloudflare
  secrets, price IDs via env, test mode first, live by swapping env vars
  at launch). Prices env-configurable, not hardcoded as decided.
  Trial/grace/cancel states, admin grant Premium for testers, Developer
  API quotas aligned with account tiers.
- **Shopping list from recipes**: multi-recipe selection (search/saved/
  planner/recommendations), servings per recipe, combined aggregation
  with unit conversion, inventory subtraction, department grouping,
  tick/edit/remove, share/print/copy, named lists saved to account
  (migration 0010). `GET /api/v1/shopping-list` added.
- **Weekly schedule + meal prep**: Mon–Sun slots with servings, copy
  week, swap/remove, combined week shopping list, then meal-prep
  sessions (wash/chop, soak/ferment, marinate, grains, components,
  portion/store, use-by), saved checklist, estimates, share/print,
  reminders. `GET /api/v1/meal-prep` added.

## 17 December 2026 — five cuisines: Maharashtrian, Rajasthani, Bengali, Assamese, Mughlai

- **Library: 968 → 1,062 recipes** (+94 new unique dishes in
  `client/src/data/recipes-cuisines-2026-12-17.ts`); ingredients
  1,159 → 1,171 (+12 regional ingredients in
  `client/src/data/ingredients-world.ts`: ker berries, sangri pods, khar,
  elephant apple/ou tenga, thekera, puffed rice/muri, banana stem/posola,
  hilsa/ilish, white peas/safed matar, kala masala, Bengali garam masala,
  papad — each with aliases, origin, encyclopedia note and dietary flags).
- **Existing library checked first**: Maharashtrian had 8 recipes,
  Rajasthani 2, Bengali 6, Mughlai 1, Assamese 0 (masor tenga was filed
  under Indian and is now tagged Assamese). Dishes already present —
  kanda poha, sabudana khichdi/vada, goda masala, bajra roti, gatte ki
  sabzi, aloo posto, panch phoron, cholar dal, sandesh, navratan korma,
  panchmel dal, masor tenga — were not duplicated or renamed.
- **Collections + search aliases**: five new Collection filters
  (Maharashtrian (Marathi) incl. Mumbai Street Food, Rajasthani,
  Bengali (Bangla) incl. Kolkata Street Food, Assamese, Mughlai) in
  `client/src/controllers/search.ts`; cuisine search aliases
  (marathi/maharashtra, bangla/bengal, asamese/assam, moghlai/mughal,
  marwari) appended to library keywords in `client/src/models/recipe.ts`.
  Also fixed typo-tolerant prefix matching so "assamese" no longer
  matches the word "a" and "mughlai" no longer matches mug cakes.
- **Coverage**: Maharashtrian 28 in collection (26 veg / 2 non-veg),
  Rajasthani 19 (17/2), Bengali 26 (20/6), Assamese 21 (14/7),
  Mughlai 22 (9/13) — starters, snacks, mains, breakfast, soups, salads,
  sides, breads, desserts, drinks, sauces, spice blends and components
  (kala masala, Bengali garam masala/gorom moshla, kola khar, birista),
  with eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free
  and no-onion-garlic variants derived from ingredients.
- **Connected recipes + serving suggestions**: pairings in
  `client/src/models/connected.ts` (puran poli ↔ katachi amti, dal baati
  ↔ panchmel dal/churma/lehsun chutney, luchi/radhaballavi ↔ alur dom,
  khar first/tenga last, biryani ↔ burhani raita/birista) and cuisine
  serving branches in `client/src/models/serving.ts`.
- **Copyright check before adding**: all 94 written in original wording;
  `bun scripts/check-copyright.ts` passes (1,062 recipes, 1,171
  ingredients, 0 failures; no similarity warnings involving new recipes).
- Sitemap/robots and Developer API snapshot regenerated from the public
  library; GitHub export refreshed and secret-scanned.

## 17 December 2026 — Indian sweets & desserts (mithai)

- **Library: 1,062 → 1,146 recipes** (+84 new Indian sweets in
  `client/src/data/recipes-indian-sweets-2026-12-17.ts`); ingredients
  1,171 → 1,176 (+5 in `client/src/data/ingredients-world.ts`: black rice,
  ash gourd, sugar palm fruit/taal, milk powder, chhena — aliases, origin,
  encyclopedia note and dietary flags each). Ingredients stay in the code
  catalogue (user decision; not moved to the database).
- **Source**: dish names from the user-supplied list
  https://en.wikipedia.org/wiki/List_of_Indian_sweets_and_desserts —
  names and plain ingredient facts only; every description, method and
  tip authored in original wording, no Wikipedia text or photos copied.
- **Existing library checked first**: gulab jamun, jalebi, falooda,
  ghevar, nankhatai, phirni, sheera, mishti doi, rosogolla, sandesh,
  mysore pak, kesari bath, sheer khurma, basundi, mohanthal, puran poli,
  shrikhand, ukdiche modak, kuzhi paniyaram, gajar halwa, sweet lassi,
  rice kheer and kulfi already present — not duplicated or renamed.
  Generic list entries (laddu, barfi, halva, peda, pitha) added as
  specific dishes (besan laddu, milk barfi, cornflour halwa, kesar peda,
  patishapta pitha).
- **Collection**: new "Indian Sweets & Mithai" Collection filter in
  `client/src/controllers/search.ts` (new sweets plus existing mithai).
- **Dietary**: all 84 vegetarian and no-onion-garlic; 83 eggless
  (bebinca contains egg, tagged), 49 gluten-free, 29 nut-free, 8 vegan /
  dairy-free, 81 Jain — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: `bun scripts/check-copyright.ts`
  passes (1,146 recipes, 1,176 ingredients, 0 failures; closest
  new-vs-existing wording similarity 20%).
- Sitemap/robots and Developer API snapshot regenerated from the public
  library; GitHub export refreshed and secret-scanned.

## 18 December 2026 — daily batch (+57 unique recipes)

- **Library: 1,146 → 1,203 recipes** (+57 new dishes in
  `client/src/data/recipes-daily-2026-12-18.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients 1,176 → 1,177 (+1 in
  `client/src/data/ingredients-world.ts`: dried limes/loomi, with aliases,
  origin, encyclopedia note and derived hierarchy/dietary flags).
- **Rotation**: the library was South-Asian-heavy, so this batch leans
  African (19), Middle Eastern (13), Southeast Asian (10), Mediterranean
  (8), East Asian (4) and European (3), across 19 courses — starters,
  salads, soups, breakfast, pancakes, breads, mains (16), stir-fry, sides,
  snacks, cookies, baking (biscuits, energy bars, loaf), desserts,
  pastries, cakes, drinks, sauces, spice blends and components.
- **Uniqueness**: id/title checks against all 1,146 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 38 vegetarian / 19 non-vegetarian; eggless 47, vegan 21,
  gluten-free 33, dairy-free 41, nut-free 43, mustard-free 57,
  no-onion-garlic 24 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 57 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,203 recipes, 1,177
  ingredients, 0 failures; closest new-vs-existing wording similarity 7%).
- Sitemap regenerated (2,543 URLs) and Developer API snapshot regenerated
  from the public library; private recipes remain excluded from indexing.

## 19 December 2026 — daily batch (+60 unique recipes)

- **Library: 1,203 → 1,263 recipes** (+60 new dishes in
  `client/src/data/recipes-daily-2026-12-19.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients 1,177 → 1,181 (+4 in
  `client/src/data/ingredients-world.ts`: taro/dasheen leaves, purple corn,
  keluak and lumpia wrappers, with aliases, origin, encyclopedia notes and
  derived hierarchy/dietary flags; taro leaves and keluak added to their
  substitution groups, plus a new wrappers substitution group).
- **Rotation**: after yesterday's African/Middle Eastern/Mediterranean lean,
  this batch leans Latin American/Caribbean (15), Eastern
  European/Caucasus (17), Central Asian (10) and
  Filipino/Indonesian/Pacific (18), across 17 courses — mains (20), soups
  (8), desserts (7), sides, snacks, starters, breakfast, salads, stir-fry,
  baking (muffins, poppy-seed loaf), cookies/biscuits, cakes, pastries,
  pancakes, breads, drinks and a spice paste.
- **Uniqueness**: id/title checks against all 1,203 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants
  (highest ingredient-set overlap is baursak vs dinner rolls, two simple
  yeasted doughs sharing pantry staples).
- **Dietary**: 32 vegetarian / 28 non-vegetarian; eggless 44, vegan 17,
  gluten-free 31, dairy-free 40, nut-free 41, mustard-free 59,
  no-onion-garlic 19 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 60 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,263 recipes, 1,181
  ingredients, 0 failures; closest new-vs-existing wording similarity 10%).
- Sitemap regenerated (2,607 URLs) and Developer API snapshot regenerated
  from the public library; private recipes remain excluded from indexing.

## 20 December 2026 — daily batch (+56 unique recipes)

- **Library: 1,263 → 1,319 recipes** (+56 new dishes in
  `client/src/data/recipes-daily-2026-12-20.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients 1,181 → 1,183 (+2 in
  `client/src/data/ingredients-world.ts`: prunes and plain biscuit crumbs,
  with aliases, origin, encyclopedia notes and derived hierarchy/dietary
  flags).
- **Rotation**: Portuguese, Hungarian/Czech/Slovak, Nordic,
  Canadian/Cajun/Hawaiian, Taiwanese, Nepali/Sri Lankan,
  Burmese/Cambodian/Laotian, Mongolian/Tibetan and Balkan/Turkish kitchens,
  across 14 courses — mains (19), soups (6), pastries, snacks, breads,
  breakfast, desserts, drinks, starters, salads, stir-fry, sauces, pancakes
  and two spice blends.
- **Uniqueness**: id/title checks against all 1,263 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 28 vegetarian / 28 non-vegetarian; eggless 37, vegan 10,
  gluten-free 21, dairy-free 28, nut-free 48, mustard-free 53,
  no-onion-garlic 19 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 56 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,319 recipes, 1,183
  ingredients, 0 failures, no new similarity warnings).
- Sitemap regenerated (2,665 URLs) and Developer API snapshot regenerated
  (26 chunk files) from the public library; private recipes remain excluded
  from indexing.

## 21 December 2026 — daily batch (+61 unique recipes)

- **Library: 1,319 → 1,380 recipes** (+61 new dishes in
  `client/src/data/recipes-daily-2026-12-21.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients 1,183 → 1,184 (+1 in
  `client/src/data/ingredients-world.ts`: matzo meal, with aliases, origin,
  encyclopedia note and derived hierarchy/dietary flags).
- **Rotation**: after the 18–20 December leans, this batch covers Japanese,
  Korean, Chinese regional, Vietnamese and Thai regional; French, Spanish,
  Italian regional, Greek and Persian; and Ethiopian, West African,
  Australian, Jewish deli, Southern American and Tex-Mex kitchens, across
  19 courses — mains (18), soups (7), desserts (6), cakes, starters, snacks,
  sides, breakfast, pastries, sauces, stir-fry, pancakes, cookies, drinks,
  breads, salads, baking (muffins), a mug cake and a spice blend.
- **Uniqueness**: id/title checks against all 1,319 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants
  (highest ingredient-set overlap is potato latkes vs potato pancakes,
  distinct dishes sharing pantry staples).
- **Dietary**: 39 vegetarian / 22 non-vegetarian; eggless 36, vegan 11,
  gluten-free 17, dairy-free 34, nut-free 51, mustard-free 59,
  no-onion-garlic 26 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 61 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,380 recipes, 1,184
  ingredients, 0 failures, no new similarity warnings).
- Sitemap regenerated (2,727 URLs) and Developer API snapshot regenerated
  (26 chunk files) from the public library; private recipes remain excluded
  from indexing.

## 22 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,380 → 1,434 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-22.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching). This push also carries the
  21 December batch (+61, 1,319 → 1,380), which had been built and
  copyright-checked locally but had not reached GitHub; both batches ship
  together in this commit (changed files only).
- **Rotation**: after the 21 December lean, this batch covers South Asian
  regional (Goan, Hyderabadi, Andhra, Sindhi, Uttarakhandi, Sri Lankan,
  Bangladeshi, Afghan, Parsi, Maharashtrian, Kerala, Tamil, Karnataka,
  Rajasthani, Mangalorean), Malaysian and Singaporean; Tunisian, Syrian,
  German, Irish, Scottish, Chilean, Colombian, Maltese, Romanian, Austrian,
  Swiss, Dutch, Belgian, Icelandic, Estonian, Latvian, Cypriot and Canadian;
  and Kenyan, Bhutanese, Iraqi, Yemeni, Omani, Kuwaiti and Qatari kitchens,
  across 13 courses — mains (28), sides (5), snacks (4), breads and desserts
  (3 each), starters, soups and sauces (2 each), and a salad, pastries,
  cookies, a drink and a stir-fry.
- **Uniqueness**: id/title checks against all 1,380 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 29 vegetarian / 25 non-vegetarian; eggless 46, vegan 17,
  gluten-free 41, dairy-free 30, nut-free 38, mustard-free 42,
  no-onion-garlic 19 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,434 recipes, 1,184
  ingredients, 0 failures, no new similarity warnings).
- Sitemap regenerated (2,781 URLs) and Developer API snapshot regenerated
  (27 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 23 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,434 → 1,488 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-23.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 22 December lean, this batch covers Latin
  American and Caribbean (Peruvian, Ecuadorian, Bolivian, Paraguayan,
  Uruguayan, Venezuelan, Guatemalan, Honduran, Nicaraguan, Costa Rican,
  Panamanian, Cuban, Dominican, Puerto Rican, Jamaican, Trinidadian);
  African (Ghanaian, Nigerian, Senegalese, Malian, Cameroonian, Congolese,
  Angolan, Mozambican, Zimbabwean, Zambian, Ugandan, Tanzanian, Rwandan,
  Sudanese, Eritrean, Somali, Madagascan, Mauritian); and Eastern
  European, Caucasus and Central Asian (Polish, Ukrainian, Bulgarian,
  Serbian, Croatian, Slovenian, Albanian, North Macedonian, Moldovan,
  Belarusian, Lithuanian, Georgian, Armenian, Azerbaijani, Uzbek, Kazakh,
  Kyrgyz, Tajik) kitchens, across 14 courses — mains (17), sides (6),
  starters and soups (5 each), desserts, breakfast and drinks (3 each),
  breads, pancakes, snacks, salads and pastries (2 each), a cake and
  cookies.
- **Uniqueness**: id/title checks against all 1,434 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 40, vegan 14,
  gluten-free 35, dairy-free 33, nut-free 45, mustard-free 53,
  no-onion-garlic 18 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,488 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 11%, no
  new similarity warnings).
- Sitemap regenerated (2,835 URLs) and Developer API snapshot regenerated
  (27 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 24 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,488 → 1,542 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-24.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 23 December lean, this batch covers East and
  Southeast Asian (Japanese, Korean, Chinese, Taiwanese, Thai, Vietnamese,
  Filipino, Indonesian, Burmese, Cambodian, Laotian, Malaysian);
  Mediterranean and Middle Eastern (Greek, Turkish, Lebanese, Palestinian,
  Persian, Moroccan, Egyptian, Israeli, Cypriot, Spanish, Portuguese,
  Italian, French, Tunisian, Algerian, Libyan, Jordanian, Levantine); and
  Northern/Western European, North American and Oceania (Swedish,
  Norwegian, Finnish, Danish, Welsh, Cornish, British, French, Hawaiian,
  Louisiana, Southern American, Tex-Mex, Canadian, New Zealand) kitchens,
  across 15 courses — mains (18), sides (6), snacks, desserts, breakfast
  and starters (4 each), pastries and breads (3 each), soups (2), and a
  stir-fry, salad, drink, baking, cake and cookies.
- **Uniqueness**: id/title checks against all 1,488 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 31, vegan 11,
  gluten-free 20, dairy-free 29, nut-free 43, mustard-free 52,
  no-onion-garlic 21 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,542 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 15%).
- Sitemap regenerated (2,889 URLs) and Developer API snapshot regenerated
  (28 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 25 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,542 → 1,596 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-25.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 24 December lean, this batch covers South Asian
  regional (Himachali, Kashmiri, Bangladeshi, Malvani, Bohra, East Indian,
  Nepali, Sri Lankan, Balochi, Pashtun, Chhattisgarhi, Odia, Jharkhandi,
  Dogri, Kongunadu, Bhojpuri); Latin American/Caribbean and African
  (Haitian, Bahamian, Barbadian, Grenadian, Guyanese, Belizean, Salvadoran,
  Chilean, Ethiopian, Eritrean, Kenyan, Tanzanian, Mozambican, Ivorian,
  Burkinabe, Cape Verdean, Seychellois); and Eastern European, Caucasus,
  Central Asian, Balkan and Baltic plus global baking/blends (Georgian,
  Azerbaijani, Uzbek, Turkmen, Mongolian, Ukrainian, Lithuanian, Latvian,
  Estonian, Bulgarian, Romanian, Albanian) kitchens, across 17 courses —
  mains (15), soups and sides (7 each), breakfast (4), snacks (3), starters,
  drinks, desserts, cookies, spice blends and baking (2 each), and a bread,
  salad, sauce, pastry, component and mug cake.
- **Uniqueness**: id/title checks against all 1,542 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 46, vegan 20,
  gluten-free 39, dairy-free 36, nut-free 41, mustard-free 50,
  no-onion-garlic 24 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,596 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 5%).
- Sitemap regenerated (2,943 URLs) and Developer API snapshot regenerated
  (28 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 26 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,596 → 1,650 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-26.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 25 December lean, this batch covers East and
  Southeast Asian plus Oceania (Japanese, Korean, Sichuan, Thai, Vietnamese,
  Filipino, Indonesian, Malaysian, Cambodian, Singaporean, Australian,
  Fijian); Mediterranean, Middle Eastern and Northern/Western European
  (Greek, Turkish, Moroccan, Syrian, Spanish, Lebanese, Italian, Provencal,
  German, Dutch, Belgian, Danish, Swedish, Finnish, Irish, Scottish, Welsh,
  Basque); and North American regional plus global baking, drinks and blends
  (Cajun, Creole, Southern US, Tex-Mex, New England, Pacific Northwest,
  Midwestern, Quebecois, Canadian) kitchens, across 18 courses — mains (17),
  desserts (5), starters (4), soups, salads, sides, pastries and drinks
  (3 each), breakfast, stir-fry and cookies (2 each), and a bread, cake,
  baking, mug cake, pancakes, spice blend and sauce.
- **Uniqueness**: id/title checks against all 1,596 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 32 vegetarian / 22 non-vegetarian; eggless 41, vegan 15,
  gluten-free 23, dairy-free 38, nut-free 42, mustard-free 50,
  no-onion-garlic 22 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,650 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 7%).
- Sitemap regenerated (2,997 URLs) and Developer API snapshot regenerated
  (29 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 27 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,650 → 1,704 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-27.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 26 December lean, this batch covers South Asian
  regional (Khasi, Manipuri, Naga, Tripuri, Sikkimese, Garhwali, Kumaoni,
  Bihari, Awadhi, Chettinad, Malabar, Konkani, Sindhi, Parsi, Saraswat);
  Latin American/Caribbean and African (Nicaraguan, Paraguayan, Uruguayan,
  Argentine, Dominican, Guyanese, Ivorian, Somali, Mauritian, Nigerian,
  Costa Rican, Peruvian, Bolivian, Brazilian, Haitian, Trinidadian, Ugandan,
  Angolan); and Eastern European, Caucasus, Central Asian, Balkan and Baltic
  plus global baking/blends (Lithuanian, Polish, Croatian, Slovenian,
  Albanian, Montenegrin, Georgian, Armenian, Turkmen, Mongolian, Latvian,
  Kazakh, Linzer cookies), across 16 courses — mains (21), soups (6),
  breads (4), salads, sides and breakfast (3 each), desserts, snacks,
  drinks and baking (2 each), and a starter, pancakes, pastry, stir-fry,
  spice blend and cookies.
- **Uniqueness**: id/title checks against all 1,650 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 47, vegan 19,
  gluten-free 40, dairy-free 40, nut-free 42, mustard-free 47,
  no-onion-garlic 16 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,704 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 5%).
- Sitemap regenerated (3,051 URLs) and Developer API snapshot regenerated
  (29 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 28 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,704 → 1,758 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-28.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 27 December lean, this batch covers East and
  Southeast Asian plus Oceania (Okinawan, Hokkaido, Jeju, Busan, Yunnan,
  Fujian, Hunan, Taiwanese, Isan, Ilocano, Kapampangan, Sundanese, Shan,
  Singaporean, Sarawak, Maori, Samoan, Tasmanian); Mediterranean, Middle
  Eastern and Northern/Western European (Sicilian, Puglian, Maltese,
  Sardinian, Corsican, Catalan, Galician, Alsatian, Swabian, Swedish,
  Orcadian, Cypriot, Tunisian, Palestinian, Bahraini, Omani); and North
  American regional plus global baking, drinks and blends (Acadian,
  Newfoundland, Prince Edward Island, Manitoba Mennonite, Saskatchewan,
  Ozark, Lowcountry, Gullah, Chesapeake, Pennsylvania Dutch, New Mexican,
  Sonoran, Baja, Oaxacan, Hawaiian, Alaskan, Mexican tepache, sazon blend),
  across 15 courses — mains (19), soups (8), breakfast, breads and desserts
  (4 each), snacks (3), stir-fry, drinks and pastries (2 each), and a salad,
  baking, cake, side, cookies and spice blend.
- **Uniqueness**: id/title checks against all 1,704 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 35, vegan 16,
  gluten-free 20, dairy-free 31, nut-free 47, mustard-free 52,
  no-onion-garlic 24 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `bun scripts/check-copyright.ts` passes (1,758 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 7%).
- Sitemap regenerated (3,105 URLs) and Developer API snapshot regenerated
  (30 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.

## 29 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,758 → 1,812 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-29.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: after the 28 December lean, this batch rotates back toward
  the 27 December regions with different specific cuisines and dishes than
  25–28 December used — South Asian regional (Karnataka, Goan, Maldivian,
  Bengali, Kerala, Andhra, Gujarati, Hyderabadi, Kashmiri, Afghan, Tibetan,
  Maharashtrian, Tamil); Latin American/Caribbean and African (Aruban,
  Antiguan, Saint Lucian, Surinamese, Puerto Rican, Colombian, Venezuelan,
  Ecuadorian, Cuban, Jamaican, Honduran, Congolese, Rwandan, Zambian,
  Madagascan, Botswanan, Ghanaian, Cameroonian, Chadian, Sudanese, Malawian,
  Namibian); and Eastern European, Caucasus, Central Asian and Balkan plus
  global baking/blends (Kosovar, Chechen, Ossetian, Russian, Moldovan,
  Belarusian, Czech, Hungarian, Austrian, Swiss, Dutch, Kyrgyz, Uyghur,
  Circassian, Serbian, Algerian makroud, Somali xawaash, Malian degue, Iraqi
  samoon), across 17 courses — mains (19), soups and sides (6 each),
  pastries (4), snacks (3), salads, drinks, baking and breads (2 each), and
  a breakfast, cake, dessert, pancakes, stir-fry, starter, cookies and spice
  blend.
- **Uniqueness**: id/title checks against all 1,758 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 45, vegan 13,
  gluten-free 35, dairy-free 30, nut-free 41, mustard-free 45,
  no-onion-garlic 18 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `npx tsx scripts/check-copyright.ts` passes (1,812 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 7%).
- Sitemap regenerated (3,159 URLs) and Developer API snapshot regenerated
  (30 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.
- **GitHub push completed 30 December 2026**: the 27, 28 and 29 December
  batches were pushed to GitHub (changed files only) before the 30 December
  batch was added.

## 30 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,812 → 1,866 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-30.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: East and Southeast Asian (Japanese, Korean, Thai,
  Vietnamese, Filipino, Indonesian, Malaysian, Burmese, Singaporean,
  Balinese, Cambodian, Laotian, Shanghainese); Mediterranean, Middle
  Eastern and European (Greek, Turkish, Lebanese, Tunisian, Valencian,
  Portuguese, Provencal, Dutch, Swedish, Finnish, Irish, Welsh, Austrian,
  Swiss, Maltese, Cypriot); and North American regional plus global
  baking, drinks and a spice blend (Acadian, Creole, Southern American,
  Midwestern, Tex-Mex, Sonoran, Poblano, Hawaiian, Alaskan, Chesapeake,
  New England, Baja, Canadian), across 15 courses — mains (18), sides (5),
  drinks, salads and soups (4 each), desserts, breads and cakes (3-4 each),
  and breakfast, snacks, stir-fry, starters, sauces, baking and a spice
  blend.
- **Uniqueness**: id/title checks against all 1,812 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants.
- **Dietary**: 30 vegetarian / 24 non-vegetarian; eggless 44, vegan 19,
  gluten-free 29, dairy-free 39, nut-free 38, mustard-free 51,
  no-onion-garlic 19 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `npx tsx scripts/check-copyright.ts` passes (1,866 recipes, 1,184
  ingredients, 0 failures; closest new-recipe wording similarity 7%).
- Sitemap regenerated (3,213 URLs) and Developer API snapshot regenerated
  (31 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.
- Pushed to GitHub priyanka747/Recipe-book-web (changed files only) for
  Cloudflare Pages deploy at matchmyfridge.pages.dev.

## 31 December 2026 — daily batch (+54 unique recipes)

- **Library: 1,866 → 1,920 recipes** (+54 new dishes in
  `client/src/data/recipes-daily-2026-12-31.ts`, wired into `LIBRARY` in
  `client/src/models/recipe.ts`); ingredients unchanged at 1,184 (no new
  catalogue ingredients needed — every ingredient mapped to the existing
  world catalogue for pill matching).
- **Rotation**: South Asian regional (Karnataka, Kerala, Goan, Bengali,
  Assamese, Manipuri, Khasi, Bhutanese, Nepalese, Newari, Sri Lankan,
  Afghan, Maldivian); Latin American/Caribbean and African (Peruvian,
  Ecuadorian, Venezuelan, Brazilian, Chilean, Paraguayan, Bolivian,
  Mexican, Puerto Rican, Somali, Ghanaian, Malian, Burkinabe, Libyan,
  Egyptian, Kenyan, Tanzanian, Moroccan, Nigerian, Zambian); and Eastern
  European, Caucasus and Central Asian (Croatian, Belarusian, Russian,
  Georgian, Armenian, Azerbaijani, Kazakh, Uzbek, Tatar), across 13
  courses — mains (25), soups (8), sides (4), breakfast and desserts
  (3 each), salads, starters and snacks (2 each), and pastries, stir-fry,
  sauces, drinks and breads.
- **Uniqueness**: id/title checks against all 1,866 existing recipes and
  within the batch (0 duplicates); no renamed or near-duplicate variants
  (a Svanetian salt draft was dropped after finding an existing Svan salt
  blend, replaced with Ghanaian shito).
- **Dietary**: 23 vegetarian / 31 non-vegetarian; eggless 45, vegan 9,
  gluten-free 41, dairy-free 32, nut-free 44, mustard-free 46,
  no-onion-garlic 10 — derived from ingredients in `dietary.ts`.
- **Copyright check before adding**: all 54 written in original wording
  (traditional dish names and plain ingredient facts only, no copied
  text/headnotes/photos, no brand names in titles, no external source to
  credit); `npx tsx scripts/check-copyright.ts` passes (1,920 recipes,
  1,184 ingredients, 0 failures; closest new-recipe wording similarity 9%).
- Sitemap regenerated (3,267 URLs) and Developer API snapshot regenerated
  (31 chunk files) from the public library; private recipes remain excluded
  from indexing. Cloudflare build (`npm run build:cloudflare`) passes.
- Pushed to GitHub priyanka747/Recipe-book-web (changed files only) for
  Cloudflare Pages deploy at matchmyfridge.pages.dev.
