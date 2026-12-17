// VIEW layer: presentational React components only — data and actions arrive via props.
import { useMemo, useState } from "react";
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
  onAccount: () => void;
  onCreate: () => void;
  loading: boolean;
  lang: Lang;
  onSuggest: (preset: string) => void;
  onEncyclopedia: (id: string) => void;
  onTechniques: () => void;
  onDeveloper: () => void;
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
  const [listening, setListening] = useState(false);
  const [showCount, setShowCount] = useState(48);
  const [pickerOpen, setPickerOpen] = useState(true);
  const [cat, setCat] = useState("Popular");
  const [group, setGroup] = useState("All groups");
  const [ingQuery, setIngQuery] = useState("");
  const [ingShow, setIngShow] = useState(90);

  const filtered = useMemo(
    () => filterRecipes(props.recipes, props.have, props.saved, { query, source, dietary, course, dishType, timeBucket, region, savedOnly, equipment, difficulty, spice, budget, curated }),
    [props.recipes, props.have, props.saved, query, source, dietary, course, dishType, timeBucket, region, savedOnly, equipment, difficulty, spice, budget, curated],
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
          <div className="leading-tight">
            <p className="font-display text-xl">MatchMy<span className="text-[var(--accent)]">Fridge</span></p>
            <p className="text-xs font-extrabold text-[var(--dim)]">What should I cook today? Cook from what you have. No more wastage.</p>
          </div>
        </div>
        <div className="relative mt-3 overflow-hidden rounded-3xl border border-[var(--border)]">
          <HeroArt />
          <div className="relative flex min-h-44 flex-col justify-center p-5 sm:min-h-56 sm:p-7">
            <div className="max-w-[72%] rounded-3xl bg-[#fff6e9]/85 p-4 backdrop-blur-[2px] sm:max-w-md sm:p-5">
              <h1 className="font-display text-3xl leading-tight text-[#2b1d16] sm:text-4xl">{L("heroTitle")}</h1>
              <p className="mt-1.5 text-sm font-bold text-[#7a5f52]">{L("heroSub")}</p>
              <div className="mt-3 flex flex-wrap gap-2" aria-hidden>
                <span className="rounded-full bg-[#d64533] px-3 py-1 text-xs font-black text-white">7/9 · 78% match</span>
                <span className="rounded-full bg-[#2f7d3b] px-3 py-1 text-xs font-black text-white">No more wastage</span>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <label className="sr-only" htmlFor="recipe-search">Search recipes</label>
          <input
            id="recipe-search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShowCount(48); }}
            placeholder={L("searchRecipes")}
            className={`${inputCls} flex-1 !rounded-full !py-3 shadow-sm`}
          />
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
      </header>

      {/* Ingredient picker */}
      <section aria-label="Ingredients you have" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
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
              <button type="button" aria-label="Voice input for ingredients" aria-pressed={listening}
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
                className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-extrabold ${listening ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                {listening ? "Listening…" : "🎙 Voice"}
              </button>
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">Tap Voice and say an ingredient (where your browser supports it), or type to search.</p>
            <button type="button" onClick={() => props.onEncyclopedia(ingQuery.trim() ? (pillList[0]?.id ?? "") : "")}
              className="mt-2 mr-2 rounded-full bg-[var(--text)] px-4 py-2 text-sm font-extrabold text-[var(--bg)]">
              📖 Ingredient encyclopedia
            </button>
            <button type="button" onClick={props.onTechniques}
              className="mt-2 mr-2 rounded-full bg-[var(--text)] px-4 py-2 text-sm font-extrabold text-[var(--bg)]">
              👩‍🍳 Chef's Encyclopedia
            </button>
            <button type="button" onClick={props.onDeveloper}
              className="mt-2 mr-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">
              Developer API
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

      {/* Filters */}
      <section aria-label="Recipe filters" className="mt-5 space-y-3">
        <div className="flex flex-wrap gap-2 pb-1" aria-label="Recipe source">
          {([["all", "All recipes"], ["mine", "My Recipes"], ["library", "Library"], ["community", "Community"]] as [SourceFilter, string][]).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={source === v} onClick={() => setSource(v)} className={chip(source === v)}>{label}</button>
          ))}
          <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)} className={toggleChip(savedOnly)}>♥ Saved</button>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black">{L("dietary")}</span>
            {dietary.size > 0 && (
              <>
                <span className="rounded-full bg-[var(--basil)] px-2.5 py-0.5 text-xs font-black text-white" aria-live="polite">
                  {dietary.size} selected — all must match
                </span>
                <button type="button" onClick={() => setDietary(new Set())} className="text-sm font-extrabold text-[var(--accent)] underline">{L("clearAll")}</button>
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2" aria-label="Common dietary filters">
            {COMMON_DIETARY.map((id) => {
              const def = DIETARY.find((d) => d.id === id);
              if (!def) return null;
              return (
                <button key={id} type="button" aria-pressed={dietary.has(id)} title={def.hint} onClick={() => toggleDietary(id)} className={toggleChip(dietary.has(id))}>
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
                      <button key={def.id} type="button" aria-pressed={dietary.has(def.id)} title={def.hint} onClick={() => toggleDietary(def.id)} className={toggleChip(dietary.has(def.id))}>
                        {dietary.has(def.id) ? "✓ " : ""}{def.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              <p className="text-xs font-bold text-[var(--dim)]">Free-from tags are worked out from each recipe's ingredients, so a recipe is never labelled safe when it contains the ingredient. Coconut counts as a nut here. Always check the ingredient list if you have an allergy.</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 pb-1" aria-label="Recipe category">
          {["All", ...COURSES].map((c) => (
            <button key={c} type="button" aria-pressed={course === c} onClick={() => setCourse(c)} className={chip(course === c)}>{c === "All" ? "All categories" : c}</button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="dish-type" className={labelCls}>Dish type</label>
            <select id="dish-type" value={dishType} onChange={(e) => setDishType(e.target.value)} className={inputCls}>
              <option value="All">All dish types</option>
              {DISH_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="time-filter" className={labelCls}>Time</label>
            <select id="time-filter" value={timeBucket} onChange={(e) => setTimeBucket(e.target.value)} className={inputCls}>
              {TIME_BUCKETS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="region-filter" className={labelCls}>Cuisine / region</label>
            <select id="region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className={inputCls}>
              <option value="All">All regions</option>
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div>
            <label htmlFor="curated-filter" className={labelCls}>Collection</label>
            <select id="curated-filter" value={curated} onChange={(e) => setCurated(e.target.value)} className={inputCls}>
              {CURATED.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="equipment-filter" className={labelCls}>Equipment</label>
            <select id="equipment-filter" value={equipment} onChange={(e) => setEquipment(e.target.value)} className={inputCls}>
              <option value="All">Any equipment</option>
              {EQUIPMENT.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="difficulty-filter" className={labelCls}>Difficulty</label>
            <select id="difficulty-filter" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={inputCls}>
              <option value="All">Any level</option>
              {["Easy", "Medium", "Hard"].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="spice-filter" className={labelCls}>Spice level</label>
            <select id="spice-filter" value={spice} onChange={(e) => setSpice(e.target.value)} className={inputCls}>
              <option value="All">Any spice</option>
              <option value="none">No spice</option>
              <option value="mild">Mild</option>
              <option value="medium">Medium</option>
              <option value="hot">Hot</option>
            </select>
          </div>
          <div>
            <label htmlFor="budget-filter" className={labelCls}>Budget</label>
            <select id="budget-filter" value={budget} onChange={(e) => setBudget(e.target.value)} className={inputCls}>
              <option value="All">Any budget</option>
              <option value="budget">Budget</option>
              <option value="everyday">Everyday</option>
              <option value="splurge">Splurge</option>
            </select>
          </div>
        </div>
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

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

