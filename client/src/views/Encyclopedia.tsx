// VIEW layer: Ingredient Encyclopedia index and per-ingredient info pages.
import { useEffect, useMemo, useState } from "react";
import { INGREDIENTS, REGIONS, type Ingredient, type Recipe } from "../models/recipe";
import { ingredientInfo, substituteFor } from "../models/encyclopedia";
import { DIETARY_BY_ID } from "../models/recipe";
import { matchOf } from "../controllers/search";
import type { CustomIngredient } from "./CustomIngredient";
import { inputCls, labelCls } from "./shared";
import { applyPageSeo } from "../services/seo";
import { WORLD_INGREDIENTS } from "../data/ingredients-world";
import { DEPARTMENTS, groupsFor, hierarchyOf, ingredientSearchText } from "../models/hierarchy";
import { ingredientDietaryFlags } from "../models/dietary";

const ORIGIN_BY_ID = new Map(WORLD_INGREDIENTS.map((i) => [i.id, i.origin.toLowerCase()]));

const CAT_ICON: Record<string, string> = {
  Produce: "🥬", Dairy: "🧀", Pantry: "🫙", Spices: "🌶", Flours: "🌾", Herbs: "🌿", Bread: "🍞", "Meat & Seafood": "🍗",
};
const CAT_COLOR: Record<string, string> = {
  Produce: "#2f7d3b", Dairy: "#e9a13b", Pantry: "#b3541e", Spices: "#d64533",
  Flours: "#c9a227", Herbs: "#4a7d4f", Bread: "#a9713a", "Meat & Seafood": "#8e3b2f",
};

