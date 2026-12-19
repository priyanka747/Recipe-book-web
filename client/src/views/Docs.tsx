// VIEW layer: in-app product documentation, help and legal pages.
import { useMemo, useState } from "react";
import { COURSES, DIETARY, DIETARY_GROUPS, DISH_TYPES, INGREDIENTS, LIBRARY, REGIONS, type Recipe } from "../models/recipe";
import { DEPARTMENTS, groupsFor, hierarchyOf } from "../models/hierarchy";
import { LANGUAGES, t, type Lang } from "../models/i18n";
import { SITE_DESCRIPTION, SITE_TITLE, buildRobotsTxt, buildSitemapEntries, buildSitemapXml, downloadText } from "../services/seo";
import { inputCls, labelCls } from "./shared";

const SECTIONS = [
  "Overview", "How to use", "Ingredients & categories", "Recipe categories & baked sections",
  "Dietary restrictions", "Filters & search", "Accounts, public & private", "Cooking tools",
  "Collections, planner & leftovers", "Ratings, reviews & moderation", "SEO & sitemap",
  "Architecture (MVC)", "Deployment", "Security & privacy", "Privacy policy", "Terms",
  "Allergen disclaimer", "Beta testers & known issues", "Launch checklist", "Household, import & community", "Copyright & our library", "Connected recipes & serving", "Chef's Encyclopedia", "Recommendations & privacy", "Developer API", "Limitations", "Changelog",
] as const;

