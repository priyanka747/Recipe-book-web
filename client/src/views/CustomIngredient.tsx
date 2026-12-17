// VIEW layer: create/edit a custom ingredient with allergen flags.
import { useMemo, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";
import { INGREDIENTS, REGIONS, type State } from "../models/recipe";
import { DEPARTMENTS, groupsFor, hierarchyOf, storageCategoryFor } from "../models/hierarchy";
import { inputCls, labelCls } from "./shared";

const FIELDS = actionFields<typeof Actions>();
export type CustomIngredient = State["customIngredients"][number];

export const FLAG_DEFS: [string, string][] = [
  ["meat", "Meat"], ["fish", "Fish"], ["shellfish", "Shellfish"], ["egg", "Egg"],
  ["dairy", "Dairy"], ["gluten", "Gluten"], ["wheat", "Wheat"], ["peanut", "Peanut"],
  ["tree-nut", "Tree nuts"], ["soy", "Soy"], ["sesame", "Sesame"], ["mustard", "Mustard"],
  ["onion", "Onion"], ["garlic", "Garlic"], ["mushroom", "Mushroom"], ["corn", "Corn"],
  ["seed", "Seeds"], ["legume", "Legumes"],
];

export function CustomIngredientModal(props: {
  token: string;
  editing?: CustomIngredient | null;
  presetName?: string;
  onClose: () => void;
  onSaved: (ingredientId: string, name: string) => void;
  showNotice: (m: string) => void;
}) {
  const e = props.editing;
  const [name, setName] = useState(e?.name ?? props.presetName ?? "");
  const [tier1, setTier1] = useState(e?.tier1 || "Condiments & Sauces");
  const [tier2, setTier2] = useState(e?.tier2 || "Sauces & Marinades");
  const [stapleTier, setStapleTier] = useState(e?.pantryStapleTier ?? 2);
  const [unitKind, setUnitKind] = useState(e?.defaultUnitType || "weight");
  const [region, setRegion] = useState(e?.region ?? "Global");
  const [unitType, setUnitType] = useState(e?.unitType ?? "");
  const [aliases, setAliases] = useState((e?.aliases ?? []).join(", "));
  const [flags, setFlags] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const [id] of FLAG_DEFS) base[id] = e?.flags[id] ?? "not-sure";
    return base;
  });
  const [submitForReview, setSubmitForReview] = useState(e?.status === "pending");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const duplicates = useMemo(() => {
    const q = name.trim().toLowerCase();
    if (q.length < 3 || e) return [];
    return INGREDIENTS.filter((i) =>
      i.name.toLowerCase() === q || i.aliases.some((a) => a.toLowerCase() === q)
      || i.name.toLowerCase().includes(q) || q.includes(i.name.toLowerCase()),
    ).slice(0, 5);
  }, [name, e]);

  async function submit() {
    if (!name.trim()) { setError("Give your ingredient a name."); return; }
    setBusy(true); setError("");
    try {
      const res = await api.saveCustomIngredient({
        token: props.token, id: e?.id, name: name.trim(),
        category: storageCategoryFor(tier1, tier2) as "Pantry", subcategory: tier2, region,
        tier1, tier2, pantryStapleTier: stapleTier,
        defaultUnitType: unitKind as "weight" | "volume" | "count",
        unitType: unitType.trim(),
        aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 12),
        flags: flags as Record<string, "contains" | "free" | "not-sure">,
        submitForReview,
      });
      props.showNotice(submitForReview
        ? `“${name.trim()}” saved to your account and submitted for public catalogue review.`
        : `“${name.trim()}” saved privately to your account — it's ready to use as a pill.`);
      props.onSaved(res.ingredientId, name.trim());
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your ingredient.");
    } finally { setBusy(false); }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Create your own ingredient" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={props.onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-[var(--surface)] p-5" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">{e ? "Edit ingredient" : "Create ingredient"}</h2>
            <p className="text-sm font-bold text-[var(--dim)]">Saves to your account and works right away as a pill, in your pantry, shopping list, matching and recipes. Private to you unless you submit it for the public catalogue.</p>
          </div>
          <button type="button" onClick={props.onClose} aria-label="Close create ingredient" className="rounded-full border border-[var(--border)] px-3 py-1.5 font-extrabold">✕</button>
        </div>
        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="ci-name" className={labelCls}>Ingredient name *</label>
            <input {...FIELDS.saveCustomIngredient.name} id="ci-name" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="e.g. Kokum" className={inputCls} />
          </div>
          {duplicates.length > 0 && (
            <div role="status" className="rounded-2xl bg-[#fdf3e0] p-3 text-sm font-bold text-[#8a5a12]">
              Already in the catalogue — did you mean {duplicates.map((d) => `${d.name} (${hierarchyOf(d).tier1} › ${hierarchyOf(d).tier2})`).join(", ")}? Use that pill instead if it's the same ingredient.
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ci-cat" className={labelCls}>Department (Tier 1)</label>
              <select id="ci-cat" value={tier1} onChange={(ev) => { setTier1(ev.target.value); setTier2(groupsFor(ev.target.value, INGREDIENTS)[0] ?? ""); }} className={inputCls}>
                {[...DEPARTMENTS].sort((a, b) => a.localeCompare(b)).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ci-group" className={labelCls}>Group (Tier 2)</label>
              <select id="ci-group" value={tier2} onChange={(ev) => setTier2(ev.target.value)} className={inputCls}>
                {groupsFor(tier1, INGREDIENTS).map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ci-region" className={labelCls}>Region</label>
              <select id="ci-region" value={region} onChange={(ev) => setRegion(ev.target.value)} className={inputCls}>
                {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ci-staple" className={labelCls}>Pantry staple tier</label>
              <select id="ci-staple" value={stapleTier} onChange={(ev) => setStapleTier(Number(ev.target.value))} className={inputCls}>
                <option value={0}>Tier 0 · assumed/free (salt, oil…)</option>
                <option value={1}>Tier 1 · common staple (half weight)</option>
                <option value={2}>Tier 2 · core ingredient (full weight)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ci-unitkind" className={labelCls}>Default unit type</label>
              <select id="ci-unitkind" value={unitKind} onChange={(ev) => setUnitKind(ev.target.value)} className={inputCls}>
                <option value="weight">Weight (g / kg)</option>
                <option value="volume">Volume (ml / l)</option>
                <option value="count">Count (pieces)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ci-unit" className={labelCls}>Unit type</label>
              <input {...FIELDS.saveCustomIngredient.unitType} id="ci-unit" value={unitType} onChange={(ev) => setUnitType(ev.target.value)} placeholder="e.g. g, ml, pieces, bunch" className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="ci-aliases" className={labelCls}>Other names / other languages (comma separated)</label>
            <input id="ci-aliases" value={aliases} onChange={(ev) => setAliases(ev.target.value)} placeholder="e.g. kokam, garcinia indica" className={inputCls} />
          </div>
          <fieldset>
            <legend className={labelCls}>Dietary / allergen flags — choose “Not sure” whenever you don't know. Not-sure never certifies a recipe as free-from.</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FLAG_DEFS.map(([id, label]) => (
                <div key={id}>
                  <label htmlFor={`ci-flag-${id}`} className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{label}</label>
                  <select id={`ci-flag-${id}`} value={flags[id]} onChange={(ev) => setFlags({ ...flags, [id]: ev.target.value })} className={inputCls}>
                    <option value="not-sure">Not sure</option>
                    <option value="contains">Contains</option>
                    <option value="free">Free of it</option>
                  </select>
                </div>
              ))}
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">Vegan/vegetarian/eggless status follows from meat, fish, shellfish, egg and dairy flags above.</p>
          </fieldset>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">
            <input type="checkbox" checked={submitForReview} onChange={(ev) => setSubmitForReview(ev.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>Submit for public catalogue review (otherwise it stays private to my account)</span>
          </label>
          {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
          <button type="button" disabled={busy} onClick={() => void submit()} className="w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
            {busy ? "Saving…" : e ? "Save ingredient" : "Create ingredient"}
          </button>
        </div>
      </div>
    </div>
  );
}
