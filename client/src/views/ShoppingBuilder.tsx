// VIEW layer: build one combined shopping list from recipes you want to
// make — pick from search, saved, meal planner or recommendations, set
// servings per recipe, and get aggregated quantities grouped by department
// with what you already have subtracted. Tick off, edit, remove, copy,
// share, print, add to the main shopping list, or save as a named list.
import { useMemo, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import { COMMON_DIETARY, DIETARY_BY_ID, type Recipe, type State } from "../models/recipe";
import { matchOf, searchScore } from "../controllers/search";
import {
  buildShoppingList, groupShoppingLines, shoppingListText, type ShoppingLine,
} from "../controllers/shoppingList";
import { inputCls } from "./shared";

type Source = "search" | "saved" | "planner" | "recommended";

export function ShoppingBuilder(props: {
  recipes: Recipe[];
  saved: Set<string>;
  mealPlan: State["mealPlan"];
  have: Set<string>;
  account: State["account"];
  token: string;
  namedLists: State["namedShoppingLists"];
  addToShopping: (items: { ingredientId: string; label: string; note: string }[]) => void;
  invalidate: () => void;
  onAuth: () => void;
  showNotice: (m: string) => void;
}) {
  const [source, setSource] = useState<Source>("search");
  const [query, setQuery] = useState("");
  const [dietary, setDietary] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Map<string, number>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("rb-shop-builder") ?? "[]") as [string, number][];
      return new Map(raw);
    } catch { return new Map(); }
  });
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Set<string>>(new Set());
  const [editedQty, setEditedQty] = useState<Map<string, string>>(new Map());
  const [listName, setListName] = useState("");
  const [showHave, setShowHave] = useState(true);

  const byRef = useMemo(() => new Map(props.recipes.map((r) => [r.ref, r])), [props.recipes]);

  function persist(next: Map<string, number>) {
    setSelected(next);
    try { localStorage.setItem("rb-shop-builder", JSON.stringify([...next])); } catch { /* ignore */ }
  }
  function toggleRecipe(r: Recipe) {
    const next = new Map(selected);
    if (next.has(r.ref)) next.delete(r.ref);
    else next.set(r.ref, r.serves);
    persist(next);
  }

  const candidates = useMemo(() => {
    let pool: Recipe[];
    if (source === "saved") pool = props.recipes.filter((r) => props.saved.has(r.ref));
    else if (source === "planner") {
      const seen = new Map<string, Recipe>();
      for (const m of props.mealPlan) {
        const r = byRef.get(m.recipeRef);
        if (r) seen.set(r.ref, r);
      }
      pool = [...seen.values()];
    } else if (source === "recommended") {
      pool = [...props.recipes]
        .map((r) => ({ r, pct: matchOf(r, props.have, dietary).pct }))
        .filter((x) => x.pct > 0)
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 30)
        .map((x) => x.r);
    } else pool = props.recipes;
    pool = pool.filter((r) => [...dietary].every((d) => r.dietary.includes(d)));
    const q = query.trim();
    if (q) {
      pool = pool
        .map((r) => ({ r, score: searchScore(r, q) }))
        .filter((x) => x.score !== null)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .map((x) => x.r);
    }
    return pool.slice(0, 40);
  }, [source, query, dietary, props.recipes, props.saved, props.mealPlan, props.have, byRef]);

  const selectedRecipes = useMemo(
    () => [...selected.entries()]
      .map(([ref, servings]) => {
        const recipe = byRef.get(ref);
        return recipe ? { recipe, servings } : null;
      })
      .filter((x): x is { recipe: Recipe; servings: number } => x !== null),
    [selected, byRef],
  );

  const lines = useMemo(
    () => buildShoppingList(selectedRecipes, props.have)
      .filter((l) => !removed.has(l.ingredientId))
      .map((l) => ({ ...l, quantity: editedQty.get(l.ingredientId) ?? l.quantity })),
    [selectedRecipes, props.have, removed, editedQty],
  );
  const buyLines = lines.filter((l) => !l.haveIt && !l.assumed);
  const haveLines = lines.filter((l) => l.haveIt && !l.assumed);
  const assumedLines = lines.filter((l) => l.assumed);

  function addAllToMainList() {
    if (!buyLines.length) { props.showNotice("Nothing to buy — you already have everything."); return; }
    props.addToShopping(buyLines.map((l) => ({
      ingredientId: l.ingredientId, label: l.label,
      note: `${l.quantity} · for ${l.forRecipes.slice(0, 2).join(", ")}${l.forRecipes.length > 2 ? "…" : ""}`,
    })));
  }

  async function saveNamed() {
    const name = listName.trim() || `Shopping list ${new Date().toLocaleDateString()}`;
    if (!buyLines.length && !haveLines.length) { props.showNotice("Pick at least one recipe first."); return; }
    if (!props.account) {
      props.showNotice("Sign in to save named shopping lists to your account.");
      props.onAuth();
      return;
    }
    try {
      await api.saveShoppingList({
        token: props.token, name,
        recipes: selectedRecipes.map(({ recipe, servings }) => ({ ref: recipe.ref, title: recipe.title, servings })),
        items: lines.filter((l) => !l.assumed).map((l) => ({
          ingredientId: l.ingredientId, label: l.label, quantity: l.quantity,
          department: l.department, done: done.has(l.ingredientId) || l.haveIt,
        })),
      });
      setListName("");
      props.invalidate();
      props.showNotice(`Saved “${name}” to your account.`);
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "Couldn't save that list.");
    }
  }

  async function shareOrCopy() {
    const text = shoppingListText(
      `Shopping list${selectedRecipes.length ? ` for ${selectedRecipes.map((s) => s.recipe.title).join(", ")}` : ""}`,
      lines,
    );
    try {
      if (navigator.share) await navigator.share({ title: "Shopping list", text });
      else {
        await navigator.clipboard.writeText(text);
        props.showNotice("Shopping list copied — paste it anywhere to share.");
      }
    } catch { /* cancelled */ }
  }

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-extrabold ${active
      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
      : "border-[var(--border)] bg-[var(--surface)]"}`;

  function lineRow(l: ShoppingLine) {
    const isDone = done.has(l.ingredientId);
    return (
      <li key={l.ingredientId} className="flex items-center gap-3 py-2.5">
        <input type="checkbox" checked={isDone} aria-label={`Bought ${l.label}`}
          onChange={() => {
            const next = new Set(done);
            if (next.has(l.ingredientId)) next.delete(l.ingredientId); else next.add(l.ingredientId);
            setDone(next);
          }}
          className="h-6 w-6 shrink-0 accent-[#2f7d3b]" />
        <span className={`min-w-0 flex-1 ${isDone ? "text-[var(--dim)] line-through" : ""}`}>
          <span className="block truncate font-bold">{l.label}</span>
          <span className="block text-xs font-bold text-[var(--dim)]">
            {l.group} · for {l.forRecipes.join(", ")}
          </span>
        </span>
        <label className="sr-only" htmlFor={`qty-${l.ingredientId}`}>Quantity of {l.label}</label>
        <input id={`qty-${l.ingredientId}`} value={l.quantity}
          onChange={(e) => setEditedQty(new Map(editedQty).set(l.ingredientId, e.target.value))}
          className="w-28 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm font-bold" />
        <button type="button" aria-label={`Remove ${l.label} from this list`}
          onClick={() => setRemoved(new Set(removed).add(l.ingredientId))}
          className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-black text-[var(--dim)]">
          Remove
        </button>
      </li>
    );
  }

  return (
    <section aria-label="Build a shopping list from recipes" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-display text-2xl">Build a list from recipes you want to make</h2>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        Pick recipes, set servings, and get one combined list — same ingredients merged,
        quantities converted, what you already have subtracted, grouped by department.
      </p>

      <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Recipe source">
        {([["search", "Search"], ["saved", "♥ Saved"], ["planner", "Meal planner"], ["recommended", "Recommended"]] as [Source, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={source === id}
            onClick={() => setSource(id)} className={chip(source === id)}>{label}</button>
        ))}
      </div>
      <label htmlFor="builder-search" className="sr-only">Search recipes to add</label>
      <input id="builder-search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder="Search recipes…" className={`${inputCls} mt-3 !rounded-full`} />
      <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Dietary filters">
        {COMMON_DIETARY.map((id) => (
          <button key={id} type="button" aria-pressed={dietary.has(id)}
            onClick={() => {
              const next = new Set(dietary);
              if (next.has(id)) next.delete(id); else next.add(id);
              setDietary(next);
            }}
            className={chip(dietary.has(id))}>
            {DIETARY_BY_ID.get(id)?.label ?? id}
          </button>
        ))}
      </div>

      {candidates.length === 0 ? (
        <p className="mt-3 text-sm font-bold text-[var(--dim)]">
          {source === "saved" ? "No saved recipes yet — tap ♥ on a recipe to save it."
            : source === "planner" ? "Nothing in your meal planner yet — plan meals on the Plan tab."
            : source === "recommended" ? "Select ingredients you have on the Recipes tab to get recommendations."
            : "No recipes match — try another search or clear dietary filters."}
        </p>
      ) : (
        <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {candidates.map((r) => {
            const isSel = selected.has(r.ref);
            return (
              <li key={r.ref} className="flex items-center gap-2 rounded-2xl bg-[var(--surface2)] px-3 py-2">
                <input type="checkbox" checked={isSel} aria-label={`Add ${r.title} to shopping list builder`}
                  onChange={() => toggleRecipe(r)} className="h-5 w-5 shrink-0 accent-[#d64533]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{r.title}</span>
                  <span className="block text-xs font-bold text-[var(--dim)]">
                    {r.course} · {r.time} min · serves {r.serves}
                    {props.have.size ? ` · ${matchOf(r, props.have).pct}% match` : ""}
                  </span>
                </span>
                {isSel && (
                  <span className="flex shrink-0 items-center gap-1">
                    <button type="button" aria-label={`Fewer servings of ${r.title}`}
                      onClick={() => persist(new Map(selected).set(r.ref, Math.max(1, (selected.get(r.ref) ?? r.serves) - 1)))}
                      className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] font-black">−</button>
                    <span className="w-14 text-center text-sm font-extrabold">{selected.get(r.ref)} serv.</span>
                    <button type="button" aria-label={`More servings of ${r.title}`}
                      onClick={() => persist(new Map(selected).set(r.ref, Math.min(100, (selected.get(r.ref) ?? r.serves) + 1)))}
                      className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] font-black">+</button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {selectedRecipes.length > 0 && (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <h3 className="font-display text-xl">
            Combined list · {selectedRecipes.length} recipe{selectedRecipes.length > 1 ? "s" : ""} · {buyLines.length} to buy
          </h3>
          <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
            {selectedRecipes.map((s) => `${s.recipe.title} (${s.servings} serv.)`).join(" · ")}
          </p>
          {groupShoppingLines(buyLines).map(([dept, items]) => (
            <div key={dept} className="mt-3">
              <h4 className="text-sm font-black uppercase tracking-wide text-[var(--dim)]">{dept}</h4>
              <ul className="divide-y divide-[var(--border)]">{items.map(lineRow)}</ul>
            </div>
          ))}
          {buyLines.length === 0 && (
            <p className="mt-2 font-bold text-[var(--basil)]">You already have everything for these recipes 🎉</p>
          )}
          {haveLines.length > 0 && (
            <div className="mt-3">
              <button type="button" aria-expanded={showHave} onClick={() => setShowHave(!showHave)}
                className="text-sm font-extrabold text-[var(--basil)] underline">
                {showHave ? "Hide" : "Show"} already have ({haveLines.length}) — subtracted from the list
              </button>
              {showHave && (
                <ul className="mt-1 divide-y divide-[var(--border)] opacity-70">{haveLines.map(lineRow)}</ul>
              )}
            </div>
          )}
          {assumedLines.length > 0 && (
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              Assumed in every kitchen (not listed): {assumedLines.map((l) => l.label).join(", ")}.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={addAllToMainList}
              className="rounded-full bg-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--on-accent)]">
              Add to my shopping list
            </button>
            <button type="button" onClick={() => void shareOrCopy()}
              className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Share / copy</button>
            <button type="button" onClick={() => window.print()}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Print</button>
            <button type="button"
              onClick={() => { persist(new Map()); setRemoved(new Set()); setDone(new Set()); setEditedQty(new Map()); }}
              className="rounded-full border border-[#b3352a] px-4 py-2.5 font-extrabold text-[#b3352a]">
              Clear selection
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <label htmlFor="named-list-name" className="sr-only">Name for saved shopping list</label>
            <input {...FIELDS.saveShoppingList.name} id="named-list-name" value={listName} onChange={(e) => setListName(e.target.value)}
              placeholder="Name this list, e.g. Weekend cooking" className={`${inputCls} min-w-0 flex-1 !rounded-full`} />
            <button type="button" onClick={() => void saveNamed()}
              className="rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)]">
              Save named list{props.account ? "" : " (sign in)"}
            </button>
          </div>
        </div>
      )}

      {props.namedLists.length > 0 && (
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <h3 className="font-display text-xl">Saved lists</h3>
          <div className="mt-2 space-y-3">
            {props.namedLists.map((list) => (
              <div key={list.id} className="rounded-2xl bg-[var(--surface2)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="min-w-0 flex-1 font-extrabold">
                    {list.name}
                    <span className="block text-xs font-bold text-[var(--dim)]">
                      {list.recipes.map((r) => `${r.title} (${r.servings} serv.)`).join(" · ") || "Custom list"}
                    </span>
                  </h4>
                  <button type="button"
                    onClick={() => props.addToShopping(list.items.filter((i) => !i.done).map((i) => ({
                      ingredientId: i.ingredientId, label: i.label, note: i.quantity,
                    })))}
                    className="rounded-full bg-[var(--basil)] px-3 py-1.5 text-sm font-extrabold text-white">
                    Add to shopping
                  </button>
                  <button type="button" aria-label={`Delete saved list ${list.name}`}
                    onClick={() => void api.deleteShoppingList({ token: props.token, id: list.id })
                      .then(() => { props.invalidate(); props.showNotice(`Deleted “${list.name}”.`); })}
                    className="rounded-full border border-[#b3352a] px-3 py-1.5 text-sm font-extrabold text-[#b3352a]">
                    Delete
                  </button>
                </div>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {list.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-2">
                      <input type="checkbox" checked={item.done} aria-label={`Bought ${item.label} on ${list.name}`}
                        onChange={() => void api.updateShoppingListItem({
                          token: props.token, listId: list.id, itemId: item.id, done: !item.done,
                        }).then(props.invalidate)}
                        className="h-5 w-5 shrink-0 accent-[#2f7d3b]" />
                      <span className={`min-w-0 flex-1 font-bold ${item.done ? "text-[var(--dim)] line-through" : ""}`}>
                        {item.label}
                        <span className="block text-xs font-bold text-[var(--dim)]">{item.department}</span>
                      </span>
                      <label className="sr-only" htmlFor={`saved-qty-${item.id}`}>Quantity of {item.label}</label>
                      <input {...FIELDS.updateShoppingListItem.quantity} id={`saved-qty-${item.id}`} defaultValue={item.quantity}
                        onBlur={(e) => {
                          if (e.target.value !== item.quantity) {
                            void api.updateShoppingListItem({
                              token: props.token, listId: list.id, itemId: item.id, quantity: e.target.value,
                            }).then(props.invalidate);
                          }
                        }}
                        className="w-24 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm font-bold" />
                      <button type="button" aria-label={`Remove ${item.label} from ${list.name}`}
                        onClick={() => void api.updateShoppingListItem({
                          token: props.token, listId: list.id, itemId: item.id, remove: true,
                        }).then(props.invalidate)}
                        className="shrink-0 text-sm font-black text-[var(--dim)]">✕</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