export function Docs(props: {
  recipes: Recipe[];
  userUpdatedAt: Map<string, string>;
  lang: Lang;
  setLang: (l: Lang) => void;
  showNotice: (m: string) => void;
}) {
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("Overview");
  const [baseUrl, setBaseUrl] = useState("https://matchmyfridge.com");
  const courseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of LIBRARY) counts.set(r.course, (counts.get(r.course) ?? 0) + 1);
    return counts;
  }, []);
  const dishCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of LIBRARY) counts.set(r.dishType, (counts.get(r.dishType) ?? 0) + 1);
    return counts;
  }, []);
  const publicCount = props.recipes.filter((r) => r.source === "library" || r.visibility === "public").length;

  function downloadSitemap() {
    const entries = buildSitemapEntries(baseUrl, props.recipes, {
      courses: COURSES, dishTypes: DISH_TYPES, regions: REGIONS, dietary: DIETARY.map((d) => d.id),
    }, props.userUpdatedAt);
    downloadText("sitemap.xml", buildSitemapXml(entries), "application/xml");
    props.showNotice(`sitemap.xml generated with ${entries.length} public URLs (private recipes excluded).`);
  }

  const H = ({ children }: { children: string }) => <h2 className="font-display mt-5 text-2xl">{children}</h2>;
  const P = ({ children }: { children: React.ReactNode }) => <p className="mt-2 leading-relaxed">{children}</p>;
  const UL = ({ items }: { items: React.ReactNode[] }) => (
    <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed">{items.map((i, n) => <li key={n}>{i}</li>)}</ul>
  );

  return (
    <div className="pt-safe">
      <h1 className="font-display mt-4 text-3xl">{t(props.lang, "documentation")}</h1>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        MatchMyFridge · MatchMyFridge.com — What should I cook today? Cook from what you have. No more wastage. · {LIBRARY.length} library recipes · {INGREDIENTS.length} world ingredients
      </p>
      <div className="mt-4">
        <label htmlFor="doc-section" className={labelCls}>Documentation section</label>
        <select id="doc-section" value={section} onChange={(e) => setSection(e.target.value as (typeof SECTIONS)[number])} className={inputCls}>
          {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Documentation sections">
        {SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={section === s} onClick={() => setSection(s)}
            className={`rounded-full border px-3 py-1.5 text-sm font-extrabold ${section === s ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
            {s}
          </button>
        ))}
      </div>

      <article className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        {section === "Overview" && (<>
          <H>What is MatchMyFridge?</H>
          <P><strong>What should I cook today? Cook from what you have. No more wastage.</strong> Select the ingredients you have and see {LIBRARY.length} worldwide recipes ranked by match — like 7/9 ingredients, 78% match.</P>
          <P>Others give recipes. MatchMyFridge answers the daily question — what should I cook today — from what you already have, exactly the way you eat: {DIETARY.length} dietary restrictions together, including eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free, no onion-garlic and Jain, with deep eggless baking. Missing something? Add it to your shopping list or tick “I have it”. Make-it-yourself components, the Ingredient Encyclopedia and Chef's Encyclopedia, private/public recipes of your own, and smart recommendations are all built in.</P>
          <P>It is for home cooks of every diet: vegetarian, vegan, eggless, gluten-free, dairy-free, nut-free, mustard-free, no onion-garlic, Jain, sattvic and many more, alongside non-vegetarian recipes from every region. You can also create your own recipes, keep them private or publish them for the community, plan meals, and build a shopping list from whatever is missing.</P>
          <UL items={[
            `${LIBRARY.length} built-in library recipes across ${COURSES.length} categories, plus community recipes from other cooks.`,
            `${INGREDIENTS.length} world ingredients organised in a 3-tier hierarchy by how you shop and store them — department (Produce; Grains, Legumes & Pasta; Proteins; Dairy & Alternatives; Spices, Herbs & Seasonings; Oils, Fats & Vinegars; Condiments & Sauces; Baking & Sweeteners; Nuts & Seeds; Canned, Jarred & Frozen) → functional group (Leafy Greens, Root Veg, Aromatics, Citrus, Berries…) → canonical ingredient, with synonyms so cilantro, garbanzo, aubergine and maida find coriander leaves, chickpeas, eggplant and all-purpose flour. Old category names (pantry, dairy, produce, spices, flours, herbs, bread, meat) still search. The catalogue was audited country by country across 195 countries — 438 unique ingredients added, none duplicated.`,
            "Fair match %: Tier 0 (water, salt, black pepper, basic cooking oil) is assumed in every kitchen and never counts as missing; Tier 1 common staples (butter, sugar, flour, basic spices) count at half weight and are labelled “staple”; Tier 2 core ingredients count fully. The fraction (like 7/9) stays plain, and close equivalents (ghee for butter, lime for lemon) can be offered as a clearly labelled swap — never one that breaks your dietary restrictions.",
            `${DIETARY.length} dietary restrictions, multi-selectable — recipes must satisfy every one you pick.`,
            "Real accounts: your recipes, ingredients, saved recipes, collections, meal plan and shopping list follow you across devices.",
          ]} />
        </>)}

        {section === "How to use" && (<>
          <H>How to use it, step by step</H>
          <UL items={[
            <><strong>Select ingredient pills.</strong> On the Recipes tab, browse by category (Pantry, Dairy, Produce, Spices, Flours, Herbs, Bread, Meat &amp; Seafood) or search {INGREDIENTS.length} ingredients. Tap everything you have at home.</>,
            <><strong>Read the % match.</strong> Recipes re-rank instantly. 7/9 · 78% means you have 7 of the 9 ingredients. 100% means you can cook it right now.</>,
            <><strong>Search.</strong> Search understands typos and dietary words — try “eggless vanilla cake”, “vegan chocolate cake”, “gluten free muffins”, “nut free cookies” or “mustard free curry”.</>,
            <><strong>Filter.</strong> Combine source, category, dish type, time, region and as many dietary restrictions as you need (see Filters &amp; search).</>,
            <><strong>Open a recipe.</strong> Tick ✓ “I have it” for anything you forgot to select — your match updates immediately and the item leaves your shopping list. Or tap “+ Shopping list” per missing ingredient, or add all missing at once.</>,
            <><strong>Scale servings</strong> with the − / + control; quantities (and shopping-list amounts) scale with it. Switch metric/imperial units, see substitutes and estimated nutrition, or start step-by-step Cooking Mode with timers.</>,
            <><strong>Create a recipe.</strong> Tap Create, add title, category, dish type, ingredients with quantities (search the world catalogue or add your own), method steps and an optional photo. Choose <strong>Private</strong> (only you) or <strong>Public</strong> (everyone, under Community). You can switch later.</>,
            <><strong>Sign up / sign in.</strong> Browsing is open to everyone. An account saves your created recipes, have-it ingredients, saved recipes, collections, meal plan and shopping list. At sign-up you receive a one-time <strong>recovery code</strong> — save it; it resets your password if you forget it.</>,
          ]} />
        </>)}

        {section === "Ingredients & categories" && (<>
          <H>Ingredient hierarchy: department → group → ingredient</H>
          <P>The catalogue holds {INGREDIENTS.length} ingredients from around the world, organised by how a cook shops and stores them — Tier 1 department, Tier 2 functional group, Tier 3 canonical ingredient — each with synonyms (cilantro → coriander leaves, garbanzo → chickpeas, aubergine → eggplant, maida → all-purpose flour, “hari mirch” → green chili) and a region tag. Butter and ghee sit in Oils, Fats &amp; Vinegars; eggs and tofu in Proteins; fresh herbs in Produce, dried herbs in Spices, Herbs &amp; Seasonings. Old category names (pantry, dairy, produce, spices, flours, herbs, bread, meat) still work in search:</P>
          <UL items={DEPARTMENTS.map((d) => <><strong>{d}</strong> — {INGREDIENTS.filter((i) => hierarchyOf(i).tier1 === d).length} ingredients ({groupsFor(d, INGREDIENTS).join(", ")})</>)} />
          <P>Every ingredient also carries a pantry staple tier (Tier 0 assumed/free: water, salt, black pepper, basic cooking oil — never counted as missing; Tier 1 common staples at half weight; Tier 2 core at full weight), dietary flags derived from the same rules as the 49 restrictions, a substitution group for close equivalents (unsalted butter ↔ salted butter ↔ ghee; lime ↔ lemon), and a default unit type (weight, volume or count) used for quantities and shopping-list merging by canonical ingredient.</P>
          <P>Every recipe ingredient maps to this catalogue, which is what makes pill matching, fraction + weighted percentage match, swap offers, check-have and shopping lists work on library, community and your own recipes alike.</P>
        </>)}

        {section === "Recipe categories & baked sections" && (<>
          <H>Recipe categories</H>
          <UL items={COURSES.map((c) => <><strong>{c}</strong> — {courseCounts.get(c) ?? 0} library recipes</>)} />
          <H>Baked sections</H>
          <P>Baking is organised so the things people bake most are easy to find by category, dish-type filter or search:</P>
          <UL items={[
            <><strong>Cookies</strong> ({courseCounts.get("Cookies") ?? 0}) — chocolate chip, oatmeal, peanut butter, shortbread, ginger snaps, sugar, snickerdoodle, biscotti, macarons, alfajores, coconut, jam thumbprint, plus eggless, vegan, gluten-free, dairy-free and nut-free versions.</>,
            <><strong>Biscuits</strong> ({dishCounts.get("Biscuits") ?? 0}) — both meanings, clearly labelled: Indian/British biscuits (jeera, nankhatai, atta, coconut, digestive-style, Osmania, Karachi fruit, ragi, Anzac) and American biscuits (buttermilk, cheddar herb, garlic butter, vegan, gluten-free).</>,
            <><strong>Muffins</strong> ({dishCounts.get("Muffins") ?? 0}) — blueberry, chocolate chip, banana, bran, corn, lemon poppy seed, carrot, pumpkin, double chocolate, eggless, vegan, gluten-free and savoury muffins.</>,
            <><strong>Cakes</strong> ({courseCounts.get("Cakes") ?? 0}) — vanilla sponge, chocolate, red velvet, carrot, lemon drizzle, coffee walnut, marble, banana, pineapple upside-down, black forest, cheesecakes, pound, fruit, tres leches, tiramisu-style, and eggless/vegan/gluten-free/dairy-free cakes.</>,
            <><strong>Loaves</strong> ({dishCounts.get("Loaf") ?? 0}, searchable as “loaf” and “loaves”) — banana, lemon, zucchini, pumpkin, carrot, marble, date &amp; walnut, tea loaf, eggless/vegan/gluten-free loaves, plus savoury herb-cheese, lentil and meatloaves.</>,
            <><strong>Energy bars</strong> ({dishCounts.get("Energy Bars") ?? 0}, searchable as “energy bar”) — baked oat, peanut butter, date &amp; nut, nut-free seed, chocolate, cranberry almond, protein-style, and eggless/no-bake bars (labelled as such).</>,
          ]} />
          <P>Every recipe is complete: ingredients with quantities mapped to the catalogue, category, dish type, cuisine/region, total time, servings, dietary flags and method steps. Each is a distinct dish — no duplicates or renamed copies; names and slugs are checked against the existing library before any batch is added.</P>
        </>)}

        {section === "Dietary restrictions" && (<>
          <H>Dietary restrictions</H>
          <P>All {DIETARY.length} restrictions are <strong>multi-select toggle chips</strong>: pick several at once (for example Vegan + Gluten-Free + Nut-Free + No Onion-Garlic) and only recipes satisfying <strong>all</strong> of them are shown. The active count and a clear-all option are always visible, and selections stay while you search and browse. The common ones are shown first; “More dietary filters” opens the full grouped list.</P>
          <P>Free-from tags are <strong>derived from each recipe's ingredients</strong>, so a recipe is never labelled safe when it contains the restricted ingredient. Coconut counts as a nut. Oats are treated as a gluten risk. Halal/Kosher tags are ingredients-based only and are <strong>not certified</strong>. Health tags (diabetic-friendly, keto, low-FODMAP…) are ingredient-based guides, not medical advice.</P>
          {DIETARY_GROUPS.map((group) => (
            <div key={group}>
              <h3 className="mt-4 font-display text-xl">{group}</h3>
              <UL items={DIETARY.filter((d) => d.group === group).map((d) => <><strong>{d.label}</strong> — {d.hint} ({LIBRARY.filter((r) => r.dietary.includes(d.id)).length} library recipes)</>)} />
            </div>
          ))}
          <P>When you create a recipe you can tick dietary flags too; any flag that contradicts your ingredients is automatically dropped so nobody is misled.</P>
        </>)}

        {section === "Filters & search" && (<>
          <H>Filters &amp; search</H>
          <UL items={[
            <><strong>Source:</strong> All recipes · My Recipes (yours, public and private) · Library (built-in) · Community (public recipes from other cooks). Plus a ♥ Saved toggle.</>,
            <><strong>Category:</strong> {COURSES.join(" · ")}.</>,
            <><strong>Dish type:</strong> {DISH_TYPES.join(", ")}.</>,
            <><strong>Time:</strong> under 15, under 30, under 60, or over 60 minutes.</>,
            <><strong>Cuisine / region:</strong> {REGIONS.join(", ")}.</>,
            <><strong>Dietary:</strong> multi-select, all must match (see Dietary restrictions).</>,
            <><strong>Ingredient pills:</strong> recipes rank by fraction + percentage match, then fewest missing.</>,
            <><strong>Search</strong> covers titles, cuisine, category, dish type, description, keywords, dietary labels and ingredient names, with typo tolerance (“egless canila cake” still finds eggless vanilla cake). Search and every filter combine.</>,
          ]} />
        </>)}

        {section === "Accounts, public & private" && (<>
          <H>Accounts, public &amp; private</H>
          <UL items={[
            "Sign up with name, email and a password of at least 8 characters. Passwords are stored only as strong one-way hashes (PBKDF2, 600,000 iterations).",
            "You receive a one-time recovery code at sign-up. Keep it safe: it resets your password without email. A reset also signs out all sessions and issues a new code.",
            "Email verification and emailed reset links are built (single-use, expiring, hashed tokens) and switch on when an email service is configured for the deployment — see Limitations.",
            "Private recipes are visible only to you — enforced on the server for listing, search, matching, saving, rating and editing, including by guessing recipe IDs.",
            "Public recipes appear under Community with your name; anyone can search, match, save, rate and review them. Switch visibility any time from the recipe page.",
            "Account page: change password, export all your data as JSON, verify email, and permanently delete your account and data.",
          ]} />
        </>)}

        {section === "Cooking tools" && (<>
          <H>Cooking tools</H>
          <UL items={[
            <><strong>Servings scaler</strong> — quantities and shopping amounts scale together.</>,
            <><strong>Metric / imperial</strong> — grams↔ounces/pounds, ml↔fl oz/cups, remembered on your device.</>,
            <><strong>Ingredient substitutes</strong> — toggle on the recipe page for swaps (including nut-free, dairy-free and no-onion-garlic alternatives).</>,
            <><strong>Cooking mode</strong> — one big step at a time, progress bar, and one-tap timers detected from the step text, with vibration when time is up.</>,
            <><strong>Nutrition</strong> — estimated kcal, protein, carbs and fat per serving, with the ingredient coverage shown. Estimates only.</>,
            <><strong>Photo upload</strong> — JPEG/PNG/WebP up to 8 MB on your own recipes, resized automatically.</>,
            <><strong>Print / share</strong> — print a clean recipe page or share the full text (ingredients + method) through your device's share sheet or clipboard.</>,
            <><strong>Shopping list</strong> — grouped by ingredient category with quantities; copy, share or print it; tick items off as you shop.</>,
          ]} />
        </>)}

        {section === "Collections, planner & leftovers" && (<>
          <H>Collections, meal planner &amp; leftovers</H>
          <UL items={[
            <><strong>Favourites &amp; collections</strong> — save any recipe with ♥, and organise recipes into named collections from the Plan tab or a recipe page.</>,
            <><strong>Meal planner</strong> — plan breakfast, lunch, dinner and snacks for the next 7 days; tap a planned meal to open it, and send its missing ingredients to your shopping list.</>,
            <><strong>Shopping list from recipes</strong> — on the Shopping tab, pick recipes you want to make from search, saved, meal planner or recommendations, set servings for each, and get one combined list: same ingredients merged, quantities converted (g/kg, ml/l, counts), what you already have subtracted, grouped by department. Tick off, edit quantities, remove items, share/print/copy, add it to your main shopping list, or save it as a named list on your account. Adding missing ingredients from a single recipe still works as before.</>,
            <><strong>Weekly schedule & meal prep</strong> — on the Plan tab, schedule breakfast/lunch/dinner/snack for the whole week (Mon–Sun) from search, saved or recommendations, with servings per meal and dietary filters. Copy a whole week, swap meals, change or remove them. Then generate the week's combined shopping list, and after shopping follow the meal-prep plan: wash/chop, soak/ferment, marinate, cook grains, make batters/sauces/components, portion and store with fridge/freezer and use-by guidance, night-before and cooking-day sessions, estimated times, and a tick-off checklist saved to your account. Share/print the prep plan and turn on reminders where your device supports them.</>,
            <><strong>Free & Premium</strong> — Free keeps the full library, matching, dietary filters, recipes, planner and shopping. Premium (being prepared for launch, Stripe test mode first — no payment is taken in this beta) adds up to 50 collections, advanced exports, priority support and the Developer API starter quota. Prices are announced at launch; testers may receive Premium by admin grant. See Plans on the Account tab.</>,
            <><strong>Leftovers &amp; expiry</strong> — set expiry dates on ingredients you have; “Use it up” suggests recipes that use what's expiring soonest, ranked by your match.</>,
            <><strong>Barcode scanning</strong> — on devices/browsers that support it, scan a product barcode to add an ingredient; otherwise type the name (manual fallback always works).</>,
            <><strong>Offline</strong> — your saved recipes, shopping list and last-seen state are cached on the device, so they stay readable without a connection. Changes sync when you're back online.</>,
            <><strong>Languages</strong> — interface in English, Español, Français, हिन्दी and ગુજરાતી (core screens; recipe content stays in its original language). Choose below.</>,
          ]} />
          <div className="mt-4">
            <label htmlFor="lang-select" className={labelCls}>Interface language</label>
            <select id="lang-select" value={props.lang} onChange={(e) => props.setLang(e.target.value as Lang)} className={inputCls}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
        </>)}

        {section === "Ratings, reviews & moderation" && (<>
          <H>Ratings, reviews &amp; moderation</H>
          <UL items={[
            "Signed-in cooks rate any library or public recipe 1–5 stars and can write a review; averages show on recipe cards and pages.",
            "Report any public recipe that is unsafe, spam or copied. Three distinct reports automatically hide it (back to private) until review.",
            "Admins get a moderation view (on the Account tab) to dismiss reports, hide recipes or delete them, plus aggregate usage stats and a data backup export. Admin access is granted by the operator in the database — there is no self-service admin.",
            "Analytics are privacy-respecting aggregates only (counts of views/searches/opens) — no personal data, no tracking across sites.",
          ]} />
        </>)}

        {section === "SEO & sitemap" && (<>
          <H>SEO &amp; sitemap</H>
          <P>Site title: <strong>{SITE_TITLE}</strong></P>
          <P>Meta description: <strong>{SITE_DESCRIPTION}</strong></P>
          <UL items={[
            "Matching Open Graph and Twitter title/description on every page; one clear H1 with semantic headings; descriptive image alt text.",
            "Unique title + meta description per public page, category and recipe (recipe name, dietary flags, cuisine, dish type, time), generated from the recipe itself.",
            "Recipe structured data (schema.org Recipe JSON-LD) for library and public recipes, including ingredients, instructions, yield, time, dietary suitability and aggregate ratings.",
            "Canonical URL on every page; private recipes and account pages are noindex and excluded from the sitemap.",
            "robots.txt references the sitemap and disallows account/shopping/planner paths.",
          ]} />
          <P>The sitemap lists the home page, documentation, every category / dish-type / cuisine / dietary landing page, and every library and public community recipe with last-modified dates ({publicCount} public recipes right now). Regenerate it whenever public recipes are added, removed or switched between public and private — it is built from live data, so private recipes can never slip in. Set your deployment domain, then download both files to your web root:</P>
          <div className="mt-3 space-y-2">
            <label htmlFor="base-url" className={labelCls}>Deployment base URL</label>
            <input id="base-url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className={inputCls} placeholder="https://your-domain.example" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={downloadSitemap} className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)]">Download sitemap.xml</button>
              <button type="button" onClick={() => { downloadText("robots.txt", buildRobotsTxt(baseUrl)); props.showNotice("robots.txt downloaded."); }} className="rounded-full border border-[var(--border)] px-5 py-2.5 font-extrabold">Download robots.txt</button>
            </div>
          </div>
        </>)}

        {section === "Architecture (MVC)" && (<>
          <H>Architecture (MVC)</H>
          <P>One codebase, structured so it can deploy to different platforms without a rewrite:</P>
          <UL items={[
            <><strong>Models</strong> (client/src/models) — Recipe, Ingredient, dietary derivation, unit conversion, substitutes, nutrition, interface languages. Pure TypeScript, no React, no network.</>,
            <><strong>Views</strong> (client/src/views) — React components only: home/pills/filters, recipe detail, cooking mode, create form, shopping, planner, account, documentation. Data arrives via props.</>,
            <><strong>Controllers</strong> (client/src/controllers) — typo-tolerant search, ingredient matching + percentage, and all filters as pure functions over models.</>,
            <><strong>Services</strong> (client/src/services) — the only platform-specific layer: how the client talks to the backend, session storage, SEO/sitemap generation. Swap this module for REST or a Capacitor plugin and nothing else changes.</>,
            <><strong>Data</strong> (client/src/data) — the {INGREDIENTS.length}-ingredient world catalogue and the {LIBRARY.length}-recipe library.</>,
            <><strong>Server</strong> (server/src) — schema (accounts, sessions, user recipes with visibility, inventory, shopping, saved, ratings, reports, collections, meal plan, analytics) and action controllers enforcing auth, ownership, visibility, rate limits and validation.</>,
          ]} />
        </>)}

        {section === "Deployment" && (<>
          <H>Deployment: phone, tablet, iPhone/iPad &amp; web</H>
          <UL items={[
            <><strong>Web / PWA</strong> — static client build plus the actions API. Phone-first responsive layout: bottom navigation and large touch targets on phones, multi-column grid on tablets/desktops, safe-area insets for iPhone notch/home indicator. Add a web-app manifest and icons at the hosting layer for installable PWA behaviour (iOS “Add to Home Screen”, Android install prompt); theme colour and mobile-web-app meta are already declared.</>,
            <><strong>Phone &amp; tablet website</strong> — the same MatchMyFridge website (MatchMyFridge.com at launch) works on phones, tablets and computers; it can be added to a home screen like a shortcut. Only services/api.ts changes per deployment environment.</>,
            <><strong>Another backend</strong> — reimplement the action contract (auth, getState, recipe CRUD, inventory, shopping, ratings, collections, planner…) on any stack; the client depends only on that contract.</>,
            <><strong>SEO on deployment</strong> — set the canonical domain, publish the generated sitemap.xml and robots.txt at the web root, and regenerate the sitemap as public recipes change. For full crawler rendering of recipe pages, pre-render or server-render the public routes at the hosting layer; titles, meta and JSON-LD are already generated per recipe.</>,
            <><strong>Daily library growth</strong> — new recipe batches (50+ per day) are added as data files after a uniqueness check against existing names/slugs, rotating cuisines, categories, baked sections and dietary variants. Regenerate the sitemap after each batch.</>,
          ]} />
        </>)}

        {section === "Security & privacy" && (<>
          <H>Security &amp; privacy</H>
          <UL items={[
            "Passwords: PBKDF2-HMAC-SHA256, 600,000 iterations, unique salt per account; older hashes upgrade automatically at sign-in. Constant-time comparison; unknown emails take the same time as wrong passwords.",
            "Sessions: random 256-bit tokens, stored only as hashes, 30-day expiry, deleted on sign-out and on password reset.",
            "Rate limiting: sign-in failures, sign-ups, password resets and recovery attempts are throttled per email. Recipe creation is capped per account.",
            "Authorization: every action checks ownership. Nobody can read, edit, delete, re-publish, save or rate another person's private recipe — including by guessing IDs. Inventory, shopping, saved, collections and meal plan are account-scoped.",
            "Input validation: strict schemas and length limits on every action; recipe colours are validated hex; photos are type/size checked and resized. Output is rendered through React's escaping, and JSON-LD escapes “<”, so recipe text cannot inject markup (XSS).",
            "CSRF: state-changing actions authenticate with a bearer token in the request body, not cookies, so cross-site form posts cannot act as you.",
            "Secrets: no secrets ship to the client; password hashes, salts, session hashes and recovery hashes never leave the server. Exports and admin backups exclude all password material.",
            "Errors are plain-language and reveal no internals. Sign-in and reset responses do not reveal whether an account exists.",
            "Indexing: private recipes and account pages are noindex and excluded from sitemap.xml and robots.txt allowances.",
            "Headers/CSP are set by the hosting platform; on a public deployment, serve a strict Content-Security-Policy, HSTS and X-Content-Type-Options at that layer.",
            "Dependencies are the platform's reviewed set; keep them updated at deployment and re-run this review after upgrades.",
          ]} />
        </>)}

        {section === "Privacy policy" && (<>
          <H>Privacy policy</H>
          <P>Last updated 17 December 2026. This policy describes MatchMyFridge as built; the operator of a public deployment should add their legal name and contact details before launch.</P>
          <UL items={[
            <><strong>What we store:</strong> your name and email, a one-way hash of your password, recipes you create (with their public/private choice), your have-it ingredients and expiry dates, shopping list, saved recipes, collections, meal plan, ratings and reviews, and reports you send.</>,
            <><strong>What we don't store:</strong> your plain password, payment details, precise location, or advertising identifiers. Analytics are aggregate counts only (views, searches, recipe opens) with no personal data.</>,
            <><strong>Public content:</strong> recipes you mark Public, your display name, and your ratings/reviews are visible to everyone. Private recipes are visible only to you.</>,
            <><strong>Your controls:</strong> export everything as JSON, delete your account and all its data permanently, switch any recipe between public and private, and change your password — all from the Account tab.</>,
            <><strong>Sharing:</strong> your data is not sold. It is processed only to run the app (hosting/database providers acting as processors).</>,
            <><strong>Retention:</strong> data is kept until you delete it or your account. Deleted accounts remove recipes, lists, ratings, collections and sessions immediately.</>,
            <><strong>Children:</strong> accounts are for people old enough to consent under local law; parents should supervise younger cooks.</>,
          ]} />
        </>)}

        {section === "Terms" && (<>
          <H>Terms of use</H>
          <UL items={[
            "Use the app for personal cooking. Recipes are provided for home use; check ingredients, temperatures and timings with your own judgement.",
            "You own the recipes you create. By marking a recipe Public you grant other users permission to view, cook from, save and rate it inside the app.",
            "Don't publish content that is unsafe, unlawful, spam, or copied from others without permission. Reported recipes may be hidden or removed; repeat abuse may close an account.",
            "Dietary, nutrition and allergen information is a guide derived from ingredients — it is not medical advice and not a guarantee. See the allergen disclaimer.",
            "The service is provided “as is” without warranties; to the extent the law allows, the operator is not liable for losses from using recipes or from downtime.",
            "These terms may be updated; continued use after an update means you accept the new terms.",
          ]} />
        </>)}

        {section === "Allergen disclaimer" && (<>
          <H>Allergen disclaimer</H>
          <P>Allergy and dietary tags in this app are worked out from the ingredient lists shown, using conservative rules (for example, coconut counts as a nut, and oats count as a gluten risk). They are a starting point, <strong>not a guarantee</strong>:</P>
          <UL items={[
            "Manufactured ingredients (sauces, spice mixes, stocks, breads) vary by brand and may contain allergens or traces not shown here. Always read labels.",
            "Cross-contact can happen in your kitchen, in shops and in factories — no recipe here can certify a dish as allergen-free.",
            "Community recipes are written by other cooks; their ingredient lists may be incomplete.",
            "If you have a food allergy or coeliac disease, check every ingredient yourself and, when in doubt, don't eat it. Seek medical advice for your own situation.",
          ]} />
        </>)}

        {section === "Beta testers & known issues" && (<>
          <H>Beta testers &amp; known issues</H>
          <P>Testers come before launch. The plan: <strong>20–30 testers</strong> in round one, mixed dietary needs (eggless/vegan bakers, gluten-free, dairy-free, nut-free, mustard-free, no-onion-garlic and Jain cooks, vegetarian and non-vegetarian home cooks, busy parents, beginners and experienced bakers) across Android, iPhone and tablet, including some less-technical users. <strong>Two tester rounds</strong> run before any pre-launch items.</P>
          <UL items={[
            "Onboarding lives on the Account tab: welcome, allergen double-check warning, a guided task checklist (sign up/in, ingredient % match, search eggless vanilla cake, combine dietary restrictions, check-have vs shopping list, create private then public, baked sections, phone usability) and a short survey.",
            "The Report / Feedback button is on every screen: category, screen, steps, expected vs actual, severity, optional screenshot; device/browser and app version attach automatically. Reports save for admin triage (new → reviewing → fixed / wontfix).",
            "Tester accounts carry a 🧪 Beta tester badge; admins manage the tester list from the Account tab. The app version/build shows in the footer, account and every report.",
            <><strong>Known issues in this beta:</strong> email verification/reset emails need a mail service configured (recovery code works today); barcode scanning depends on the device browser; nutrition and cost-per-serving are estimates; recipe photos are stored resized with the recipe; interface languages cover core screens, recipe content stays in its original language.</>,
          ]} />
        </>)}

        {section === "Launch checklist" && (<>
          <H>Launch checklist</H>
          <P>Brand: MatchMyFridge (domain MatchMyFridge.com, to be bought right before launch). Tagline: “What should I cook today? Cook from what you have. No more wastage.” MatchMyFridge wordmark and logo mark in warm cream, tomato red and basil green, used in the header, icon and social cards.</P>
          <UL items={[
            "Before launch: two beta-tester rounds complete, blocker bugs fixed, allergen labels spot-checked with testers, privacy policy/terms reviewed with the operator's legal name and support email added.",
            "Before launch: buy MatchMyFridge.com and point it at the public deployment (not bought yet, by decision). Parked for later (not built in this beta): public deployment setup beyond the domain, Google/Apple sign-in, grocery-store ordering integration, and premium payments. The Free/Premium plan structure exists in the app; no payment is taken.",
            "Store listing draft (parked for later) — Name: MatchMyFridge. Subtitle: What should I cook today? Description: Select ingredients you have and see worldwide recipes ranked by match, like 7/9 ingredients, 78% match. 49 dietary restrictions together — eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free, no onion-garlic, Jain — deep eggless baking, missing ingredients to your shopping list or tick I have it, make-it-yourself components, Ingredient and Chef's Encyclopedia, private/public recipes and smart recommendations. Cook from what you have. No more wastage. Keywords: recipes from ingredients, ingredient match, eggless, vegan, gluten free, Jain, no onion garlic, meal planner, shopping list.",
            "Screenshot plan for the website (phone + tablet): 1) ingredient pills with % match results, 2) dietary multi-select filters, 3) eggless vanilla cake recipe with check-have/shopping, 4) Cookies/Cakes baked sections, 5) cooking mode with timer, 6) meal planner and household list.",
            "Privacy-label data inventory: account name/email (account), user recipes/photos (user content), inventory/shopping/meal plan (app functionality), ratings/comments/reports/feedback (user content, moderation), aggregate usage counts (analytics, no personal data). No tracking, no data sold, no third-party ads.",
            "Performance for daily growth: recipe cards paginate (48 at a time with Show more), search haystacks are indexed and cached per recipe, ingredient pills paginate, and filtering runs in memory — the library can grow by 50 unique recipes a day and stay fast on a phone.",
          ]} />
        </>)}

        {section === "Household, import & community" && (<>
          <H>Household, import &amp; community</H>
          <UL items={[
            <><strong>Household sharing:</strong> create a household on the Plan tab, share the invite code, and members share one pantry view and shopping list with owner/member roles. Only members can see or change them; private recipes stay private.</>,
            <><strong>Import a recipe:</strong> in Create Recipe, paste a source link and the recipe text (copied, or typed from a photo/screenshot). It is split into title, ingredients and steps for your review before saving, with the source credit kept.</>,
            <><strong>Remix:</strong> any library or public recipe can be forked into your own editable private copy, keeping the original creator/source credit. Your edits keep a version history.</>,
            <><strong>Comments &amp; follows:</strong> ask questions on public recipes (moderated, rate limited) and follow creators you like.</>,
            <><strong>Voice input:</strong> tap the microphone beside ingredient search and say an ingredient, where the browser supports speech recognition; typing always works.</>,
            <><strong>Pantry quantities &amp; reminders:</strong> add quantity notes and expiry dates on the Plan tab; use-soon suggestions and optional device notifications warn before food expires.</>,
            <><strong>Enquiry / suggest a missing item:</strong> the “Can't find it? Suggest it” button in the footer and on empty search results opens a form (name, email, type — missing ingredient/recipe/category, feature, general enquiry, bug — item name, category/cuisine, details, optional photo). Signed-in details prefill; guests are validated and rate limited. Submissions save for admin review (new → reviewing → added/declined), repeated requests for the same item are counted together, and you get a thank-you confirmation.</>,
            <><strong>Create your own ingredients:</strong> “+ Create ingredient” beside ingredient search, inside Create Recipe, and on the Account tab. Name, category (Pantry/Dairy/Produce/Spices/Flours/Herbs/Bread/Meat &amp; Seafood), subcategory/region, other-language aliases, unit type and dietary/allergen flags with a “not sure” option that never certifies free-from status. Existing catalogue matches are suggested first. Custom ingredients save privately to your account, work immediately as pills in inventory/pantry, shopping, matching and recipes, and can be submitted for public catalogue review (admin approve/merge/decline). Deleting one never breaks recipes using it.</>,
            <><strong>Spice Blends / Masalas:</strong> every blend ingredient (garam masala, pav bhaji masala, chaat masala, sambar and rasam powders, biryani/tandoori/kitchen king/chole/rajma/dhansak/goda masalas, panch phoron, curry powder, shawarma, taco, Italian seasoning, herbes de Provence, Chinese five spice, shichimi togarashi, baharat, ras el hanout, berbere, jerk, Cajun, pumpkin spice, chai masala and more) has its own make-at-home recipe with whole spices, quantities, roast/grind/cool method, yield and storage life, with mustard/sesame/onion/garlic flags derived from its ingredients. In any recipe using a blend, “make it at home” links to the blend and shows how many whole spices you already have; missing spices use the same check-have/shopping flow. Create your own blend as a Spice Blends recipe (public/private) plus a matching custom ingredient. Blends are part of the daily unique-recipe rotation.</>,
            <><strong>Ingredient encyclopedia:</strong> every catalogue ingredient has its own info page — tap “📖 Ingredient encyclopedia” beside the ingredient pills or “ⓘ info” next to any ingredient in a recipe; browse by category/region or search by name, other-language alias or origin. Pages cover origin and history, where it grows or is produced, growing conditions and season, varieties, flavour and aroma, texture, nutrition highlights, careful health notes (no medical claims), dietary/allergen flags, selecting, storage and shelf life, preparation, uses and cuisines, pairings, substitutes, safety, fun facts, and recipes using it with your % match. Chillies show Scoville heat ranges with a mild-to-extreme meter, fresh vs dried notes and how to reduce heat; flours show protein/gluten strength, cheeses milk and ageing, rice grain/starch, oils smoke point, sweeteners sweetness and leaveners strength. Where details vary by variety the page says so. Each ingredient page has a unique SEO title/description and is in the sitemap.</>,
            <><strong>Source credit, tested badge, allergen status:</strong> creators add source credit and confirm copyright before publishing; a recipe is only badged tested when its creator marks it self-tested, and allergen labels are ingredient-derived, never certified.</>,
          ]} />
        </>)}

        {section === "Copyright & our library" && (<>
          <H>Copyright check — before adding</H>
          <P>Every recipe is copyright-checked before it is added. Dish names and ingredient lists are facts; the written method, description and photos are protected expression, so they must be your own words or used with permission.</P>
          <UL items={[
            <><strong>Rights declaration.</strong> When you create a recipe you declare its basis: your own original, family/traditional, adapted with permission or rewritten, public domain, or a credited remix of a MatchMyFridge recipe.</>,
            <><strong>Source credit</strong> is required for adapted, public-domain and remix recipes, and shown on the recipe page.</>,
            <><strong>Photo rights.</strong> If you add a photo, you confirm it is yours or you have permission to publish it.</>,
            <><strong>Near-verbatim scan.</strong> Your wording is compared with existing recipes before saving; text that is 85% or more identical to another cook's recipe is blocked, and 55% or more warns you. A private credited remix is allowed with a warning, but publishing it still requires your own wording.</>,
            <><strong>Imports</strong> must be rewritten in your own words and re-confirmed before they can be saved.</>,
            <><strong>Reports.</strong> Community recipes can be reported for copied content; reports are moderated and repeat problems are hidden.</>,
          ]} />
          <H>Our own library decision</H>
          <P>MatchMyFridge builds its own library. We do not scrape, copy or license competitor recipe libraries (such as SuperCook, BigOven, Edamam, Spoonacular, Tarla Dalal or Tasty). The library grows with original-wording, copyright-checked, unique recipes — at least 50 new recipes every day, each checked for duplicates against the existing library first.</P>
          <P>Regional coverage is a priority: Gujarati (dal dhokli, khaman, handvo, undhiyu, thepla…), Punjabi (sarson da saag, chole bhature, dal makhani, Amritsari kulcha…) and South Indian (dosa, idli, sambar, avial, bisibelebath, Chettinad and Kerala dishes…) collections are in the collection filter, searchable by common spellings — “dal dhokli”, “daal dhokli” and “dal dhokali” all find Dal Dhokli.</P>
        </>)}

        {section === "Connected recipes & serving" && (<>
          <H>Connected recipes</H>
          <P>Components link to their own make-your-own recipes, the same way spice blends always have: dosa links to dosa batter, idli to idli batter, uttapam and paniyaram to batter, masala dosa also to sambar and coconut chutney, and vada to sambar and chutney. The pattern covers pizza, pasta, bread and naan dough, paneer, chenna, khoya, yogurt/curd, ghee, coconut milk, tamarind and ginger-garlic paste, tomato sauce, pesto, mayonnaise, ketchup, jam, stock, curry paste, tortillas, samosa pastry, pastry sheet, frosting, caramel and condensed milk.</P>
          <UL items={[
            "On a recipe page, each component ingredient offers “buy it ready” or “make your own”, with your match for the component's own ingredients.",
            "Missing component ingredients can be ticked ✓ “have it” or added to your shopping list right there, updating your match.",
            "Resting and fermentation time is shown separately, with the total time — batter fermentation never hides inside the cooking time.",
            "Pastry sheet (homemade puff pastry sheet) is its own connected recipe and ingredient, linked from veg puff, paneer puff, aloo puff, khari, cream roll, palmiers and turnovers, with a clearly labelled vegan version.",
            "When you create a recipe, you can link your own or public component recipes and add serving suggestions.",
          ]} />
          <H>Serving suggestions</H>
          <P>Every recipe page suggests what to serve with it — toppings, sides, breads and rice, salads, chutneys and raita, drinks, garnish and plating ideas, and occasions. Suggestions respect the recipe's dietary flags: dairy-free pancakes get maple syrup, berries, fresh fruit and coconut yogurt (nut butter labelled); dosa gets sambar, chutney and filter coffee; dal dhokli gets optional ghee (labelled dairy), papad and chaas. Serving items that are recipes link as connected recipes; serving ingredients can be checked off or added to your shopping list.</P>
          <H>Pastries, pancakes, mug cakes & flavours</H>
          <P>Pastries sit with the baked sections (croissants, danish, eclairs, tarts, baklava, Indian bakery puffs, khari, cream rolls, savoury pies and empanadas), Pancakes cover classic, eggless, vegan, gluten-free, souffle, crepes and savoury chilla/pajeon/okonomiyaki, and Microwave Mug Cakes are single-serving cakes with mug size, wattage timings, resting time and doneness signs. A real variety of recipes satisfy gluten-free, eggless and dairy-free all at the same time across cakes, cookies, muffins, loaves, pancakes, mug cakes, pastries, breads, mains, snacks and desserts, in many flavours — vanilla to paan, thandai, filter coffee and jaggery. For coeliac safety, use certified gluten-free flours and clean equipment; cross-contamination matters.</P>
        </>)}

        {section === "Chef's Encyclopedia" && (<>
          <H>Chef's Encyclopedia of cooking techniques</H>
          <P>Technique words inside recipe steps — blanch, temper/tadka, sauté, roast, grill, steam, pressure cook, ferment, proof, knead, fold, whip, whisk, cream butter, caramelize, deglaze, braise, simmer, boil, poach, fry, stir-fry, marinate, brine, pickle, smoke, bake, broil, toast spices, grind, sieve, julienne, dice, mince, chiffonade, zest, reduce, emulsify, temper chocolate, bloom yeast/gelatin, rest dough, laminate, blind bake, pipe, glaze, rest batter and flip pancakes — link to a technique page.</P>
          <P>Each page explains what the technique is, why chefs do it, step-by-step how, temperatures and timings, equipment, signs it is done, common mistakes and fixes, safety, variations, cuisines and dishes that use it, related techniques, and recipes using it. The blanching page covers colour, texture and flavour, salted water, a timing chart for common vegetables including spinach, the ice bath, draining and squeezing spinach, and freezing preparation. The index is browsable and searchable from the Recipes tab, and every technique has its own SEO title, description and sitemap entry. Original wording, copyright-checked like everything else.</P>
        </>)}

        {section === "Recommendations & privacy" && (<>
          <H>Recommended for you</H>
          <P>Recommendations are computed from your own signals: selected ingredient pills and inventory, dietary restrictions, recipes you viewed, saved, cooked and rated, recipes you created, favourite cuisines, categories and flavours, your usual cooking time, shopping list, serving pairings, season and time of day. Sections include best matches with what you have, almost there (1–2 missing), because you liked a recipe, complete the meal, try something new, and use it up before it expires. Every recommendation explains why in plain words.</P>
          <UL items={[
            "Hard rule: a recipe that violates your selected dietary restrictions or allergies is never recommended.",
            "Another user's private recipes are never recommended — only the library, public recipes and your own.",
            "Sections are kept diverse, and Refresh, “More like this” and “Not interested” teach the engine per account.",
            "Guests get recommendations from their current selection only; cold-start picks are popular and seasonal.",
            "Privacy: turn personalisation off or clear your recommendation history any time in Account → Recommendations & privacy. No external AI service is used; scoring runs in the app's controller layer.",
          ]} />
        </>)}

        {section === "Developer API" && (<>
          <H>Developer API & API key generator</H>
          <P>MatchMyFridge is built API-ready so it can be sold as a developer product later. The versioned REST API (<code>/api/v1</code>) is separate from the views, with stable IDs/slugs, pagination and consistent JSON errors: recipe search by ingredients and match %, recipe detail, serving suggestions, ingredients encyclopedia, dietary filters, Chef's Encyclopedia techniques and recommendations.</P>
          <UL items={[
            <><strong>API key generator</strong> (Developer API page): name, test/live environment, scopes, expiry and optional IP/domain restrictions. The key is shown once; only its hash and prefix are stored.</>,
            <><strong>Plans & quotas:</strong> Free/Test, Starter, Growth and Enterprise monthly call limits, per-key rate limiting, usage metering and over-limit (429) responses. Paid plans open at launch; free/test keys work now.</>,
            <><strong>Security:</strong> keys never belong in frontend code or logs, HTTPS only, audit log, rotate/revoke any time. Private user recipes and personal data are never exposed — only library and explicitly public/licensed content.</>,
            <><strong>Portable:</strong> the API layer is independent of the hosting platform, configured by environment, and documented with endpoints, examples, authentication, errors, terms and a changelog/versioning policy on the Developer API page.</>,
          ]} />
        </>)}

        {section === "Limitations" && (<>
          <H>Known limitations</H>
          <UL items={[
            <><strong>Email delivery</strong> needs a configured email service (SMTP/API provider) at deployment. Verification and reset tokens are generated, hashed, single-use and expiring today; sending them switches on with that service. Until then, the recovery code resets passwords without email.</>,
            <><strong>Barcode scanning</strong> depends on the device/browser BarcodeDetector API; where unsupported, manual ingredient search is the fallback. Barcodes identify the product code only — you confirm the ingredient.</>,
            <><strong>Offline</strong> covers reading cached saved recipes/shopping/state; creating or editing needs a connection to sync to your account.</>,
            <><strong>Nutrition</strong> is estimated from common-ingredient data and approximate quantities; coverage is shown per recipe.</>,
            <><strong>Photos</strong> are stored resized with the recipe; very large libraries of photos should move to object storage at scale.</>,
            <><strong>Languages</strong> cover core interface screens; recipe content and long documentation remain in their original language.</>,
            <><strong>Admin</strong> is granted by the operator in the database (is_admin flag); there is deliberately no self-service admin sign-up.</>,
          ]} />
        </>)}

        {section === "Changelog" && (<>
          <H>Changelog</H>
          <h3 className="mt-3 font-display text-xl">19 December 2026 — daily batch: 60 new unique recipes</h3>
          <UL items={[
            `Library grew from 1,203 to ${LIBRARY.length} recipes (+60 new unique dishes) and ${INGREDIENTS.length} world ingredients (+4: taro/dasheen leaves, purple corn, keluak and lumpia wrappers, each with 3-tier hierarchy, synonyms, dietary flags and an encyclopedia entry). Every recipe was written in original words and copyright-checked before adding — traditional dish names and plain ingredient facts only, no copied text, headnotes or photos, and no brand names in titles.`,
            "Uniqueness checked against the full library first: no duplicate names or slugs, and no renamed or near-duplicate variants — each dish has its own ingredient combination and method (closest new wording similarity 10%).",
            "Rotation leaned into other under-represented kitchens after yesterday's African/Middle Eastern/Mediterranean batch: Latin American and Caribbean (15 — ají de gallina, papa a la huancaína, cochinita pibil, sancocho, mofongo, congrí, picadillo, ackee and saltfish, curry goat, doubles, callaloo, vatapá, tembleque, plantain muffins, chicha morada), Eastern European and Caucasus (17 — holubtsi, pelmeni, syrniki, Olivier salad, shchi, bigos, lecsó, ćevapi, cepelinai, cherry varenyky, pryaniki, makowiec, khinkali, lobio, satsivi, adjika, churchkhela), Central Asian (10 — plov, lagman, samsa, beshbarmak, ashlyam-fu, qurutob, Armenian harissa, qutab, baursak, shashlik) and Filipino/Indonesian/Pacific (18 — pancit canton, lumpia shanghai, tinola, sisig, laing, puto, turon, ube halaya, soto ayam, opor ayam, sayur asem, martabak manis, dadar gulung, rawon, jamu, polvorón, lapis legit, haupia), across 17 courses including muffins, cookies, biscuits, a loaf, a layer cake, pancakes, pastries, breads and a spice paste.",
            "Dietary variants throughout — 32 vegetarian / 28 non-vegetarian, with eggless (44), vegan (17), gluten-free (31), dairy-free (40), nut-free (41), mustard-free (59) and no-onion-garlic (19) — tags derived from ingredients so free-from claims are never overstated.",
            "Sitemap (2,607 URLs), search, filters and the Developer API snapshot regenerated from the public library; private recipes stay out of indexing as always.",
          ]} />
          <h3 className="mt-4 font-display text-xl">18 December 2026 — daily batch: 57 new unique recipes</h3>
          <UL items={[
            "Library grew from 1,146 to 1,203 recipes (+57 new unique dishes) and 1,177 world ingredients (+1: dried limes/loomi, for ghormeh sabzi, with hierarchy and encyclopedia entry). Every recipe was written in original words and copyright-checked before adding — traditional dish names and plain ingredient facts only, no copied text, headnotes or photos, and no brand names in titles.",
            "Uniqueness checked against the full library first: no duplicate names or slugs, and no renamed or near-duplicate variants — each dish has its own ingredient combination and method (closest new wording similarity 7%).",
            "Rotation leaned into under-represented kitchens: African (19 — waakye, domoda, kuku paka, matoke, ndole, sosaties, gomen, sukuma wiki, ugali, puff puff, chin chin, mandazi, melktert, koeksisters), Middle Eastern (13 — ghormeh sabzi, zereshk polo, lahmacun, simit, mercimek çorbası, çılbır, kuku sabzi, maamoul, barazek, doogh, sekanjabin, toum), Mediterranean (8 — dolmades, tiropita, keftedes, fasolada, briam, pastitsio, pasteli, olive oil citrus loaf), Southeast Asian (10 — larb gai, arroz caldo, sinigang, bicol express, bun cha, mee goreng, roti canai, klepon, bibingka, cendol) and East Asian (dakgalbi, nikujaga, oyakodon, gomashio), across 19 courses including cookies, biscuits, energy bars, loaves, cakes, pastries, pancakes, spice blends and a preserved-lemons component.",
            "Dietary variants throughout — 38 vegetarian / 19 non-vegetarian, with eggless (47), vegan (21), gluten-free (33), dairy-free (41), nut-free (43), mustard-free (57) and no-onion-garlic (24) — tags derived from ingredients so free-from claims are never overstated.",
            "Sitemap (2,543 URLs), search, filters and the Developer API snapshot regenerated from the public library; private recipes stay out of indexing as always.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — full-width layout, header sign-in, footer Developer API</h3>
          <UL items={[
            "Sign in now sits in the header next to the MatchMyFridge name; the Developer API option lives in the footer only.",
            "The page now uses the full width on tablet and desktop (comfortable side padding, extra grid columns for encyclopedias and the meal planner). All recipe filters — search, sort, veg/non-veg, source, category, cuisine, collection, dish type, time, dietary restrictions, equipment, difficulty, spice and budget — live in a left sidebar on tablet/desktop and a left drawer behind a Filters button on phone, with an active-filter count and Clear all. Every dropdown list (sort, category, cuisine, collection, dish type, time, equipment and the rest) is alphabetical A–Z, and sorting includes Name A–Z and Name Z–A.",
            "Paneer Butter Masala fixed: cashews are now in the ingredient list and method, matching its tomato-cashew gravy description, so it is no longer tagged nut-free.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — Indian sweets &amp; desserts (mithai)</h3>
          <UL items={[
            `Library grew from 1,062 to 1,146 recipes (+84 new Indian sweets) and 1,176 world ingredients (+5 sweet ingredients: black rice, ash gourd, sugar palm fruit, milk powder and chhena). Dish names came from the Wikipedia list of Indian sweets and desserts; every recipe was written in original words and copyright-checked before adding — names and plain ingredient facts only, no copied text or photos.`,
            "North, East, South, West and pan-Indian mithai: kaju katli, motichoor laddu, ras malai, cham cham, chhena poda, ada pradhaman, obbattu, bebinca, anarsa, patoleo and more. Sweets already in the library (gulab jamun, jalebi, falooda, mysore pak, shrikhand…) were checked first and not duplicated. Ingredients stay in the code catalogue, as before.",
            "New Indian Sweets & Mithai collection in the Collection filter; dietary tags (eggless, vegan, gluten-free, dairy-free, nut-free, no onion-garlic, Jain) derived from ingredients for every sweet. Bebinca contains egg and is tagged so.",
            "Sitemap, search, filters and the Developer API snapshot regenerated from the public library; private recipes stay out of indexing as always.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — Maharashtrian, Rajasthani, Bengali, Assamese & Mughlai cuisines</h3>
          <UL items={[
            `Library grew from 968 to 1,062 recipes (+94 new unique dishes) and 1,171 world ingredients (+12 regional ingredients: ker berries, sangri pods, khar, elephant apple, thekera, puffed rice, banana stem, hilsa, white peas, kala masala, Bengali garam masala and papad). Every recipe was written in original words and copyright-checked before adding — traditional dish names and plain ingredient facts only, no copied text, headnotes or photos, and no brand names in titles.`,
            "Five new cuisine collections in the Collection filter — Maharashtrian (Marathi), Rajasthani, Bengali (Bangla), Assamese and Mughlai — searchable as marathi, bangla, asamese and moghlai too. Existing dishes (kanda poha, gatte ki sabzi, aloo posto, navratan korma, masor tenga) were checked first and not duplicated or renamed.",
            "Coverage across starters, snacks, mains, breakfast, soups, salads, sides, breads, desserts, drinks, sauces, spice blends and make-your-own components (kala masala, gorom moshla, kola khar, birista), vegetarian and non-vegetarian where authentic, with eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free and no-onion-garlic variants tagged from ingredients.",
            "Connected recipes and serving suggestions for the new cuisines: puran poli with katachi amti, dal baati with panchmel dal and churma, luchi with alur dom, khar first and tenga last in Assamese meals, biryani with burhani raita and birista.",
            "Sitemap, search, filters and the Developer API snapshot regenerated from the public library; private recipes stay out of indexing as always.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — daily batch: 57 new unique recipes</h3>
          <UL items={[
            `Library grew from 911 to 968 recipes (+57 new unique dishes) with 1,159 world ingredients. Every recipe was written in original words and copyright-checked before adding — traditional dish names and plain ingredient facts only, no copied text, headnotes or photos, and no brand names in titles.`,
            "Uniqueness checked against the full library first: no duplicate names or slugs, and no renamed or near-duplicate variants — each dish has its own ingredient combination and method.",
            "Coverage rotated across starters, snacks, mains, stir-fry, breakfast, soups, salads, sides, breads, baking, cookies/biscuits, cakes and loaves, pastries, pancakes, mug cakes, desserts, drinks, sauces and spice blends, from South Asian, East and Southeast Asian, Middle Eastern, Mediterranean, European, African, Latin American and global kitchens.",
            "Dietary variants throughout — vegetarian and non-vegetarian, eggless, vegan, gluten-free, dairy-free, nut-free, mustard-free and no-onion-garlic — with tags derived from ingredients so free-from claims are never overstated.",
            "Sitemap, search, filters and the Developer API snapshot regenerated from the public library; private recipes stay out of indexing as always.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — copyright, regions, connected recipes, encyclopedias, recommendations & API</h3>
          <UL items={[
            `Library now ${LIBRARY.length} recipes and ${INGREDIENTS.length} ingredients. Copyright check before adding: rights declaration, source credit, photo rights and a near-verbatim wording scan, enforced in the form and again on the server.`,
            "Dal Dhokli added (searchable as dal dhokli / daal dhokli / dal dhokali), plus comprehensive Gujarati, Punjabi and South Indian coverage with cuisine collections.",
            "Connected recipes everywhere: batters, doughs, pastry sheet, paneer, pastes, sauces and pairings link make-your-own vs buy-ready, with component match, check-have/shopping actions and total time including resting/fermentation.",
            "Pastries, Pancakes and Microwave Mug Cakes sections; a large gluten-free + eggless + dairy-free variety in many flavours, with coeliac cross-contamination notes.",
            "Serving suggestions on every recipe, dietary-safe, linked where they are recipes.",
            "Chef's Encyclopedia: technique pages linked from recipe steps, browsable/searchable, with SEO and sitemap entries.",
            "Recommended for you: explained sections from your ingredients, dietary restrictions, saved/rated/viewed recipes, shopping list, season and time of day; refresh/not-interested/more-like-this learning; personalisation off + clear history in Account.",
            "Developer API: versioned /api/v1, API key generator (shown once, stored hashed), scopes, plans/quotas, rate limiting, usage metering, audit log, rotate/revoke, developer documentation. Paid plans open at launch.",
            "Our own library decision documented: no scraping/copying/licensing competitor libraries; original-wording, copyright-checked unique recipes, at least 50 daily.",
          ]} />
          <h3 className="mt-4 font-display text-xl">17 December 2026 — the big expansion</h3>
          <UL items={[
            `Library grew from 233 to ${LIBRARY.length} recipes (+${LIBRARY.length - 233} new, unique dishes — names/slugs checked, no duplicates or renamed copies).`,
            `New Cookies (${courseCounts.get("Cookies") ?? 0}) and Cakes (${courseCounts.get("Cakes") ?? 0}) sections; Biscuits (${dishCounts.get("Biscuits") ?? 0}, Indian/British and American), Muffins (${dishCounts.get("Muffins") ?? 0}), Loaves (${dishCounts.get("Loaf") ?? 0}) and Energy Bars (${dishCounts.get("Energy Bars") ?? 0}) dish types, all searchable by name and dietary keywords.`,
            "Coverage filled across every category, region, dish type and time bucket, with vegetarian, non-vegetarian, eggless and no-onion-garlic choices throughout.",
            `${DIETARY.length} grouped dietary restrictions, multi-select (all must match), derived from ingredients: diet type, allergies/free-from (including vegan, gluten-free, dairy-free, nut-free, mustard-free), health/lifestyle, and cultural/religious (Jain, sattvic, fasting/vrat, halal-friendly, kosher-friendly). Settable on your own recipes.`,
            "In-app documentation & help (this page) and a synced project README.",
            "SEO: exact site title/meta, Open Graph/Twitter, per-recipe titles/descriptions, Recipe JSON-LD, canonical URLs, robots.txt and a regenerable sitemap.xml of public pages only.",
            "Security review and fixes: stronger password hashing with auto-upgrade, shorter hashed sessions, rate limiting, enumeration-safe responses, ownership checks on save/rate/report, input validation, abuse caps.",
            "Account tools: recovery-code password reset, email verification/reset token flows, change password, data export, account deletion.",
            "Cooking experience: servings scaler, metric/imperial units, substitutes, cooking mode with timers, nutrition estimates, photo upload, print/share, shopping list with quantities + share/print.",
            "Discovery & community: ratings and reviews, favourites and collections, meal planner, leftover/expiry suggestions, barcode scanning with manual fallback, offline cache, interface languages, accessibility pass (labels, focus, contrast, touch targets).",
            "Privacy policy, terms and allergen disclaimer pages; report/moderation with admin view; backups/export and privacy-respecting aggregate analytics.",
            "Daily library batches of 50+ unique recipes continue from here, rotating cuisines, categories, baked sections and dietary variants.",
          ]} />
          <h3 className="mt-4 font-display text-xl">16 December 2026 — account version</h3>
          <UL items={[
            "Real sign-in/sign-up with recipes, inventory, saved recipes and shopping list saved to the account; public/private created recipes; source, dish-type and time filters; MVC structure; phone/tablet/iPhone-ready layout.",
          ]} />
        </>)}
      </article>
    </div>
  );
}
