// VIEW layer: create / edit recipe form (incl. public/private visibility).
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";
import { COURSES, DIETARY, DIETARY_GROUPS, DISH_TYPES, EQUIPMENT, INGREDIENTS, REGIONS, RIGHTS_BASES, checkCopyright, type Recipe, type RecipeIng, type RightsBasis } from "../models/recipe";
import { inputCls, labelCls } from "./shared";
import { CustomIngredientModal, type CustomIngredient } from "./CustomIngredient";

const FIELDS = actionFields<typeof Actions>();

/* ---------------- Create / edit recipe ---------------- */
export function RecipeForm(props: {
  editing: Recipe | null;
  token: string;
  onCancel: () => void;
  onSaved: (id: number, visibility: "public" | "private") => void;
  customIngredients: CustomIngredient[];
  existingRecipes: Recipe[];
  invalidate: () => void;
  showNotice: (m: string) => void;
}) {
  const [createIngOpen, setCreateIngOpen] = useState(false);
  const e = props.editing;
  const [title, setTitle] = useState(e?.title ?? "");
  const [cuisine, setCuisine] = useState(e?.cuisine ?? "");
  const [course, setCourse] = useState(e?.course ?? "Main Course");
  const [dishType, setDishType] = useState(e?.dishType ?? "Curry");
  const [region, setRegion] = useState(e?.region ?? "Global");
  const [time, setTime] = useState(String(e?.time ?? 30));
  const [serves, setServes] = useState(String(e?.serves ?? 4));
  const [level, setLevel] = useState(e?.level ?? "Easy");
  const [diet, setDiet] = useState<"veg" | "nonveg">(e?.diet === "nonveg" ? "nonveg" : "veg");
  const [eggless, setEggless] = useState(e ? !e.egg : true);
  const [noOg, setNoOg] = useState(e ? !e.og : false);
  const [visibility, setVisibility] = useState<"public" | "private">(e?.visibility ?? "private");
  const [desc, setDesc] = useState(e?.desc ?? "");
  const [tip, setTip] = useState(e?.tip ?? "");
  const [ings, setIngs] = useState<RecipeIng[]>(e?.ing ?? []);
  const [stepsText, setStepsText] = useState((e?.steps ?? []).join("\n"));
  const [dietary, setDietary] = useState<Set<string>>(new Set(e?.dietary ?? []));
  const [keywords, setKeywords] = useState(e?.keywords ?? "");
  const [photo, setPhoto] = useState(e?.photo ?? "");
  const [ingSearch, setIngSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [error, setError] = useState("");
  const [sourceCredit, setSourceCredit] = useState(e?.sourceCredit ?? "");
  const [copyrightAttested, setCopyrightAttested] = useState(e?.copyrightAttested ?? false);
  const [rightsBasis, setRightsBasis] = useState<RightsBasis>(e?.rightsBasis ?? "undeclared");
  const [photoRightsAttested, setPhotoRightsAttested] = useState(e?.photoRightsAttested ?? false);
  const [imported, setImported] = useState(false);
  const [tested, setTested] = useState<"untested" | "self-tested">(e?.tested ?? "untested");
  const [equipment, setEquipment] = useState<Set<string>>(new Set(e?.equipment ?? []));
  const [spice, setSpice] = useState(e?.spice ?? "mild");
  const [budget, setBudget] = useState(e?.budget ?? "everyday");
  const [cost, setCost] = useState(e?.costPerServing ? String(e.costPerServing) : "");
  const [restMinutes, setRestMinutes] = useState(String(e?.restMinutes ?? 0));
  const [components, setComponents] = useState<Set<string>>(new Set(e?.components ?? []));
  const [servingText, setServingText] = useState(e?.servingSuggestions ?? "");
  const [componentSearch, setComponentSearch] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importText, setImportText] = useState("");
  const [importNote, setImportNote] = useState("");

  // Import helper: parse pasted recipe text (from a link, photo transcription
  // or screenshot) into title / ingredients / steps for manual review.
  function runImport() {
    const lines = importText.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length && !importUrl.trim()) { setImportNote("Paste the recipe text first, or add the source link."); return; }
    setImported(true);
    setRightsBasis((prev) => (prev === "undeclared" || prev === "original" || prev === "family-traditional" ? "adapted-permission" : prev));
    setCopyrightAttested(false);
    if (importUrl.trim()) setSourceCredit((prev) => prev || importUrl.trim());
    if (!lines.length) { setImportNote("Source link saved as the credit. Now paste the recipe text (or type it from your photo) and tap Import again — everything stays editable before saving."); return; }
    if (!title.trim()) setTitle(lines[0]!.slice(0, 120));
    const ingLines: string[] = [];
    const stepLines: string[] = [];
    let mode = "ing";
    for (const line of lines.slice(1)) {
      if (/^(ingredients|method|instructions|directions|steps)\b/i.test(line)) { mode = /ingredient/i.test(line) ? "ing" : "steps"; continue; }
      (mode === "ing" ? ingLines : stepLines).push(line.replace(/^[-•*]\s*/, ""));
    }
    const parsed: RecipeIng[] = [];
    for (const line of ingLines.slice(0, 60)) {
      const match = INGREDIENTS.find((i) => line.toLowerCase().includes(i.name.toLowerCase()));
      const qtyMatch = line.match(/([\d.]+)/);
      parsed.push({ id: match?.id ?? `custom-${line.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`, label: match?.name ?? line.slice(0, 80), qty: qtyMatch ? parseFloat(qtyMatch[1]!) : 1, unit: "" });
    }
    if (parsed.length) setIngs(parsed);
    if (stepLines.length) setStepsText(stepLines.join("\n"));
    setImportNote(`Imported ${parsed.length} ingredient lines and ${stepLines.length} steps — please rewrite the method in your own words and review everything before saving. Source credit is kept, and the copyright check below must pass.`);
  }

  const suggestions = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const custom = props.customIngredients.map((c) => ({ id: c.ingredientId, name: c.name, aliases: c.aliases, cat: c.category }));
    return [...INGREDIENTS, ...custom].filter(
      (i) => (i.name.toLowerCase().includes(q) || i.aliases.some((a) => a.toLowerCase().includes(q))) && !ings.some((x) => x.id === i.id),
    ).slice(0, 12);
  }, [ingSearch, ings, props.customIngredients]);

  const save = useMutation({
    mutationFn: async () =>
      api.saveRecipe({
        token: props.token,
        id: e?.userId,
        visibility,
        data: {
          title: title.trim(), cuisine: cuisine.trim(), course, dishType, region,
          time: Math.max(0, parseInt(time, 10) || 0),
          serves: Math.max(1, parseInt(serves, 10) || 1),
          level, diet, og: !noOg, egg: !eggless,
          color: e?.color ?? "#d64533", desc: desc.trim(), tip: tip.trim(),
          ing: ings, steps: stepsText.split("\n").map((s) => s.trim()).filter(Boolean),
          dietary: [...dietary], keywords: keywords.trim(), photo,
          sourceCredit: sourceCredit.trim(), copyrightAttested, rightsBasis, photoRightsAttested, copyrightCheck: null, tested,
          equipment: [...equipment],
          spice: (["none", "mild", "medium", "hot"].includes(spice) ? spice : "mild") as "none" | "mild" | "medium" | "hot",
          budget: (["budget", "everyday", "splurge"].includes(budget) ? budget : "everyday") as "budget" | "everyday" | "splurge",
          costPerServing: Math.max(0, parseFloat(cost) || 0),
          restMinutes: Math.max(0, parseInt(restMinutes, 10) || 0),
          components: [...components],
          servingSuggestions: servingText.trim(),
        },
      }),
    onSuccess: (data) => props.onSaved(data.id, visibility),
    onError: (err) => setError(err instanceof Error ? err.message : "Couldn't save your recipe."),
  });

  // Copyright check runs live, before adding: declaration, credit, photo
  // rights, and a near-verbatim scan against the library + community.
  const copyright = checkCopyright(
    {
      title: title.trim(), desc: desc.trim(),
      steps: stepsText.split("\n").map((x) => x.trim()).filter(Boolean),
      tip: tip.trim(), sourceCredit: sourceCredit.trim(), rightsBasis,
      copyrightAttested, photo, photoRightsAttested, visibility, imported,
    },
    props.existingRecipes,
    e?.ref ?? "",
  );

  function submit() {
    setError("");
    if (!title.trim()) { setError("Give your recipe a title."); return; }
    if (!ings.length) { setError("Add at least one ingredient."); return; }
    if (!stepsText.trim()) { setError("Write at least one method step."); return; }
    if (copyright.status === "blocked") { setError(`Copyright check before adding: ${copyright.blockers[0]}`); return; }
    save.mutate();
  }

  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onCancel} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← Cancel</button>
      <h1 className="font-display mt-3 text-3xl">{e ? "Edit your recipe" : "Create your recipe"}</h1>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">It saves to your account and works with search, filters, ingredient matching and shopping lists — just like library recipes. Making your own spice blend? Choose the Spice Blends category, list the whole spices with quantities, add roast/grind/cool steps, yield and storage in the tip, then create a matching custom ingredient so you can use your blend in other recipes and pills.</p>

      <div className="mt-5 space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <label htmlFor="r-title" className={labelCls}>Recipe title *</label>
          <input {...FIELDS.saveRecipe.data.title} id="r-title" value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="e.g. Mum's Eggless Vanilla Cake" className={inputCls} />
        </div>

        <fieldset>
          <legend className={labelCls}>Who can see this recipe?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([
              ["private", "Private", "Only you. Hidden from everyone else's search and matching."],
              ["public", "Public", "Everyone can find it under Community, with your name on it."],
            ] as const).map(([v, label, help]) => (
              <label key={v} className={`cursor-pointer rounded-2xl border p-3 ${visibility === v ? "border-[var(--accent)] bg-[var(--surface2)]" : "border-[var(--border)]"}`}>
                <span className="flex items-center gap-2 font-extrabold">
                  <input type="radio" name="visibility" value={v} checked={visibility === v} onChange={() => setVisibility(v)} className="h-5 w-5 accent-[#d64533]" />
                  {label}
                </span>
                <span className="mt-1 block text-xs font-bold text-[var(--dim)]">{help}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="r-course" className={labelCls}>Category</label>
            <select id="r-course" value={course} onChange={(ev) => setCourse(ev.target.value)} className={inputCls}>
              {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="r-dish" className={labelCls}>Dish type</label>
            <select id="r-dish" value={dishType} onChange={(ev) => setDishType(ev.target.value)} className={inputCls}>
              {DISH_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="r-region" className={labelCls}>Cuisine / region</label>
            <select id="r-region" value={region} onChange={(ev) => setRegion(ev.target.value)} className={inputCls}>
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="r-cuisine" className={labelCls}>Cuisine name</label>
            <input {...FIELDS.saveRecipe.data.cuisine} id="r-cuisine" value={cuisine} onChange={(ev) => setCuisine(ev.target.value)} placeholder="e.g. Gujarati, Thai, Italian" className={inputCls} />
          </div>
          <div>
            <label htmlFor="r-time" className={labelCls}>Total time (minutes)</label>
            <input id="r-time" type="number" min={0} max={10000} value={time} onChange={(ev) => setTime(ev.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="r-serves" className={labelCls}>Serves</label>
            <input id="r-serves" type="number" min={1} max={100} value={serves} onChange={(ev) => setServes(ev.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="r-level" className={labelCls}>Difficulty</label>
            <select id="r-level" value={level} onChange={(ev) => setLevel(ev.target.value)} className={inputCls}>
              {["Easy", "Medium", "Hard"].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="r-diet" className={labelCls}>Vegetarian?</label>
            <select id="r-diet" value={diet} onChange={(ev) => setDiet(ev.target.value as "veg" | "nonveg")} className={inputCls}>
              <option value="veg">Vegetarian</option>
              <option value="nonveg">Non-vegetarian</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-2 font-extrabold">
            <input type="checkbox" checked={eggless} onChange={(ev) => setEggless(ev.target.checked)} className="h-5 w-5 accent-[#2f7d3b]" />
            Eggless
          </label>
          <label className="flex cursor-pointer items-center gap-2 font-extrabold">
            <input type="checkbox" checked={noOg} onChange={(ev) => setNoOg(ev.target.checked)} className="h-5 w-5 accent-[#2f7d3b]" />
            No onion &amp; garlic
          </label>
        </div>

        <div>
          <span className={labelCls}>Photo (optional)</span>
          {photo && <img src={photo} alt="Your recipe" className="mb-2 h-44 w-full rounded-2xl object-cover" />}
          <label htmlFor="r-photo" className="inline-block cursor-pointer rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">
            {photo ? "Change photo" : "Upload a photo"}
          </label>
          <input
            id="r-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Photo must be a JPEG, PNG or WebP image."); return; }
              if (file.size > 8 * 1024 * 1024) { setError("Photo is too large — please choose one under 8 MB."); return; }
              const img = new Image();
              const url = URL.createObjectURL(file);
              img.onload = () => {
                const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                setPhoto(canvas.toDataURL("image/jpeg", 0.82)); setPhotoRightsAttested(false);
                setError("");
              };
              img.onerror = () => { URL.revokeObjectURL(url); setError("Couldn't read that image."); };
              img.src = url;
            }}
          />
          {photo && <button type="button" onClick={() => { setPhoto(""); setPhotoRightsAttested(false); }} className="ml-2 font-extrabold text-[#b3352a]">Remove</button>}
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">JPEG, PNG or WebP, up to 8 MB. It is resized for fast loading.</p>
        </div>

        <fieldset>
          <legend className={labelCls}>Dietary flags</legend>
          <p className="mb-2 text-xs font-bold text-[var(--dim)]">Free-from and diet tags are also worked out automatically from your ingredients — a tag that contradicts the ingredients is never shown. Tick any extra health or cultural flags that apply.</p>
          <div className="space-y-3">
            {DIETARY_GROUPS.map((group) => (
              <div key={group}>
                <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{group}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {DIETARY.filter((d) => d.group === group).map((def) => {
                    const active = dietary.has(def.id);
                    return (
                      <button key={def.id} type="button" aria-pressed={active} title={def.hint}
                        onClick={() => setDietary((prev) => { const next = new Set(prev); if (next.has(def.id)) next.delete(def.id); else next.add(def.id); return next; })}
                        className={`rounded-full border px-3 py-1.5 text-sm font-extrabold ${active ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                        {active ? "✓ " : ""}{def.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        <div>
          {!e && (
            <details className="rounded-2xl border border-[var(--border)] p-3">
              <summary className="cursor-pointer font-extrabold">Import from a link, photo or screenshot</summary>
              <p className="mt-1 text-xs font-bold text-[var(--dim)]">Paste the source link and the recipe text (copy it, or type it from your photo/screenshot). We split it into title, ingredients and steps — you review and edit everything before saving, and the source credit is kept.</p>
              <label htmlFor="import-url" className={`${labelCls} mt-2`}>Source link (optional)</label>
              <input {...FIELDS.saveRecipe.data.sourceCredit} id="import-url" type="url" value={importUrl} onChange={(ev) => setImportUrl(ev.target.value)} placeholder="https://…" className={inputCls} />
              <label htmlFor="import-text" className={`${labelCls} mt-2`}>Recipe text</label>
              <textarea id="import-text" value={importText} onChange={(ev) => setImportText(ev.target.value)} rows={6} placeholder={"Title\nIngredients\n200 g flour\n…\nMethod\nMix…"} className={inputCls} />
              <button type="button" onClick={runImport} className="mt-2 rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Import into the form</button>
              {importNote && <p role="status" className="mt-2 text-sm font-bold text-[var(--basil)]">{importNote}</p>}
            </details>
          )}
          <fieldset className="rounded-2xl border border-[var(--border)] p-3">
            <legend className="px-1 font-extrabold">© Copyright check — before adding</legend>
            <p className="text-xs font-bold text-[var(--dim)]">Dish names and ingredient lists are facts anyone can use; the written method, description and photos are protected. Every recipe is checked before it is added: declare where it came from, credit the source, and make sure the wording is your own. The text is also scanned against the library and community recipes for near-verbatim copying.</p>
            <label htmlFor="r-rights" className={`${labelCls} mt-2`}>Where does this recipe come from? *</label>
            <select id="r-rights" value={rightsBasis} onChange={(ev) => setRightsBasis(ev.target.value as RightsBasis)} className={inputCls}>
              <option value="undeclared">Choose one…</option>
              {RIGHTS_BASES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            {rightsBasis !== "undeclared" && (
              <p className="mt-1 text-xs font-bold text-[var(--dim)]">{RIGHTS_BASES.find((b) => b.id === rightsBasis)?.help}</p>
            )}
            <label htmlFor="r-source" className={`${labelCls} mt-2`}>Source credit{["adapted-permission", "public-domain", "remix-credit"].includes(rightsBasis) ? " *" : " (if it came from somewhere)"}</label>
            <input {...FIELDS.saveRecipe.data.sourceCredit} id="r-source" value={sourceCredit} onChange={(ev) => setSourceCredit(ev.target.value)} placeholder="e.g. My grandmother, or a website/book name + link" className={inputCls} />
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">
              <input type="checkbox" checked={copyrightAttested} onChange={(ev) => setCopyrightAttested(ev.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
              <span>I confirm this recipe is written in my own words, or I have permission to share it — not copied text from a book, website or another cook. Credit is given above where due.</span>
            </label>
            {photo && (
              <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">
                <input type="checkbox" checked={photoRightsAttested} onChange={(ev) => setPhotoRightsAttested(ev.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
                <span>The photo is mine, or I have permission to use it.</span>
              </label>
            )}
            <div role="status" className={`mt-2 rounded-2xl p-3 text-sm font-bold ${copyright.status === "passed" ? "bg-[var(--basil-bg)] text-[var(--basil)]" : "bg-[#fde8e4] text-[#b3352a]"}`}>
              {copyright.status === "passed"
                ? `✓ Copyright check passed${copyright.closestTitle ? ` — closest existing recipe “${copyright.closestTitle}” is ${Math.round(copyright.similarity * 100)}% similar in wording` : ""}. You can add this recipe.`
                : "Copyright check — fix before adding:"}
              {copyright.blockers.length > 0 && (
                <ul className="mt-1 list-disc space-y-1 pl-5">{copyright.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
              )}
              {copyright.warnings.length > 0 && (
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[#8a5a00]">{copyright.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              )}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="r-tested" className={labelCls}>Tested?</label>
              <select id="r-tested" value={tested} onChange={(ev) => setTested(ev.target.value as typeof tested)} className={inputCls}>
                <option value="untested">Not tested yet</option>
                <option value="self-tested">I cooked &amp; tested it</option>
              </select>
            </div>
            <div>
              <label htmlFor="r-spice" className={labelCls}>Spice level</label>
              <select id="r-spice" value={spice} onChange={(ev) => setSpice(ev.target.value)} className={inputCls}>
                <option value="none">No spice</option><option value="mild">Mild</option><option value="medium">Medium</option><option value="hot">Hot</option>
              </select>
            </div>
            <div>
              <label htmlFor="r-budget" className={labelCls}>Budget</label>
              <select id="r-budget" value={budget} onChange={(ev) => setBudget(ev.target.value)} className={inputCls}>
                <option value="budget">Budget</option><option value="everyday">Everyday</option><option value="splurge">Splurge</option>
              </select>
            </div>
            <div>
              <label htmlFor="r-cost" className={labelCls}>Cost / serving ($)</label>
              <input {...FIELDS.saveRecipe.data.costPerServing} id="r-cost" type="number" step="0.1" value={cost} onChange={(ev) => setCost(ev.target.value)} placeholder="0" className={inputCls} />
            </div>
          </div>
          <fieldset>
            <legend className={labelCls}>Equipment needed</legend>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((eq) => (
                <button key={eq} type="button" aria-pressed={equipment.has(eq)}
                  onClick={() => { const next = new Set(equipment); if (next.has(eq)) next.delete(eq); else next.add(eq); setEquipment(next); }}
                  className={`rounded-full border px-3.5 py-2 text-sm font-extrabold ${equipment.has(eq) ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                  {equipment.has(eq) ? "✓ " : ""}{eq}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="r-rest" className={labelCls}>Resting / fermenting time (minutes)</label>
            <input {...FIELDS.saveRecipe.data.restMinutes} id="r-rest" type="number" value={restMinutes} onChange={(ev) => setRestMinutes(ev.target.value)} className={inputCls} />
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">Shown separately so total time (active + resting) is clear — e.g. batter fermentation, dough proofing.</p>
          </div>
          <fieldset>
            <legend className={labelCls}>Connected recipes (components & pairings)</legend>
            <p className="text-xs font-bold text-[var(--dim)]">Link make-your-own components — batter, dough, pastry sheet, paneer, sauces — or dishes that pair with this one. Your own and public recipes can be linked.</p>
            <label className="sr-only" htmlFor="r-component-search">Search recipes to connect</label>
            <input id="r-component-search" value={componentSearch} onChange={(ev) => setComponentSearch(ev.target.value)} placeholder="Search component recipes — e.g. dosa batter, pastry sheet…" className={`${inputCls} mt-2 !rounded-full`} />
            <div className="mt-2 flex flex-wrap gap-2">
              {props.existingRecipes
                .filter((r) => r.ref !== (e?.ref ?? "") && (components.has(r.ref) || (componentSearch.trim().length >= 2 && r.title.toLowerCase().includes(componentSearch.trim().toLowerCase()))))
                .slice(0, 14)
                .map((r) => (
                  <button key={r.ref} type="button" aria-pressed={components.has(r.ref)} aria-label={`${components.has(r.ref) ? "Unlink" : "Link"} ${r.title}`}
                    onClick={() => { const next = new Set(components); if (next.has(r.ref)) next.delete(r.ref); else next.add(r.ref); setComponents(next); }}
                    className={`rounded-full border px-3 py-1.5 text-sm font-extrabold ${components.has(r.ref) ? "border-[var(--basil)] bg-[var(--basil-bg)] text-[var(--basil)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {components.has(r.ref) ? "✓ " : "+ "}{r.title}
                  </button>
                ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="r-serving" className={labelCls}>Serving suggestions (one per line)</label>
            <textarea {...FIELDS.saveRecipe.data.servingSuggestions} id="r-serving" value={servingText} onChange={(ev) => setServingText(ev.target.value)} rows={3}
              placeholder={"e.g. Maple syrup and fresh berries\nFilter coffee\nRoasted papad"} className={inputCls} />
          </div>
          <label htmlFor="r-keywords" className={labelCls}>Search keywords (optional)</label>
          <input {...FIELDS.saveRecipe.data.keywords} id="r-keywords" value={keywords} onChange={(ev) => setKeywords(ev.target.value)} placeholder="e.g. birthday, festival, lunchbox, one-pot" className={inputCls} />
        </div>

        <div>
          <label htmlFor="r-desc" className={labelCls}>Short description</label>
          <textarea {...FIELDS.saveRecipe.data.desc} id="r-desc" value={desc} onChange={(ev) => setDesc(ev.target.value)} rows={2} placeholder="What makes this dish special?" className={inputCls} />
        </div>

        <div>
          <span className={labelCls}>Ingredients *</span>
          <label className="sr-only" htmlFor="r-ing-search">Search the world ingredient catalogue</label>
          <input id="r-ing-search" value={ingSearch} onChange={(ev) => setIngSearch(ev.target.value)} placeholder="Search ingredients to add — e.g. paneer, miso, plantain…" className={`${inputCls} !rounded-full`} />
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestions.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  aria-label={`Add ${i.name} (${i.cat})`}
                  onClick={() => { setIngs([...ings, { id: i.id, label: i.name, qty: 1, unit: "" }]); setIngSearch(""); }}
                  className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3 py-1.5 text-sm font-extrabold text-[var(--basil)]"
                >
                  + {i.name} <span className="font-bold opacity-70">· {i.cat}</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex gap-2">
            <label className="sr-only" htmlFor="r-custom">Custom ingredient name</label>
            <input id="r-custom" value={customName} onChange={(ev) => setCustomName(ev.target.value)} placeholder="Not in the list? Type your own ingredient" className={`${inputCls} flex-1`} />
            <button
              type="button"
              onClick={() => setCreateIngOpen(true)}
              className="shrink-0 rounded-xl border border-[var(--accent)] px-4 font-extrabold text-[var(--accent)]"
            >
              + Create ingredient
            </button>
          </div>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">Missing ingredient? Create it once with its category and allergen flags — it saves to your account and works in every recipe.</p>
          {createIngOpen && (
            <CustomIngredientModal token={props.token} presetName={customName.trim() || ingSearch.trim()}
              onClose={() => setCreateIngOpen(false)}
              onSaved={(id, name) => { props.invalidate(); setIngs((prev) => [...prev, { id, label: name, qty: 1, unit: "" }]); setCustomName(""); setIngSearch(""); }}
              showNotice={props.showNotice} />
          )}
          {ings.length > 0 && (
            <ul className="mt-3 space-y-2">
              {ings.map((ing, idx) => (
                <li key={`${ing.id}-${idx}`} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-bold">{ing.label}</span>
                  <label className="sr-only" htmlFor={`qty-${idx}`}>Quantity for {ing.label}</label>
                  <input
                    id={`qty-${idx}`} type="number" min={0} step="any" value={ing.qty || ""}
                    onChange={(ev) => setIngs(ings.map((x, j) => (j === idx ? { ...x, qty: parseFloat(ev.target.value) || 0 } : x)))}
                    className="w-20 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2 text-center"
                  />
                  <label className="sr-only" htmlFor={`unit-${idx}`}>Unit for {ing.label}</label>
                  <input
                    id={`unit-${idx}`} value={ing.unit} placeholder="unit"
                    onChange={(ev) => setIngs(ings.map((x, j) => (j === idx ? { ...x, unit: ev.target.value } : x)))}
                    className="w-24 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2"
                  />
                  <button type="button" aria-label={`Remove ${ing.label}`} onClick={() => setIngs(ings.filter((_, j) => j !== idx))} className="h-9 w-9 shrink-0 rounded-full border border-[var(--border)] font-black text-[var(--dim)]">✕</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <label htmlFor="r-steps" className={labelCls}>Method — one step per line *</label>
          <textarea id="r-steps" value={stepsText} onChange={(ev) => setStepsText(ev.target.value)} rows={6} placeholder={"Heat oil and crackle the cumin.\nAdd tomatoes and cook until soft.\n…"} className={inputCls} />
        </div>
        <div>
          <label htmlFor="r-tip" className={labelCls}>Tip (optional)</label>
          <input {...FIELDS.saveRecipe.data.tip} id="r-tip" value={tip} onChange={(ev) => setTip(ev.target.value)} placeholder="A little secret that makes it work" className={inputCls} />
        </div>

        {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
        <button type="button" onClick={submit} disabled={save.isPending} className="w-full rounded-full bg-[var(--accent)] py-3.5 text-base font-extrabold text-[var(--on-accent)] disabled:opacity-60">
          {save.isPending ? "Saving…" : e ? "Save changes" : visibility === "public" ? "Save & publish publicly" : "Save privately to my account"}
        </button>
      </div>
    </div>
  );
}

