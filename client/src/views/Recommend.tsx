// VIEW layer: "Recommended for you" sections with plain-word reasons,
// refresh, not-interested and more-like-this feedback.
import { useMemo, useState } from "react";
import type { Recipe, State } from "../models/recipe";
import { recommend, type RecSignals } from "../controllers/recommend";
import { RecipeCard } from "./Home";

export function Recommendations(props: {
  recipes: Recipe[];
  have: Set<string>;
  saved: Set<string>;
  dietary: Set<string>;
  account: State["account"];
  shoppingIds: Set<string>;
  expiringIds: Set<string>;
  recFeedback: { recipeRef: string; signal: string }[];
  viewedRefs: string[];
  onOpen: (r: Recipe) => void;
  onFeedback: (ref: string, signal: "not-interested" | "more-like-this") => void;
}) {
  const [seed, setSeed] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const sections = useMemo(() => {
    const rated = new Map(props.recipes.filter((r) => r.myStars > 0).map((r) => [r.ref, r.myStars]));
    const signals: RecSignals = {
      have: props.have,
      dietary: props.dietary,
      saved: props.saved,
      viewedRefs: props.viewedRefs,
      ratedRefs: rated,
      shoppingIds: props.shoppingIds,
      expiringIds: props.expiringIds,
      notInterested: new Set([
        ...props.recFeedback.filter((f) => f.signal === "not-interested").map((f) => f.recipeRef),
        ...hidden,
      ]),
      moreLikeThis: new Set(props.recFeedback.filter((f) => f.signal === "more-like-this").map((f) => f.recipeRef)),
      personalization: props.account ? props.account.personalization : true,
      seed,
    };
    return recommend(props.recipes, signals);
  }, [props, seed, hidden]);

  if (!sections.length) return null;
  return (
    <section aria-label="Recommended for you" className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl sm:text-3xl">Recommended for you</h2>
        <button type="button" onClick={() => setSeed(seed + 1)} className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">
          ↻ Refresh
        </button>
      </div>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        Based on {props.account ? "your ingredients, saved and rated recipes" : "the ingredients you selected"} — every pick says why.
        {props.account && !props.account.personalization ? " Personalisation is off, so these use only your current selection." : ""}
      </p>
      {sections.map((sec) => (
        <div key={sec.id} className="mt-5">
          <h3 className="font-display text-xl">{sec.title}</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {sec.items.map(({ recipe, reason }) => (
              <div key={recipe.ref}>
                <RecipeCard recipe={recipe} have={props.have} saved={props.saved.has(recipe.ref)} onOpen={() => props.onOpen(recipe)} />
                <p className="mt-1.5 px-1 text-xs font-extrabold text-[var(--basil)]">Why: {reason}</p>
                <div className="mt-1 flex gap-2 px-1">
                  <button type="button" aria-label={`More like ${recipe.title}`}
                    onClick={() => props.onFeedback(recipe.ref, "more-like-this")}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold">More like this</button>
                  <button type="button" aria-label={`Not interested in ${recipe.title}`}
                    onClick={() => { setHidden(new Set([...hidden, recipe.ref])); props.onFeedback(recipe.ref, "not-interested"); }}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold text-[var(--dim)]">Not interested</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
