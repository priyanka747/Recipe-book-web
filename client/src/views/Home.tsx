// VIEW layer: presentational React components only — data and actions arrive via props.
import { useEffect, useMemo, useState } from "react";
import { COMMON_DIETARY, COURSES, DIETARY, DIETARY_GROUPS, DISH_TYPES, EQUIPMENT, INGREDIENTS, ING_BY_ID, POPULAR, REGIONS, TIME_BUCKETS, type Ingredient, type Recipe, type State } from "../models/recipe";
import { t, type Lang } from "../models/i18n";
import { CURATED, filterRecipes, matchOf } from "../controllers/search";
import { inputCls, labelCls } from "./shared";
import { HeroArt } from "./HeroArt";
import { CustomIngredientModal, type CustomIngredient } from "./CustomIngredient";
import { Recommendations } from "./Recommend";
import { DEPARTMENTS, groupsFor, hierarchyOf, ingredientSearchText } from "../models/hierarchy";

type SourceFilter = "all" | "mine" | "library" | "community";

/* ---------------- Home: search, ingredient pills, filters, recipe grid ---------------- */
export function Home(props: {
  recipes: Recipe[];
  have: Set<string>;
  toggleHave: (id: string) => void;
  clearHave: () => void;
  account: State["account"];
  saved: Set<string>;
  shoppingCount: number;
  onOpen: (r: Recipe) => void;
  onAuth: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onAccount: () => void;
  onCreate: () => void;
  loading: boolean;
  lang: Lang;
  onSuggest: (preset: string) => void;
  onEncyclopedia: (id: string) => void;
  onTechniques: () => void;
  shoppingIds: Set<string>;
  expiringIds: Set<string>;
  recFeedback: { recipeRef: string; signal: string }[];
  viewedRefs: string[];
  onRecFeedback: (ref: string, signal: "not-interested" | "more-like-this") => void;
  customIngredients: CustomIngredient[];
  token: string;
  showNotice: (m: string) => void;
  invalidate: () => void;
}) {
  const [createIngOpen, setCreateIngOpen] = useState(false);
  const L = (key: string) => t(props.lang, key);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<SourceFilter>("all");
  // Dietary restrictions are multi-select: a recipe must satisfy ALL selected.
  const [dietary, setDietary] = useState<Set<string>>(new Set());
  const [dietaryOpen, setDietaryOpen] = useState(false);
  const toggleDietary = (id: string) => setDietary((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const [course, setCourse] = useState("All");
  const [dishType, setDishType] = useState("All");
  const [timeBucket, setTimeBucket] = useState<string>("all");
  const [region, setRegion] = useState("All");
  const [savedOnly, setSavedOnly] = useState(false);
  const [equipment, setEquipment] = useState("All");
  const [difficulty, setDifficulty] = useState("All");
  const [spice, setSpice] = useState("All");
  const [budget, setBudget] = useState("All");
  const [curated, setCurated] = useState("all");
  const [veg, setVeg] = useState<"all" | "veg" | "nonveg">("all");
  const [sort, setSort] = useState<"best" | "match" | "quickest" | "rating" | "title" | "title-desc">("best");
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFiltersOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);
  const [listening, setListening] = useState(false);
  const [showCount, setShowCount] = useState(48);
  const [pickerOpen, setPickerOpen] = useState(true);
  const [cat, setCat] = useState("Popular");
  const [group, setGroup] = useState("All groups");
  const [ingQuery, setIngQuery] = useState("");
  const [ingShow, setIngShow] = useState(90);

  const filtered = useMemo(
    () => filterRecipes(props.recipes, props.have, props.saved, { query, source, dietary, course, dishType, timeBucket, region, savedOnly, equipment, difficulty, spice, budget, curated, veg, sort }),
    [props.recipes, props.have, props.saved, query, source, dietary, course, dishType, timeBucket, region, savedOnly, equipment, difficulty, spice, budget, curated, veg, sort],
  );

  const allIngredients = useMemo<Ingredient[]>(() => [
    ...INGREDIENTS,
    ...props.customIngredients.map((c) => ({
      id: c.ingredientId, name: c.mine ? `${c.name} (mine)` : c.name, cat: c.category,
      sub: c.subcategory || "Custom", region: c.region, aliases: c.aliases,
    })),
  ], [props.customIngredients]);
  const pillList = useMemo(() => {
    const q = ingQuery.trim().toLowerCase();
    let list: Ingredient[];
    if (q) {
      // Canonical name, synonyms, hierarchy and old category names
      // (pantry/dairy/produce/spices/flours/herbs/bread/meat) all search.
      list = allIngredients.filter((i) => ingredientSearchText(i).includes(q));
    } else if (cat === "Popular") {
      list = POPULAR.map((id) => ING_BY_ID.get(id)).filter((i): i is Ingredient => Boolean(i));
    } else if (cat === "Selected") {
      list = allIngredients.filter((i) => props.have.has(i.id));
    } else {
      list = allIngredients.filter((i) => {
        const h = hierarchyOf(i);
        return h.tier1 === cat && (group === "All groups" || h.tier2 === group);
      });
    }
    return list;
  }, [cat, group, ingQuery, props.have, allIngredients]);
  const deptCount = (d: string) => allIngredients.filter((i) => hierarchyOf(i).tier1 === d).length;

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-2 text-sm font-extrabold transition-colors ${active ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"}`;
  const toggleChip = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-2 text-sm font-extrabold ${active ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`;

  const activeFilterCount =
    (query.trim() ? 1 : 0) + (source !== "all" ? 1 : 0) + (savedOnly ? 1 : 0) +
    dietary.size + (course !== "All" ? 1 : 0) + (dishType !== "All" ? 1 : 0) +
    (timeBucket !== "all" ? 1 : 0) + (region !== "All" ? 1 : 0) +
    (curated !== "all" ? 1 : 0) + (equipment !== "All" ? 1 : 0) +
    (difficulty !== "All" ? 1 : 0) + (spice !== "All" ? 1 : 0) +
    (budget !== "All" ? 1 : 0) + (veg !== "all" ? 1 : 0);
  const clearAllFilters = () => {
    setQuery(""); setSource("all"); setSavedOnly(false); setDietary(new Set());
    setCourse("All"); setDishType("All"); setTimeBucket("all"); setRegion("All");
    setCurated("all"); setEquipment("All"); setDifficulty("All"); setSpice("All");
    setBudget("All"); setVeg("all"); setSort("best"); setShowCount(48);
  };
  const filterHeading = "text-base font-black";
  const renderFilters = (idPrefix: string) => (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-2xl">Filters</h2>
        {activeFilterCount > 0 && (
          <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-xs font-black text-[var(--on-accent)]" aria-live="polite">
            {activeFilterCount} active
          </span>
        )}
        <button type="button" onClick={clearAllFilters} disabled={activeFilterCount === 0 && sort === "best"}
          className="ml-auto text-sm font-extrabold text-[var(--accent)] underline disabled:cursor-not-allowed disabled:text-[var(--dim)] disabled:no-underline">
          Clear all
        </button>
      </div>

      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-recipe-search`}>Search recipes</label>
        <input id={`${idPrefix}-recipe-search`} value={query}
          onChange={(e) => { setQuery(e.target.value); setShowCount(48); }}
          placeholder={L("searchRecipes")} className={`${inputCls} !rounded-full`} />
      </div>

      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-sort`}>Sort by</label>
        <select id={`${idPrefix}-sort`} value={sort}
          onChange={(e) => { setSort(e.target.value as typeof sort); setShowCount(48); }} className={inputCls}>
          <option value="best">Best match</option>
          <option value="match">Highest match %</option>
          <option value="title">Name A–Z</option>
          <option value="title-desc">Name Z–A</option>
          <option value="quickest">Quickest first</option>
          <option value="rating">Top rated</option>
        </select>
      </div>

      <fieldset>
        <legend className={filterHeading}>Veg / Non-veg</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([["all", "All"], ["veg", "● Veg"], ["nonveg", "● Non-veg"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={veg === v}
              onClick={() => { setVeg(v); setShowCount(48); }}
              className={`${chip(veg === v)} ${v === "veg" && veg !== v ? "!text-[#2f7d3b]" : ""} ${v === "nonveg" && veg !== v ? "!text-[#b3352a]" : ""}`}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={filterHeading}>Source</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([["all", "All recipes"], ["mine", "My Recipes"], ["library", "Library"], ["community", "Community"]] as [SourceFilter, string][]).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={source === v}
              onClick={() => { setSource(v); setShowCount(48); }} className={chip(source === v)}>{label}</button>
          ))}
          <button type="button" aria-pressed={savedOnly}
            onClick={() => { setSavedOnly(!savedOnly); setShowCount(48); }} className={toggleChip(savedOnly)}>♥ Saved</button>
        </div>
      </fieldset>

      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-course`}>Category / course</label>
        <select id={`${idPrefix}-course`} value={course}
          onChange={(e) => { setCourse(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">All categories</option>
          {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-region`}>Cuisine / region</label>
        <select id={`${idPrefix}-region`} value={region}
          onChange={(e) => { setRegion(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">All regions</option>
          {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-collection`}>Collection</label>
        <select id={`${idPrefix}-collection`} value={curated}
          onChange={(e) => { setCurated(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="all">All collections</option>
          {CURATED.filter((c) => c.id !== "all").sort((a, b) => a.label.localeCompare(b.label)).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-dish-type`}>Dish type</label>
        <select id={`${idPrefix}-dish-type`} value={dishType}
          onChange={(e) => { setDishType(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">All dish types</option>
          {DISH_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-time`}>Time</label>
        <select id={`${idPrefix}-time`} value={timeBucket}
          onChange={(e) => { setTimeBucket(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="all">Any time</option>
          {TIME_BUCKETS.filter((t) => t.id !== "all").sort((a, b) => a.label.localeCompare(b.label)).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>

      <fieldset>
        <legend className={filterHeading}>{L("dietary")}</legend>
        {dietary.size > 0 && (
          <p className="mt-1 text-xs font-black text-[var(--basil)]" aria-live="polite">
            {dietary.size} selected — all must match
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {COMMON_DIETARY.map((id) => {
            const def = DIETARY.find((d) => d.id === id);
            if (!def) return null;
            return (
              <button key={id} type="button" aria-pressed={dietary.has(id)} title={def.hint}
                onClick={() => { toggleDietary(id); setShowCount(48); }} className={toggleChip(dietary.has(id))}>
                {dietary.has(id) ? "✓ " : ""}{def.label}
              </button>
            );
          })}
          <button type="button" aria-expanded={dietaryOpen} onClick={() => setDietaryOpen(!dietaryOpen)} className={chip(dietaryOpen)}>
            {L("moreDietary")} {dietaryOpen ? "▴" : "▾"}
          </button>
        </div>
        {dietaryOpen && (
          <div className="mt-3 space-y-3">
            {DIETARY_GROUPS.map((group) => (
              <fieldset key={group}>
                <legend className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{group}</legend>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {DIETARY.filter((d) => d.group === group).map((def) => (
                    <button key={def.id} type="button" aria-pressed={dietary.has(def.id)} title={def.hint}
                      onClick={() => { toggleDietary(def.id); setShowCount(48); }} className={toggleChip(dietary.has(def.id))}>
                      {dietary.has(def.id) ? "✓ " : ""}{def.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <p className="text-xs font-bold text-[var(--dim)]">Free-from tags are worked out from each recipe's ingredients, so a recipe is never labelled safe when it contains the ingredient. Coconut counts as a nut here. Always check the ingredient list if you have an allergy.</p>
          </div>
        )}
      </fieldset>

      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-equipment`}>Equipment</label>
        <select id={`${idPrefix}-equipment`} value={equipment}
          onChange={(e) => { setEquipment(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">Any equipment</option>
          {EQUIPMENT.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-difficulty`}>Difficulty</label>
        <select id={`${idPrefix}-difficulty`} value={difficulty}
          onChange={(e) => { setDifficulty(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">Any level</option>
          {["Easy", "Hard", "Medium"].map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-spice`}>Spice level</label>
        <select id={`${idPrefix}-spice`} value={spice}
          onChange={(e) => { setSpice(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">Any spice</option>
          <option value="hot">Hot</option>
          <option value="medium">Medium</option>
          <option value="mild">Mild</option>
          <option value="none">No spice</option>
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-budget`}>Budget</label>
        <select id={`${idPrefix}-budget`} value={budget}
          onChange={(e) => { setBudget(e.target.value); setShowCount(48); }} className={inputCls}>
          <option value="All">Any budget</option>
          <option value="budget">Budget</option>
          <option value="everyday">Everyday</option>
          <option value="splurge">Splurge</option>
        </select>
      </div>

      {activeFilterCount > 0 && (
        <button type="button" onClick={clearAllFilters}
          className="w-full rounded-full border border-[var(--accent)] py-2.5 font-extrabold text-[var(--accent)]">
          Clear all filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div>
      <header className="pt-safe">
        <div className="mt-3 flex items-center gap-2.5" aria-label="MatchMyFridge">
          <svg aria-hidden viewBox="0 0 48 48" className="h-10 w-10 shrink-0">
            <rect x="2" y="2" width="44" height="44" rx="12" fill="#d64533" />
            <path d="M24 13c-3-2.4-7.5-3.2-12-3.2v25c4.5 0 9 .8 12 3.2 3-2.4 7.5-3.2 12-3.2v-25c-4.5 0-9 .8-12 3.2Z" fill="#fff6e9" />
            <path d="M24 13v25" stroke="#2f7d3b" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="17.5" cy="20" r="3" fill="#e9a13b" />
            <path d="M29 18h4M29 23h4" stroke="#d64533" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-display text-xl">MatchMy<span className="text-[var(--accent)]">Fridge</span></p>
            <p className="text-xs font-extrabold text-[var(--dim)]">What should I cook today? Cook from what you have. No more wastage.</p>
          </div>
          <button type="button" onClick={props.onToggleTheme}
            aria-label={props.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={props.theme === "dark"}
            title={props.theme === "dark" ? "Light mode" : "Dark mode"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
            {props.theme === "dark" ? (
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            ) : (
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
              </svg>
            )}
          </button>
          {props.account ? (
            <button type="button" onClick={props.onAccount} aria-label={`My account, signed in as ${props.account.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--basil)] text-base font-black text-white">
              {props.account.name.charAt(0).toUpperCase()}
            </button>
          ) : (
            <button type="button" onClick={props.onAuth} className="shrink-0 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-[var(--on-accent)]">
              Sign in
            </button>
          )}
        </div>
        <div className="relative mt-3 overflow-hidden rounded-3xl border border-[var(--border)]">
          <HeroArt />
          <div className="relative flex min-h-44 flex-col justify-center p-5 sm:min-h-56 sm:p-7">
            <div className="max-w-[72%] rounded-3xl bg-[#fff6e9]/85 p-4 backdrop-blur-[2px] sm:max-w-md sm:p-5 lg:max-w-2xl">
              <h1 className="font-display text-3xl leading-tight text-[#2b1d16] sm:text-4xl">{L("heroTitle")}</h1>
              <p className="mt-1.5 text-sm font-bold text-[#7a5f52]">{L("heroSub")}</p>
              <div className="mt-3 flex flex-wrap gap-2" aria-hidden>
                <span className="rounded-full bg-[#d64533] px-3 py-1 text-xs font-black text-white">7/9 · 78% match</span>
                <span className="rounded-full bg-[#2f7d3b] px-3 py-1 text-xs font-black text-white">No more wastage</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="mt-5 md:flex md:items-start md:gap-5">
        <aside aria-label="Recipe filters"
          className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] w-72 shrink-0 overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 md:block lg:w-80">
          {renderFilters("sidebar")}
        </aside>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 md:hidden">
            <button type="button" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog" aria-expanded={filtersOpen}
              className="rounded-full bg-[var(--text)] px-5 py-2.5 font-extrabold text-[var(--bg)]">
              ☰ Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </button>
            {activeFilterCount > 0 && (
              <button type="button" onClick={clearAllFilters} className="text-sm font-extrabold text-[var(--accent)] underline">Clear all</button>
            )}
            <span className="ml-auto text-sm font-bold text-[var(--dim)]">{filtered.length} {L("recipesCount")}</span>
          </div>

      {/* Ingredient picker */}
      <section aria-label="Ingredients you have" className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 md:mt-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl">{L("ingredientsYouHave")}</h2>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[var(--basil-bg)] px-3 py-1 text-sm font-black text-[var(--basil)]">{props.have.size} selected</span>
            {props.have.size > 0 && (
              <button type="button" onClick={props.clearHave} className="text-sm font-extrabold text-[var(--accent)]">Clear</button>
            )}
            <button type="button" onClick={() => setPickerOpen(!pickerOpen)} aria-expanded={pickerOpen} className="rounded-full border border-[var(--border)] px-3 py-1 text-sm font-extrabold">
              {pickerOpen ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        {!props.account && (
          <p className="mt-1 text-sm text-[var(--dim)]">Browsing is open to everyone. <button type="button" onClick={props.onAuth} className="font-extrabold text-[var(--accent)] underline">Sign in</button> to save your ingredients, shopping list and your own recipes to your account.</p>
        )}
        {pickerOpen && (
          <>
            <label className="sr-only" htmlFor="ingredient-search">Search ingredients</label>
            <div className="mt-3 flex gap-2">
              <input id="ingredient-search" value={ingQuery} onChange={(e) => { setIngQuery(e.target.value); setIngShow(90); }} placeholder={`Search ${INGREDIENTS.length} world ingredients…`} className={`${inputCls} flex-1 !rounded-full`} />
              <button type="button" aria-label="Voice search" title="Voice search" aria-pressed={listening}
                onClick={() => {
                  const SR = (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null; start: () => void } }).SpeechRecognition
                    ?? (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null; start: () => void } }).webkitSpeechRecognition;
                  if (!SR) { setIngQuery(""); return; }
                  const rec = new SR();
                  rec.lang = "en-US";
                  setListening(true);
                  rec.onresult = (e) => { const text = e.results[0]?.[0]?.transcript ?? ""; setIngQuery(text); };
                  rec.onend = () => setListening(false);
                  rec.start();
                }}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${listening ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                <svg aria-hidden viewBox="0 0 24 24" className={`h-5 w-5 ${listening ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
                </svg>
              </button>
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">Tap the microphone and say an ingredient (where your browser supports it), or type to search.</p>
            <button type="button" onClick={() => props.onEncyclopedia(ingQuery.trim() ? (pillList[0]?.id ?? "") : "")}
              className="mt-2 mr-2 rounded-full bg-[var(--text)] px-4 py-2 text-sm font-extrabold text-[var(--bg)]">
              📖 Ingredient encyclopedia
            </button>
            <button type="button" onClick={props.onTechniques}
              className="mt-2 mr-2 rounded-full bg-[var(--text)] px-4 py-2 text-sm font-extrabold text-[var(--bg)]">
              👩‍🍳 Chef's Encyclopedia
            </button>
            <button type="button" onClick={() => { if (!props.account) props.onAuth(); else setCreateIngOpen(true); }}
              className="mt-2 rounded-full border border-[var(--basil)] px-4 py-2 text-sm font-extrabold text-[var(--basil)]">
              + Create ingredient{ingQuery.trim() ? `: “${ingQuery.trim()}”` : " (missing from the list?)"}
            </button>
            {createIngOpen && (
              <CustomIngredientModal token={props.token} presetName={ingQuery.trim()}
                onClose={() => setCreateIngOpen(false)}
                onSaved={(id) => { props.invalidate(); if (!props.have.has(id)) props.toggleHave(id); }}
                showNotice={props.showNotice} />
            )}
            <p className="mt-3 text-xs font-bold text-[var(--dim)]">
              Ingredients are organised by how you shop and store them: department → group → ingredient.
              Salt, black pepper, basic cooking oil and water are assumed in every kitchen and never count as missing;
              common staples (butter, sugar, flour, basic spices) count at half weight in your match %.
            </p>
            <div className="mt-2 flex flex-wrap gap-2 pb-1" role="tablist" aria-label="Ingredient departments">
              {["Popular", "Selected", ...DEPARTMENTS].map((c) => (
                <button key={c} type="button" role="tab" aria-selected={cat === c && !ingQuery} onClick={() => { setCat(c); setGroup("All groups"); setIngQuery(""); setIngShow(90); }} className={chip(cat === c && !ingQuery)}>
                  {c}{c !== "Popular" && c !== "Selected" ? ` · ${deptCount(c)}` : ""}
                </button>
              ))}
            </div>
            {cat !== "Popular" && cat !== "Selected" && !ingQuery && (
              <div className="mt-2 flex flex-wrap gap-1.5" role="tablist" aria-label={`${cat} groups`}>
                {["All groups", ...groupsFor(cat, allIngredients)].map((g) => (
                  <button key={g} type="button" role="tab" aria-selected={group === g}
                    onClick={() => { setGroup(g); setIngShow(90); }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${group === g ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
                    {g}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {pillList.slice(0, ingShow).map((i) => {
                const active = props.have.has(i.id);
                return (
                  <button
                    key={i.id}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${i.name}${active ? ", selected" : ""}`}
                    onClick={() => props.toggleHave(i.id)}
                    className={`rounded-full border px-3.5 py-2 text-sm font-bold ${active ? "border-[var(--basil)] bg-[var(--basil)] text-white" : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"}`}
                  >
                    {active ? "✓ " : ""}{i.name}
                  </button>
                );
              })}
              {pillList.length === 0 && <p className="text-sm text-[var(--dim)]">No ingredients match — try another spelling.</p>}
            </div>
            {pillList.length > ingShow && (
              <button type="button" onClick={() => setIngShow(ingShow + 120)} className="mt-3 rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold">
                Show more ingredients ({pillList.length - ingShow} more)
              </button>
            )}
          </>
        )}
      </section>

      <div className="mt-5 flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl">
          {props.have.size ? L("bestMatches") : L("worldRecipes")}
        </h2>
        <span className="shrink-0 text-sm font-bold text-[var(--dim)]">{filtered.length} {L("recipesCount")}</span>
      </div>

      {props.loading && <p className="mt-4 text-sm font-bold text-[var(--dim)]">Loading MatchMyFridge…</p>}
      {source === "mine" && !props.account && (
        <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
          <p className="font-display text-xl">Your recipes live in your account</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Sign in to see the recipes you created — public and private — on any device.</p>
          <button type="button" onClick={props.onAuth} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)]">Sign in / Sign up</button>
        </div>
      )}
      {source === "mine" && props.account && filtered.length === 0 && !query && (
        <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
          <p className="font-display text-xl">No recipes of yours yet</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Create your first recipe and choose whether it's public for everyone or private, just for you.</p>
          <button type="button" onClick={props.onCreate} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)]">Create a recipe</button>
        </div>
      )}
      {filtered.length === 0 && source !== "mine" && (
        <p className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm font-bold text-[var(--dim)]">
          No recipes match that combination. Try clearing a filter or searching a dish name.
          <button type="button" onClick={() => props.onSuggest(query)} className="mt-3 block w-full rounded-full bg-[var(--basil)] py-2.5 font-extrabold text-white">
            Can't find it? Suggest it{query ? `: “${query}”` : ""}
          </button>
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {filtered.slice(0, showCount).map(({ r }) => (
          <RecipeCard key={r.ref} recipe={r} have={props.have} saved={props.saved.has(r.ref)} onOpen={() => props.onOpen(r)} />
        ))}
      </div>
      {filtered.length > showCount && (
        <button type="button" onClick={() => setShowCount(showCount + 48)} className="mt-5 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 font-extrabold">
          Show more recipes ({filtered.length - showCount} more)
        </button>
      )}
      {!query && (
        <Recommendations
          recipes={props.recipes}
          have={props.have}
          saved={props.saved}
          dietary={dietary}
          account={props.account}
          shoppingIds={props.shoppingIds}
          expiringIds={props.expiringIds}
          recFeedback={props.recFeedback}
          viewedRefs={props.viewedRefs}
          onOpen={props.onOpen}
          onFeedback={props.onRecFeedback}
        />
      )}
        </div>
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" aria-label="Dismiss filters" onClick={() => setFiltersOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/50" />
          <div className="absolute inset-y-0 left-0 w-[86vw] max-w-sm overflow-y-auto bg-[var(--surface)] p-4 pb-safe shadow-xl">
            <div className="mb-3 flex justify-end">
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters"
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold">✕ Close</button>
            </div>
            {renderFilters("drawer")}
            <button type="button" onClick={() => setFiltersOpen(false)}
              className="mt-5 w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)]">
              Show {filtered.length} recipes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RecipeCard({ recipe: r, have, saved, onOpen }: { recipe: Recipe; have: Set<string>; saved: boolean; onOpen: () => void }) {
  const m = matchOf(r, have);
  return (
    <button type="button" onClick={onOpen} aria-label={`${r.title}${have.size ? `, ${m.haveCount} of ${m.total} ingredients, ${m.pct}% match` : ""}`} className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-sm">
      {r.photo ? (
        <img src={r.photo} alt={`Photo of ${r.title}`} className="h-36 w-full object-cover" loading="lazy" />
      ) : null}
      <div role="img" aria-label={`${r.course} recipe illustration`} className="relative flex h-20 items-end justify-between overflow-hidden p-3" style={{ background: `linear-gradient(135deg, ${r.color}, ${r.color}bb)` }}>
        <span aria-hidden className="absolute -right-2 -top-4 select-none text-7xl font-black text-white/20">{r.title.charAt(0)}</span>
        <span aria-hidden className="absolute bottom-2 right-12 select-none text-2xl text-white/50">{r.course === "Cookies" || r.course === "Cakes" || r.course === "Baking" ? "🧁" : r.course === "Drinks" ? "🥤" : r.course === "Soups" ? "🍲" : r.course === "Salads" ? "🥗" : r.course === "Breads" ? "🍞" : "🍽"}</span>
        <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-black text-[#2b1d16]">{r.course} · {r.dishType}</span>
        <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded border-2 bg-white ${r.diet === "veg" ? "border-[#2f7d3b]" : "border-[#b3352a]"}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${r.diet === "veg" ? "bg-[#2f7d3b]" : "bg-[#b3352a]"}`} />
        </span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-xl leading-tight">{r.title}</h3>
          {saved && <span aria-label="Saved" className="text-[var(--accent)]">♥</span>}
        </div>
        <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
          {r.cuisine ? `${r.cuisine} · ` : ""}{r.region} · {r.time} min{r.restMinutes ? ` + ${r.restMinutes} min resting (${r.time + r.restMinutes} total)` : ""} · Serves {r.serves}
        </p>
        <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{r.desc}</p>
        {r.ratingCount > 0 && (
          <p className="mt-1 text-sm font-black text-[var(--turmeric)]" aria-label={`Rated ${r.ratingAvg} out of 5 from ${r.ratingCount} ratings`}>
            {"★".repeat(Math.round(r.ratingAvg))}{"☆".repeat(5 - Math.round(r.ratingAvg))} <span className="text-[var(--dim)]">{r.ratingAvg} ({r.ratingCount})</span>
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-extrabold">
          {r.source === "mine" && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5">My recipe · {r.visibility === "public" ? "Public" : "Private"}</span>}
          {r.source === "community" && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5">Community · by {r.ownerName}</span>}
          {r.tested === "self-tested" && <span className="rounded-full bg-[var(--basil)] px-2 py-0.5 text-white">✓ Tested by creator</span>}
          {r.costPerServing > 0 && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5">≈ ${r.costPerServing.toFixed(2)}/serving · {r.budget}</span>}
          {r.dietary.filter((d) => ["vegan", "eggless", "gluten-free", "dairy-free", "nut-free", "no-onion-garlic", "jain"].includes(d)).slice(0, 4).map((d) => (
            <span key={d} className="rounded-full bg-[var(--basil-bg)] px-2 py-0.5 text-[var(--basil)]">
              {d === "no-onion-garlic" ? "No onion & garlic" : d.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase())}
            </span>
          ))}
        </div>
        {have.size > 0 ? (
          <div className="mt-3">
            <div className="flex items-center justify-between text-sm font-black">
              <span>{m.haveCount}/{m.total} ingredients</span>
              <span className={m.pct === 100 ? "text-[var(--basil)]" : "text-[var(--accent)]"}>{m.pct}% match</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={m.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.pct}% ingredient match`}>
              <div className="h-full rounded-full bg-[var(--basil)]" style={{ width: `${m.pct}%` }} />
            </div>
            {m.swaps.length > 0 && m.swapPct > m.pct && (
              <p className="mt-1 text-xs font-extrabold text-[var(--basil)]">
                {m.swapPct}% match with {m.swaps.length} swap{m.swaps.length > 1 ? "s" : ""} ({m.swaps.map((s) => `${s.substituteLabel} for ${s.missingLabel}`).join(", ")})
              </p>
            )}
            {m.assumed.length > 0 && (
              <p className="mt-1 text-xs font-bold text-[var(--dim)]">Assumed in your kitchen: {m.assumed.join(", ")}</p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm font-bold text-[var(--dim)]">{m.total} ingredients — select what you have to see your match</p>
        )}
      </div>
    </button>
  );
}

