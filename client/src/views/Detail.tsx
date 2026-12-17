// VIEW layer: recipe detail (check-have / shopping-list actions arrive via props).
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import { DIETARY_BY_ID, RIGHTS_LABEL, type Recipe, type ShopItem, type State } from "../models/recipe";
import { componentForIngredient, connectedRecipes } from "../models/connected";
import { servingSuggestions, SERVING_KIND_LABEL } from "../models/serving";
import { techniquesInText } from "../models/techniques";
import { SUBSTITUTES, estimateNutrition, fmtQtySystem, type UnitSystem } from "../models/kitchen";
import { matchOf } from "../controllers/search";
import { ING_BY_ID } from "../models/recipe";
import { hierarchyOf } from "../models/hierarchy";

/* ---------------- Recipe detail ---------------- */
export function Detail(props: {
  recipe: Recipe;
  have: Set<string>;
  toggleHave: (id: string) => void;
  shopping: ShopItem[];
  addToShopping: (items: { ingredientId: string; label: string; note: string }[]) => void;
  removeFromShopping: (ingredientId: string, silent?: boolean) => void;
  saved: boolean;
  account: State["account"];
  token: string;
  onBack: () => void;
  onAuth: () => void;
  onEdit: () => void;
  onDeleted: () => void;
  showNotice: (m: string) => void;
  invalidate: () => void;
  collections: { id: number; name: string; items: string[] }[];
  following: number[];
  onForked: (id: number) => void;
  onOpenRecipe: (ref: string) => void;
  onIngredientInfo: (id: string) => void;
  allRecipes: Recipe[];
  onTechnique: (id: string) => void;
}) {
  const r = props.recipe;
  const [serves, setServes] = useState(r.serves);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [units, setUnits] = useState<UnitSystem>(() => (localStorage.getItem("rb-units") as UnitSystem) || "metric");
  const [showSubs, setShowSubs] = useState(false);
  const [acceptedSwaps, setAcceptedSwaps] = useState<Set<string>>(new Set());
  const [cooking, setCooking] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [myStars, setMyStars] = useState(r.myStars);
  const [reviewText, setReviewText] = useState("");
  const nutrition = estimateNutrition(r);
  const reviews = useQuery({ queryKey: ["reviews", r.ref], queryFn: () => api.getReviews({ recipeRef: r.ref }) });
  const comments = useQuery({ queryKey: ["comments", r.ref], queryFn: () => api.listComments({ recipeRef: r.ref }) });
  const [commentText, setCommentText] = useState("");
  const versions = useQuery({
    queryKey: ["versions", r.userId],
    queryFn: () => api.listRecipeVersions({ token: props.token, recipeId: r.userId ?? 0 }),
    enabled: r.source === "mine" && Boolean(props.account),
  });
  const forkMutation = useMutation({
    mutationFn: async () => api.saveRecipe({
      token: props.token, visibility: "private",
      data: {
        title: `${r.title} (my version)`.slice(0, 120), cuisine: r.cuisine, course: r.course, dishType: r.dishType,
        region: r.region, time: r.time, serves: r.serves, level: r.level,
        diet: r.diet === "nonveg" ? "nonveg" : "veg", og: r.og, egg: r.egg, color: r.color, desc: r.desc,
        ing: r.ing, steps: r.steps, tip: r.tip, dietary: [], keywords: r.keywords, photo: "",
        sourceCredit: r.source === "community" ? `Remixed from ${r.ownerName ?? "a community cook"}${r.sourceCredit ? ` · ${r.sourceCredit}` : ""}` : `Remixed from MatchMyFridge library${r.sourceCredit ? ` · ${r.sourceCredit}` : ""}`,
        copyrightAttested: false, rightsBasis: "remix-credit" as const, photoRightsAttested: false, copyrightCheck: null, tested: "untested", equipment: r.equipment, spice: (["none", "mild", "medium", "hot"].includes(r.spice) ? r.spice : "mild") as "none" | "mild" | "medium" | "hot",
        budget: (["budget", "everyday", "splurge"].includes(r.budget) ? r.budget : "everyday") as "budget" | "everyday" | "splurge",
        costPerServing: r.costPerServing, restMinutes: r.restMinutes, components: r.components, servingSuggestions: r.servingSuggestions,
      },
    }),
    onSuccess: (d) => { props.invalidate(); props.showNotice("Remixed into your recipes (private) with the original credit kept. Make it yours!"); props.onForked(d.id); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't remix that recipe."),
  });
  const rateMutation = useMutation({
    mutationFn: async () => api.rateRecipe({ token: props.token, recipeRef: r.ref, stars: myStars, review: reviewText.trim() }),
    onSuccess: () => { props.invalidate(); void reviews.refetch(); props.showNotice("Thanks — your rating was saved."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't save your rating."),
  });
  const reportMutation = useMutation({
    mutationFn: async () => api.reportRecipe({ token: props.token, recipeId: r.userId ?? 0, reason: reportReason.trim() }),
    onSuccess: (d) => { setReportOpen(false); props.invalidate(); props.showNotice(d.hidden ? "Thanks for reporting. This recipe has been hidden pending review." : "Thanks — your report was sent for moderation."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't send that report."),
  });
  async function shareRecipe() {
    const text = `${r.title} — ${r.cuisine ? `${r.cuisine} · ` : ""}${r.course} · ${r.time} min · serves ${r.serves}\n${r.desc}\n\nIngredients:\n${r.ing.map((i) => `• ${fmtQtySystem(i.qty * scale, i.unit, units)} ${i.label}`).join("\n")}\n\nMethod:\n${r.steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}`;
    try {
      if (navigator.share) await navigator.share({ title: r.title, text });
      else { await navigator.clipboard.writeText(text); props.showNotice("Recipe copied — paste it anywhere to share."); }
    } catch { /* user cancelled */ }
  }
  // Swaps must never violate this recipe's dietary tags.
  const m = matchOf(r, props.have, new Set(r.dietary));
  const scale = serves / r.serves;
  const missing = r.ing.filter((i) => {
    if (props.have.has(i.id) || acceptedSwaps.has(i.id)) return false;
    const ing = ING_BY_ID.get(i.id);
    return !(ing && hierarchyOf(ing).pantry_staple_tier === 0);
  });
  const acceptSwap = (missingId: string, substituteId: string, substituteLabel: string, missingLabel: string) => {
    if (!props.have.has(substituteId)) props.toggleHave(substituteId);
    if (props.shopping.some((i) => i.ingredientId === missingId)) props.removeFromShopping(missingId, true);
    setAcceptedSwaps((prev) => new Set(prev).add(missingId));
    props.showNotice(`Swap accepted: use ${substituteLabel} instead of ${missingLabel}. Removed from your shopping list if it was there.`);
  };
  const onList = new Set(props.shopping.map((i) => i.ingredientId));

  const saveMutation = useMutation({
    mutationFn: async () => api.toggleSaved({ token: props.token, recipeRef: r.ref, saved: !props.saved }),
    onSuccess: () => { props.invalidate(); props.showNotice(props.saved ? "Removed from saved recipes." : "Saved to your account."); },
    onError: () => props.showNotice("Couldn't save that recipe."),
  });
  const deleteMutation = useMutation({
    mutationFn: async () => api.deleteRecipe({ token: props.token, id: r.userId ?? 0 }),
    onSuccess: props.onDeleted,
    onError: () => props.showNotice("Couldn't delete that recipe."),
  });
  const visibilityMutation = useMutation({
    mutationFn: async (visibility: "public" | "private") =>
      api.saveRecipe({
        token: props.token, id: r.userId, visibility,
        data: { title: r.title, cuisine: r.cuisine, course: r.course, dishType: r.dishType, region: r.region, time: r.time, serves: r.serves, level: r.level, diet: r.diet === "nonveg" ? "nonveg" : "veg", og: r.og, egg: r.egg, color: r.color, desc: r.desc, ing: r.ing, steps: r.steps, tip: r.tip, dietary: [], keywords: r.keywords, photo: r.photo, sourceCredit: r.sourceCredit, copyrightAttested: r.copyrightAttested, rightsBasis: r.rightsBasis, photoRightsAttested: r.photoRightsAttested, copyrightCheck: r.copyrightCheck, tested: r.tested, equipment: r.equipment, spice: (["none", "mild", "medium", "hot"].includes(r.spice) ? r.spice : "mild") as "none" | "mild" | "medium" | "hot", budget: (["budget", "everyday", "splurge"].includes(r.budget) ? r.budget : "everyday") as "budget" | "everyday" | "splurge", costPerServing: r.costPerServing, restMinutes: r.restMinutes, components: r.components, servingSuggestions: r.servingSuggestions },
      }),
    onSuccess: (_d, visibility) => { props.invalidate(); props.showNotice(visibility === "public" ? "Your recipe is now public — everyone can find it." : "Your recipe is now private — only you can see it."); },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "Couldn't change visibility."),
  });

  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onBack} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← All recipes</button>
      <div className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
        {r.photo && <img src={r.photo} alt={`Photo of ${r.title}`} className="h-56 w-full object-cover sm:h-72" />}
        <div className="p-5" style={{ background: `linear-gradient(135deg, ${r.color}, ${r.color}aa)` }}>
          <div className="flex flex-wrap gap-1.5 text-xs font-black">
            <span className="rounded-full bg-white/90 px-2.5 py-1 text-[#2b1d16]">{r.course} · {r.dishType}</span>
            <span className="rounded-full bg-white/90 px-2.5 py-1 text-[#2b1d16]">{r.diet === "veg" ? "● Vegetarian" : "● Non-vegetarian"}</span>
            {r.dietary.filter((d) => ["vegan", "eggless", "gluten-free", "dairy-free", "nut-free", "mustard-free", "no-onion-garlic", "jain", "sattvic"].includes(d)).map((d) => (
              <span key={d} className="rounded-full bg-white/90 px-2.5 py-1 text-[#2b1d16]">{DIETARY_BY_ID.get(d)?.label ?? d}</span>
            ))}
          </div>
          <h1 className="font-display mt-3 text-3xl leading-tight text-white sm:text-4xl">{r.title}</h1>
          <p className="mt-1 font-bold text-white/90">
            {r.cuisine ? `${r.cuisine} · ` : ""}{r.region} · {r.time} min{r.restMinutes ? ` + ${r.restMinutes} min resting/fermenting = ${r.time + r.restMinutes} min total` : ""} · {r.level}
            {r.source === "community" && ` · by ${r.ownerName} (Community)`}
            {r.source === "mine" && ` · My recipe (${r.visibility === "public" ? "Public" : "Private"})`}
            {r.source === "library" && " · Library recipe"}
          </p>
        </div>
        <div className="p-5">
          {r.desc && <p className="text-base">{r.desc}</p>}
          <p className="mt-2 text-sm font-bold text-[var(--dim)]">
            Equipment: {r.equipment.join(", ") || "Stovetop"} · Spice: {r.spice} · Budget: {r.budget}
            {r.costPerServing > 0 ? ` · ≈ $${r.costPerServing.toFixed(2)} per serving (estimate)` : ""}
          </p>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">
            {r.tested === "self-tested" ? "✓ Tested by its creator. " : "Not yet marked as tested. "}
            Allergen status: labels derived from ingredients, not allergen-certified — always double-check.
            {r.sourceCredit ? ` Source: ${r.sourceCredit}.` : ""}
            {r.rightsBasis !== "undeclared" ? ` Rights: ${RIGHTS_LABEL[r.rightsBasis] ?? r.rightsBasis}.` : ""}
            {r.copyrightCheck?.status === "passed" ? " ✓ Copyright check passed before adding." : r.source === "library" ? " ✓ Original wording, copyright-checked before adding to the library." : ""}
          </p>
          {r.source === "community" && props.account && r.ownerId && (
            <button type="button" aria-pressed={props.following.includes(r.ownerId)}
              onClick={() => void api.toggleFollow({ token: props.token, creatorId: r.ownerId ?? 0 }).then((d) => { props.invalidate(); props.showNotice(d.following ? `Following ${r.ownerName}.` : `Unfollowed ${r.ownerName}.`); }).catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't update follow."))}
              className="mt-2 rounded-full border border-[var(--border)] px-4 py-2 text-sm font-extrabold">
              {props.following.includes(r.ownerId) ? `✓ Following ${r.ownerName}` : `+ Follow ${r.ownerName}`}
            </button>
          )}
          {r.ratingCount > 0 && (
            <p className="mt-2 font-black text-[var(--turmeric)]" aria-label={`Rated ${r.ratingAvg} out of 5 from ${r.ratingCount} ratings`}>
              {"★".repeat(Math.round(r.ratingAvg))}{"☆".repeat(5 - Math.round(r.ratingAvg))} <span className="text-[var(--dim)]">{r.ratingAvg} · {r.ratingCount} rating{r.ratingCount > 1 ? "s" : ""}</span>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={() => setCooking(true)} className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">▶ Cooking mode</button>
            <button type="button" aria-pressed={units === "imperial"} onClick={() => { const next = units === "metric" ? "imperial" : "metric"; setUnits(next); localStorage.setItem("rb-units", next); }} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">
              Units: {units === "metric" ? "Metric (g/ml)" : "Imperial (oz/cups)"}
            </button>
            <button type="button" aria-pressed={showSubs} onClick={() => setShowSubs(!showSubs)} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Substitutes {showSubs ? "on" : "off"}</button>
            <button type="button" onClick={shareRecipe} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Share recipe</button>
            <button type="button" onClick={() => window.print()} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Print</button>
          </div>
          {nutrition && (
            <div className="mt-4 grid grid-cols-4 gap-2 text-center" aria-label="Estimated nutrition per serving">
              {[[`${nutrition.kcal}`, "kcal"], [`${nutrition.protein}g`, "protein"], [`${nutrition.carbs}g`, "carbs"], [`${nutrition.fat}g`, "fat"]].map(([v, label]) => (
                <div key={label} className="rounded-2xl bg-[var(--surface2)] px-2 py-3">
                  <p className="font-display text-xl">{v}</p>
                  <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{label} / serving</p>
                </div>
              ))}
              <p className="col-span-4 text-xs font-bold text-[var(--dim)]">Nutrition is an estimate from {nutrition.coverage}% of the ingredients — actual values vary.</p>
            </div>
          )}
          <details className="mt-4 rounded-2xl border border-[var(--border)] p-3">
            <summary className="cursor-pointer font-extrabold">Dietary information ({r.dietary.length} tags)</summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {r.dietary.map((d) => (
                <span key={d} title={DIETARY_BY_ID.get(d)?.hint} className="rounded-full bg-[var(--basil-bg)] px-2.5 py-1 text-xs font-extrabold text-[var(--basil)]">{DIETARY_BY_ID.get(d)?.label ?? d}</span>
              ))}
            </div>
            <p className="mt-2 text-xs font-bold text-[var(--dim)]">Free-from tags are derived from the ingredient list. Halal/Kosher tags are ingredients-based only, not certified. Always check ingredients if you have an allergy.</p>
          </details>

          <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4">
            <div className="flex items-center justify-between font-black">
              <span>Your ingredient match</span>
              <span className={m.pct === 100 ? "text-[var(--basil)]" : "text-[var(--accent)]"}>{m.haveCount}/{m.total} · {m.pct}% match</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-valuenow={m.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.pct}% ingredient match`}>
              <div className="h-full rounded-full bg-[var(--basil)] transition-all" style={{ width: `${m.pct}%` }} />
            </div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              {m.pct === 100 ? "You have everything — happy cooking!" : `Tick ✓ what you already have, or add the ${missing.length} missing to your shopping list.`}
            </p>
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">
              How the % works: core ingredients count fully, common staples (butter, sugar, flour, basic spices) count at half weight
              {m.stapleMissing.length ? ` — missing staples: ${m.stapleMissing.join(", ")}` : ""}.
              {m.assumed.length ? ` Assumed in your kitchen (not counted): ${m.assumed.join(", ")}.` : ""}
            </p>
            {m.swaps.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-black text-[var(--basil)]">
                  {m.swapPct}% match with {m.swaps.length} swap{m.swaps.length > 1 ? "s" : ""} from what you already have:
                </p>
                {m.swaps.map((s) => (
                  <div key={s.missingId} className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface)] px-3 py-2 text-sm font-bold">
                    <span>Use <strong>{s.substituteLabel}</strong> instead of {s.missingLabel}</span>
                    {acceptedSwaps.has(s.missingId) ? (
                      <span className="rounded-full bg-[var(--basil-bg)] px-2.5 py-1 text-xs font-black text-[var(--basil)]">Swap accepted ✓</span>
                    ) : (
                      <button type="button" aria-label={`Accept swap: use ${s.substituteLabel} instead of ${s.missingLabel}`}
                        onClick={() => acceptSwap(s.missingId, s.substituteId, s.substituteLabel, s.missingLabel)}
                        className="rounded-full bg-[var(--basil)] px-3 py-1.5 text-xs font-black text-white">
                        Accept swap
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {missing.length > 0 && (
              <button
                type="button"
                onClick={() => props.addToShopping(missing.map((i) => ({ ingredientId: i.id, label: i.label, note: fmtQtySystem(i.qty * scale, i.unit, units) })))}
                className="mt-3 w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)]"
              >
                Add all {missing.length} missing ingredients to shopping list
              </button>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between">
            <h2 className="font-display text-2xl">Ingredients</h2>
            <div className="flex items-center gap-2" aria-label="Adjust servings">
              <button type="button" aria-label="Fewer servings" onClick={() => setServes(Math.max(1, serves - 1))} className="h-9 w-9 rounded-full border border-[var(--border)] font-black">−</button>
              <span className="min-w-20 text-center text-sm font-extrabold">Serves {serves}</span>
              <button type="button" aria-label="More servings" onClick={() => setServes(Math.min(50, serves + 1))} className="h-9 w-9 rounded-full border border-[var(--border)] font-black">+</button>
            </div>
          </div>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {r.ing.map((i, idx) => {
              const has = props.have.has(i.id);
              return (
                <li key={`${i.id}-${idx}`} className="flex items-center gap-3 py-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={has}
                      onChange={() => props.toggleHave(i.id)}
                      aria-label={`I have ${i.label}`}
                      className="h-6 w-6 shrink-0 accent-[#2f7d3b]"
                    />
                    <span className={`min-w-0 ${has ? "font-bold text-[var(--basil)]" : ""}`}>
                      <span className="block truncate">{i.label}{has ? " ✓" : ""}{" "}
                        {(() => { const ing = ING_BY_ID.get(i.id); const tier = ing ? hierarchyOf(ing).pantry_staple_tier : 2;
                          return tier === 0 ? <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-black text-[var(--dim)]">assumed</span>
                            : tier === 1 ? <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-black text-[var(--dim)]">staple</span> : null; })()}{" "}
                        <button type="button" aria-label={`About ${i.label} in the ingredient encyclopedia`}
                          onClick={(ev) => { ev.preventDefault(); props.onIngredientInfo(i.id); }}
                          className="text-xs font-black text-[var(--accent)] underline">ⓘ info</button>
                      </span>
                      <span className="block text-sm text-[var(--dim)]">{fmtQtySystem(i.qty * scale, i.unit, units)}{showSubs && SUBSTITUTES[i.id] ? <span className="block text-xs font-bold text-[var(--basil)]">Substitute: {SUBSTITUTES[i.id]}</span> : null}</span>
                      {(() => {
                        const comp = componentForIngredient(i.id);
                        if (!comp || comp.ref === r.ref) return null;
                        const cm = matchOf(comp, props.have);
                        const compMissing = comp.ing.filter((ci) => !props.have.has(ci.id));
                        return (
                          <span className="mt-1 block rounded-xl bg-[var(--basil-bg)] p-2 text-xs font-extrabold text-[var(--basil)]">
                            Connected recipe: buy it ready, or{" "}
                            <button type="button" onClick={(ev) => { ev.preventDefault(); props.onOpenRecipe(comp.ref); }} className="underline">
                              make your own — {comp.title}
                            </button>
                            {cm.pct === 100 ? " · you have everything to make it ✓" : ` · you have ${cm.haveCount}/${cm.total} of its ingredients (${cm.pct}%)`}
                            {comp.restMinutes ? ` · includes ${comp.restMinutes} min resting/fermenting` : ""}
                            {compMissing.length > 0 && (
                              <span className="mt-1 flex flex-wrap gap-1.5">
                                {compMissing.slice(0, 6).map((ci) => (
                                  <span key={ci.id} className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-1">
                                    {ci.label}
                                    <button type="button" aria-label={`I have ${ci.label} for ${comp.title}`}
                                      onClick={(ev) => { ev.preventDefault(); props.toggleHave(ci.id); }} className="font-black underline">✓ have it</button>
                                    <button type="button" aria-label={`Add ${ci.label} to shopping list for ${comp.title}`}
                                      onClick={(ev) => { ev.preventDefault(); props.addToShopping([{ ingredientId: ci.id, label: ci.label, note: `for ${comp.title}` }]); }} className="font-black underline">+ list</button>
                                  </span>
                                ))}
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </span>
                  </label>
                  {!has && (
                    onList.has(i.id) ? (
                      <span className="shrink-0 rounded-full bg-[var(--basil-bg)] px-3 py-1.5 text-xs font-black text-[var(--basil)]">On shopping list ✓</span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Add ${i.label} to shopping list`}
                        onClick={() => props.addToShopping([{ ingredientId: i.id, label: i.label, note: fmtQtySystem(i.qty * scale, i.unit, units) }])}
                        className="shrink-0 rounded-full border border-[var(--accent)] px-3 py-1.5 text-xs font-black text-[var(--accent)]"
                      >
                        + Shopping list
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>

          <h2 className="font-display mt-6 text-2xl">Method</h2>
          <ol className="mt-2 space-y-3">
            {r.steps.map((s, idx) => (
              <li key={idx} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]">{idx + 1}</span>
                <div className="pt-0.5">
                  <p>{s}</p>
                  {techniquesInText(s).length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      {techniquesInText(s).map((t) => (
                        <button key={t.id} type="button" onClick={() => props.onTechnique(t.id)}
                          aria-label={`${t.title} in the Chef's Encyclopedia`}
                          className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent)]">
                          📖 {t.title} — how & why
                        </button>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {r.tip && <p className="mt-4 rounded-2xl bg-[var(--basil-bg)] p-4 text-sm font-bold text-[var(--basil)]">Tip: {r.tip}</p>}

          {connectedRecipes(r, props.allRecipes).length > 0 && (
            <section aria-label="Connected recipes" className="mt-6">
              <h2 className="font-display text-2xl">Connected recipes</h2>
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">Make components yourself instead of buying them, and pair dishes that belong together.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {connectedRecipes(r, props.allRecipes).map((c) => {
                  const cm = matchOf(c, props.have);
                  return (
                    <button key={c.ref} type="button" onClick={() => props.onOpenRecipe(c.ref)}
                      aria-label={`Open connected recipe ${c.title}`}
                      className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3.5 py-2 text-sm font-extrabold text-[var(--basil)]">
                      {c.course === "Components" || c.course === "Spice Blends" ? "Make your own: " : "Pairs with: "}{c.title}
                      {props.have.size ? ` · ${cm.haveCount}/${cm.total} (${cm.pct}%)` : ""}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section aria-label="Serving suggestions" className="mt-6">
            <h2 className="font-display text-2xl">Serving suggestions</h2>
            <ul className="mt-2 space-y-2">
              {servingSuggestions(r, props.allRecipes).map((item, idx) => (
                <li key={`${item.label}-${idx}`} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5">
                  <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-black text-[var(--dim)]">{SERVING_KIND_LABEL[item.kind]}</span>
                  {item.recipeRef ? (
                    <button type="button" onClick={() => props.onOpenRecipe(item.recipeRef!)} className="font-extrabold text-[var(--accent)] underline">{item.label}</button>
                  ) : (
                    <span className="font-extrabold">{item.label}</span>
                  )}
                  {item.note && <span className="text-xs font-bold text-[var(--dim)]">{item.note}</span>}
                  {item.ingredientId && (
                    props.have.has(item.ingredientId) ? (
                      <span className="text-xs font-black text-[var(--basil)]">✓ you have it</span>
                    ) : (
                      <span className="flex gap-2">
                        <button type="button" aria-label={`I have ${item.label}`} onClick={() => props.toggleHave(item.ingredientId!)}
                          className="text-xs font-black text-[var(--basil)] underline">✓ I have it</button>
                        <button type="button" aria-label={`Add ${item.label} to shopping list`}
                          onClick={() => props.addToShopping([{ ingredientId: item.ingredientId!, label: item.label, note: `serving with ${r.title}` }])}
                          className="text-xs font-black text-[var(--accent)] underline">+ Shopping list</button>
                      </span>
                    )
                  )}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { if (!props.account) props.onAuth(); else saveMutation.mutate(); }}
              className="rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)]"
            >
              {props.saved ? "♥ Saved to my account" : "♡ Save recipe"}
            </button>
            {r.source !== "mine" && (
              <button type="button" disabled={forkMutation.isPending}
                onClick={() => { if (!props.account) props.onAuth(); else forkMutation.mutate(); }}
                className="rounded-full border border-[var(--basil)] px-4 py-2.5 font-extrabold text-[var(--basil)] disabled:opacity-50">
                {forkMutation.isPending ? "Remixing…" : "⑂ Remix into my recipes"}
              </button>
            )}
            {r.source === "mine" && (
              <>
                <button type="button" onClick={props.onEdit} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Edit recipe</button>
                <button
                  type="button"
                  onClick={() => visibilityMutation.mutate(r.visibility === "public" ? "private" : "public")}
                  className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold"
                >
                  Make {r.visibility === "public" ? "private" : "public"}
                </button>
                {confirmDelete ? (
                  <button type="button" onClick={() => deleteMutation.mutate()} className="rounded-full bg-[#b3352a] px-4 py-2.5 font-extrabold text-white">Confirm delete</button>
                ) : (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-full border border-[#b3352a] px-4 py-2.5 font-extrabold text-[#b3352a]">Delete</button>
                )}
              </>
            )}
          </div>

          <section aria-label="Ratings and reviews" className="mt-8 border-t border-[var(--border)] pt-5 print:hidden">
            <h2 className="font-display text-2xl">Ratings &amp; reviews</h2>
            {props.account ? (
              <div className="mt-3">
                <div className="flex items-center gap-1" role="radiogroup" aria-label="Your star rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={myStars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setMyStars(n)} className={`h-11 w-11 rounded-full text-2xl ${n <= myStars ? "text-[var(--turmeric)]" : "text-[var(--dim)]"}`}>★</button>
                  ))}
                  <span className="ml-2 text-sm font-bold text-[var(--dim)]">{myStars ? `Your rating: ${myStars}/5` : "Tap to rate"}</span>
                </div>
                <label className="sr-only" htmlFor="review-text">Write a review</label>
                <textarea {...FIELDS.rateRecipe.review} id="review-text" value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={2} placeholder="How did it turn out? Any tweaks?" className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
                <button type="button" disabled={!myStars || rateMutation.isPending} onClick={() => rateMutation.mutate()} className="mt-2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
                  {rateMutation.isPending ? "Saving…" : "Save rating & review"}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-sm font-bold text-[var(--dim)]"><button type="button" onClick={props.onAuth} className="font-extrabold text-[var(--accent)] underline">Sign in</button> to rate and review this recipe.</p>
            )}
            {(reviews.data?.reviews ?? []).length > 0 && (
              <ul className="mt-4 space-y-3">
                {reviews.data!.reviews.map((rev, i) => (
                  <li key={i} className="rounded-2xl bg-[var(--surface2)] p-3">
                    <p className="font-black text-[var(--turmeric)]">{"★".repeat(rev.stars)}{"☆".repeat(5 - rev.stars)} <span className="text-[var(--text)]">{rev.name}</span></p>
                    <p className="mt-1 text-sm">{rev.review}</p>
                  </li>
                ))}
              </ul>
            )}
            {r.source === "community" && props.account && (
              <div className="mt-5">
                {reportOpen ? (
                  <div className="rounded-2xl border border-[#b3352a] p-3">
                    <label htmlFor="report-reason" className="font-extrabold">Why are you reporting this recipe?</label>
                    <textarea {...FIELDS.reportRecipe.reason} id="report-reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)} rows={2} className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" placeholder="e.g. unsafe instructions, spam, copied content…" />
                    <div className="mt-2 flex gap-2">
                      <button type="button" disabled={reportReason.trim().length < 3 || reportMutation.isPending} onClick={() => reportMutation.mutate()} className="rounded-full bg-[#b3352a] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">Send report</button>
                      <button type="button" onClick={() => setReportOpen(false)} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setReportOpen(true)} className="text-sm font-extrabold text-[var(--dim)] underline">Report this recipe</button>
                )}
              </div>
            )}
            <div className="mt-6">
              <h3 className="font-display text-xl">Comments &amp; questions</h3>
              {(comments.data?.comments ?? []).length === 0 && <p className="mt-1 text-sm font-bold text-[var(--dim)]">No comments yet — ask the first question.</p>}
              <ul className="mt-2 space-y-2">
                {(comments.data?.comments ?? []).map((c) => (
                  <li key={c.id} className="rounded-2xl bg-[var(--surface2)] p-3">
                    <p className="text-sm font-black">{c.name} <span className="font-bold text-[var(--dim)]">· {new Date(c.createdAt).toLocaleDateString()}</span></p>
                    <p className="mt-0.5 text-sm">{c.body}</p>
                    {props.account?.isAdmin && (
                      <button type="button" onClick={() => void api.adminModerateComment({ token: props.token, id: c.id }).then(() => void comments.refetch())} className="mt-1 text-xs font-extrabold text-[#b3352a] underline">Hide (admin)</button>
                    )}
                  </li>
                ))}
              </ul>
              {props.account ? (
                <div className="mt-3">
                  <label className="sr-only" htmlFor="comment-text">Add a comment or question</label>
                  <textarea {...FIELDS.addComment.body} id="comment-text" value={commentText} onChange={(e) => setCommentText(e.target.value)} rows={2} placeholder="Ask a question or share a tweak…" className="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
                  <button type="button" disabled={!commentText.trim()}
                    onClick={() => void api.addComment({ token: props.token, recipeRef: r.ref, body: commentText.trim() }).then(() => { setCommentText(""); void comments.refetch(); props.showNotice("Comment posted."); }).catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't post that comment."))}
                    className="mt-2 rounded-full bg-[var(--basil)] px-5 py-2.5 font-extrabold text-white disabled:opacity-50">
                    Post comment
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-sm font-bold text-[var(--dim)]"><button type="button" onClick={props.onAuth} className="font-extrabold text-[var(--accent)] underline">Sign in</button> to comment.</p>
              )}
            </div>
            {r.source === "mine" && (versions.data?.versions ?? []).length > 0 && (
              <details className="mt-5 rounded-2xl border border-[var(--border)] p-3">
                <summary className="cursor-pointer font-extrabold">Version history ({versions.data!.versions.length} previous)</summary>
                <ul className="mt-2 space-y-1 text-sm font-bold text-[var(--dim)]">
                  {versions.data!.versions.map((v) => (
                    <li key={v.id}>{v.title} — saved {new Date(v.createdAt).toLocaleString()}</li>
                  ))}
                </ul>
              </details>
            )}
            {props.account && props.collections.length > 0 && (
              <div className="mt-5">
                <h3 className="font-extrabold">Add to a collection</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {props.collections.map((c) => {
                    const inCol = c.items.includes(r.ref);
                    return (
                      <button key={c.id} type="button" aria-pressed={inCol}
                        onClick={() => void api.updateCollectionItem({ token: props.token, collectionId: c.id, recipeRef: r.ref, add: !inCol }).then(() => { props.invalidate(); props.showNotice(inCol ? `Removed from ${c.name}.` : `Added to ${c.name}.`); })}
                        className={`rounded-full border px-3.5 py-2 text-sm font-extrabold ${inCol ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)]"}`}>
                        {inCol ? "✓ " : "+ "}{c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
      {cooking && <CookingMode recipe={r} onClose={() => setCooking(false)} />}
    </div>
  );
}

/* ---------------- Step-by-step cooking mode with timers ---------------- */
function CookingMode({ recipe: r, onClose }: { recipe: Recipe; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<number | null>(null);
  const stepText = r.steps[step] ?? "";
  const minutesInStep = (() => {
    const m = stepText.match(/(\d+)\s*(?:–|-|to)?\s*(\d+)?\s*(minutes?|mins?|hours?|hrs?)/i);
    if (!m) return null;
    const value = Number(m[2] ?? m[1]);
    return /hour|hr/i.test(m[3] ?? "") ? value * 60 : value;
  })();
  useEffect(() => {
    if (!running || secondsLeft === null) return;
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s === null || s <= 1) {
          setRunning(false);
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, [running, secondsLeft === null]);
  const mmss = secondsLeft === null ? "" : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)] p-5 pb-safe" role="dialog" aria-modal="true" aria-label={`Cooking mode: ${r.title}`}>
      <div className="flex items-center justify-between pt-safe">
        <p className="font-display text-xl">{r.title}</p>
        <button type="button" onClick={onClose} aria-label="Exit cooking mode" className="h-11 w-11 rounded-full border border-[var(--border)] bg-[var(--surface)] font-black">✕</button>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={r.steps.length} aria-label={`Step ${step + 1} of ${r.steps.length}`}>
        <div className="h-full bg-[var(--basil)] transition-all" style={{ width: `${((step + 1) / r.steps.length) * 100}%` }} />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-sm font-black uppercase tracking-wide text-[var(--dim)]">Step {step + 1} of {r.steps.length}</p>
        <p className="mt-3 max-w-xl text-2xl font-bold leading-snug sm:text-3xl">{stepText}</p>
        {minutesInStep !== null && secondsLeft === null && (
          <button type="button" onClick={() => { setSecondsLeft(minutesInStep * 60); setRunning(true); }} className="mt-6 rounded-full bg-[var(--accent)] px-6 py-3 text-lg font-extrabold text-[var(--on-accent)]">
            ⏱ Start {minutesInStep} min timer
          </button>
        )}
        {secondsLeft !== null && (
          <div className="mt-6">
            <p className={`font-display text-6xl ${secondsLeft === 0 ? "text-[var(--accent)]" : ""}`} aria-live="polite">{secondsLeft === 0 ? "Time!" : mmss}</p>
            <div className="mt-3 flex justify-center gap-2">
              <button type="button" onClick={() => setRunning(!running)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-extrabold">{running ? "Pause" : "Resume"}</button>
              <button type="button" onClick={() => { setSecondsLeft(null); setRunning(false); }} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-extrabold">Clear timer</button>
            </div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" disabled={step === 0} onClick={() => { setStep(step - 1); setSecondsLeft(null); setRunning(false); }} className="rounded-full border border-[var(--border)] bg-[var(--surface)] py-4 text-lg font-extrabold disabled:opacity-40">← Back</button>
        {step < r.steps.length - 1 ? (
          <button type="button" onClick={() => { setStep(step + 1); setSecondsLeft(null); setRunning(false); }} className="rounded-full bg-[var(--basil)] py-4 text-lg font-extrabold text-white">Next step →</button>
        ) : (
          <button type="button" onClick={onClose} className="rounded-full bg-[var(--basil)] py-4 text-lg font-extrabold text-white">Done — enjoy! 🎉</button>
        )}
      </div>
    </div>
  );
}