export function Encyclopedia(props: {
  recipes: Recipe[];
  have: Set<string>;
  customIngredients: CustomIngredient[];
  initialId?: string;
  onOpenRecipe: (r: Recipe) => void;
  onBack: () => void;
}) {
  const all = useMemo<Ingredient[]>(() => [
    ...INGREDIENTS,
    ...props.customIngredients.map((c) => ({
      id: c.ingredientId, name: c.name, cat: c.category, sub: c.subcategory || "Custom",
      region: c.region, aliases: c.aliases,
    })),
  ], [props.customIngredients]);
  const [selectedId, setSelectedId] = useState(props.initialId ?? "");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [group, setGroup] = useState("All groups");
  const [region, setRegion] = useState("All");
  const [showCount, setShowCount] = useState(60);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((i) => {
      const h = hierarchyOf(i);
      return (cat === "All" || h.tier1 === cat)
        && (group === "All groups" || h.tier2 === group)
        && (region === "All" || i.region === region)
        && (!q || ingredientSearchText(i).includes(q) || (ORIGIN_BY_ID.get(i.id) ?? "").includes(q));
    });
  }, [all, query, cat, group, region]);

  const selected = all.find((i) => i.id === selectedId) ?? null;
  if (selected) {
    return (
      <IngredientPage
        ingredient={selected}
        custom={props.customIngredients.find((c) => c.ingredientId === selected.id)}
        recipes={props.recipes}
        have={props.have}
        onOpenRecipe={props.onOpenRecipe}
        onBack={() => setSelectedId("")}
      />
    );
  }

  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onBack} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← Recipes</button>
      <h1 className="font-display mt-3 text-3xl">Ingredient Encyclopedia</h1>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        {all.length} ingredients with origin, growing, flavour, storage, allergen and cooking facts. Search by name, other-language name or origin.
      </p>
      <label className="sr-only" htmlFor="enc-search">Search the encyclopedia</label>
      <input id="enc-search" value={query} onChange={(e) => { setQuery(e.target.value); setShowCount(60); }}
        placeholder="Search ingredients, aliases, origins… e.g. mirchi, Kashmir, Provence" className={`${inputCls} mt-3 !rounded-full`} />
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div>
          <label htmlFor="enc-cat" className={labelCls}>Department</label>
          <select id="enc-cat" value={cat} onChange={(e) => { setCat(e.target.value); setGroup("All groups"); }} className={inputCls}>
            <option value="All">All departments</option>
            {[...DEPARTMENTS].sort((a, b) => a.localeCompare(b)).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="enc-group" className={labelCls}>Group</label>
          <select id="enc-group" value={group} onChange={(e) => setGroup(e.target.value)} className={inputCls}>
            <option value="All groups">All groups</option>
            {(cat === "All" ? [...new Set(all.map((i) => hierarchyOf(i).tier2))].sort() : groupsFor(cat, all)).map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="enc-region" className={labelCls}>Region</label>
          <select id="enc-region" value={region} onChange={(e) => setRegion(e.target.value)} className={inputCls}>
            <option value="All">All regions</option>
            {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>
      <p className="mt-3 text-sm font-bold text-[var(--dim)]" aria-live="polite">{filtered.length} ingredients</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {filtered.slice(0, showCount).map((i) => (
          <button key={i.id} type="button" onClick={() => setSelectedId(i.id)}
            aria-label={`About ${i.name}`}
            className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left">
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl" style={{ background: `${CAT_COLOR[i.cat] ?? "#888"}22` }}>
              {CAT_ICON[i.cat] ?? "🍽"}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-extrabold">{i.name}</span>
              <span className="block truncate text-xs font-bold text-[var(--dim)]">{hierarchyOf(i).tier1} › {hierarchyOf(i).tier2} · {i.region}</span>
            </span>
          </button>
        ))}
      </div>
      {filtered.length > showCount && (
        <button type="button" onClick={() => setShowCount(showCount + 90)} className="mt-4 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 font-extrabold">
          Show more ingredients ({filtered.length - showCount} more)
        </button>
      )}
      {filtered.length === 0 && <p className="mt-4 text-center text-sm font-bold text-[var(--dim)]">No ingredients match — try another name or origin.</p>}
    </div>
  );
}

function IngredientPage(props: {
  ingredient: Ingredient;
  custom?: CustomIngredient;
  recipes: Recipe[];
  have: Set<string>;
  onOpenRecipe: (r: Recipe) => void;
  onBack: () => void;
}) {
  const i = props.ingredient;
  const info = ingredientInfo(i);
  useEffect(() => {
    applyPageSeo({
      title: `${i.name} — Origin, Heat, Storage & Uses | Ingredient Encyclopedia | MatchMyFridge`,
      description: `${i.name} (${i.cat}, ${i.region}): origin, where it grows, flavour, nutrition, allergen flags, storage, preparation and recipes using it.${i.aliases.length ? ` Also known as ${i.aliases.join(", ")}.` : ""}`,
    });
  }, [i]);
  const dietary = ingredientDietaryFlags(i.id).filter((f) => !f.includes("_"));
  const flags = props.custom?.flags ?? {};
  const using = useMemo(
    () => props.recipes.filter((r) => r.ing.some((x) => x.id === i.id)).slice(0, 24),
    [props.recipes, i.id],
  );
  const sub = substituteFor(i.id);
  const rows: [string, string][] = [
    ["Origin", info.origin],
    ["History", info.history],
    ["Where it grows / is produced", info.grows],
    ["Growing conditions & season", info.conditions],
    ["Varieties & types", info.varieties],
    ["Flavour & aroma", info.flavour],
    ["Texture", info.texture],
    ["Nutrition highlights", info.nutrition],
    ["Health notes", info.health],
    ["How to select", info.select],
    ["Storage & shelf life", info.storage],
    ["Preparation", info.preparation],
    ["Common uses & cuisines", info.uses],
    ["Pairings", info.pairings],
    ["Safety & handling", info.safety],
    ["Fun fact", info.funFact],
  ];
  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onBack} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← Encyclopedia</button>
      <article className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
        <div role="img" aria-label={`Illustration for ${i.name}, a ${i.cat.toLowerCase()} ingredient from ${i.region}`}
          className="relative flex h-36 items-end overflow-hidden p-5"
          style={{ background: `linear-gradient(135deg, ${CAT_COLOR[i.cat] ?? "#888"}, ${CAT_COLOR[i.cat] ?? "#888"}aa)` }}>
          <span aria-hidden className="absolute -right-2 -top-6 select-none text-9xl">{CAT_ICON[i.cat] ?? "🍽"}</span>
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-white/85">{hierarchyOf(i).tier1} › {hierarchyOf(i).tier2} › {i.name} · {i.region}</p>
            <h1 className="font-display text-4xl text-white">{i.name}</h1>
            {i.aliases.length > 0 && <p className="mt-1 font-bold text-white/90">Also known as: {i.aliases.join(", ")}</p>}
          </div>
        </div>
        <div className="p-5">
          {props.custom && (
            <p className="rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">
              Custom ingredient by {props.custom.ownerName} · status: {props.custom.status}
              {props.custom.unitType ? ` · unit: ${props.custom.unitType}` : ""}
              {Object.keys(flags).length > 0 && <> · flags: {Object.entries(flags).map(([k, v]) => `${k}: ${v}`).join(", ")}</>}
            </p>
          )}
          {info.heat && (
            <section aria-label="Heat level" className="mt-2 rounded-2xl bg-[#fde8e4] p-4">
              <h2 className="font-display text-xl">🌶 Heat level</h2>
              <p className="mt-1 font-extrabold">{info.heat.scoville}</p>
              <div className="mt-2 flex gap-1" role="img" aria-label={`Heat ${info.heat.level} out of 10, from mild to extreme`}>
                {Array.from({ length: 10 }, (_, n) => (
                  <span key={n} aria-hidden className="h-3 flex-1 rounded-full" style={{ background: n < info.heat!.level ? `hsl(${45 - n * 5} 90% 45%)` : "var(--border)" }} />
                ))}
              </div>
              <p className="mt-1 flex justify-between text-xs font-black uppercase text-[var(--dim)]"><span>Mild</span><span>Extreme</span></p>
              <p className="mt-2 text-sm font-bold">{info.heat.note}</p>
            </section>
          )}
          {info.specialist && info.specialist.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {info.specialist.map((s) => (
                <div key={s.label} className="rounded-2xl bg-[var(--surface2)] p-3">
                  <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{s.label}</p>
                  <p className="mt-0.5 font-extrabold">{s.value}</p>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Department", hierarchyOf(i).tier1],
              ["Group", hierarchyOf(i).tier2],
              ["Pantry staple tier", hierarchyOf(i).pantry_staple_tier === 0 ? "Tier 0 · assumed/free" : hierarchyOf(i).pantry_staple_tier === 1 ? "Tier 1 · common staple (half weight)" : "Tier 2 · core ingredient"],
              ["Default unit type", hierarchyOf(i).default_unit_type],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-[var(--surface2)] p-3">
                <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{label}</p>
                <p className="mt-0.5 font-extrabold">{value}</p>
              </div>
            ))}
          </div>
          {hierarchyOf(i).substitution_group_id && (
            <p className="mt-3 text-sm font-bold text-[var(--dim)]">
              Substitution group: <span className="text-[var(--text)]">{hierarchyOf(i).substitution_group_id}</span> — close equivalents the matcher can offer as a swap when you already have one.
            </p>
          )}
          <div className="mt-4">
            <h2 className="font-display text-xl">Dietary &amp; allergen flags</h2>
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">Derived from what this ingredient is; always check packaging for allergens.</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {dietary.slice(0, 18).map((d) => (
                <span key={d} className="rounded-full bg-[var(--basil-bg)] px-2.5 py-1 text-xs font-extrabold text-[var(--basil)]">
                  {DIETARY_BY_ID.get(d)?.label ?? d}
                </span>
              ))}
            </div>
          </div>
          <dl className="mt-5 space-y-4">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="font-display text-lg">{label}</dt>
                <dd className="mt-0.5 leading-relaxed">{value}</dd>
              </div>
            ))}
            {sub && (
              <div>
                <dt className="font-display text-lg">Substitutes</dt>
                <dd className="mt-0.5 leading-relaxed">{sub}</dd>
              </div>
            )}
          </dl>
          <section aria-label={`Recipes using ${i.name}`} className="mt-6">
            <h2 className="font-display text-2xl">Recipes using {i.name} ({using.length}{using.length === 24 ? "+" : ""})</h2>
            {using.length === 0 && <p className="mt-1 text-sm font-bold text-[var(--dim)]">No library recipes use it yet — it may appear in community or your own recipes.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {using.map((r) => {
                const m = matchOf(r, props.have);
                return (
                  <button key={r.ref} type="button" onClick={() => props.onOpenRecipe(r)}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm font-extrabold">
                    {r.title}{props.have.size ? ` · ${m.haveCount}/${m.total} · ${m.pct}%` : ""}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
