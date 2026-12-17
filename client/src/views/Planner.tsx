// VIEW layer: meal planner, collections, leftover/expiry suggestions and
// barcode-assisted ingredient adding.
import { useMemo, useRef, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import { COMMON_DIETARY, DIETARY_BY_ID, INGREDIENTS, ING_BY_ID, type Recipe, type State } from "../models/recipe";
import { matchOf, searchScore } from "../controllers/search";
import { buildShoppingList, groupShoppingLines, shoppingListText } from "../controllers/shoppingList";
import { buildMealPrepPlan, mealPrepText, type PlannedMeal } from "../controllers/mealPrep";
import { t, type Lang } from "../models/i18n";
import { inputCls, labelCls } from "./shared";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;

function dateKey(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}
function dateLabel(key: string): string {
  return new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Monday of the week `offsetWeeks` from the current week (Mon-Sun schedule). */
function mondayKey(offsetWeeks: number): string {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offsetWeeks * 7);
  return localKey(d);
}
function addDaysKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localKey(d);
}

export function Planner(props: {
  account: State["account"];
  token: string;
  recipes: Recipe[];
  have: Set<string>;
  toggleHave: (id: string) => void;
  collections: State["collections"];
  mealPlan: State["mealPlan"];
  inventoryExpiry: State["inventoryExpiry"];
  inventoryQuantity: State["inventoryQuantity"];
  household: State["household"];
  invalidate: () => void;
  onAuth: () => void;
  onOpen: (r: Recipe) => void;
  addToShopping: (items: { ingredientId: string; label: string; note: string }[]) => void;
  showNotice: (m: string) => void;
  lang: Lang;
  saved: Set<string>;
  prepChecks: State["prepChecks"];
}) {
  const [collectionName, setCollectionName] = useState("");
  const [planSearch, setPlanSearch] = useState("");
  const [planTarget, setPlanTarget] = useState<{ date: string; slot: string } | null>(null);
  const [barcode, setBarcode] = useState("");
  const [barcodeMsg, setBarcodeMsg] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [hhName, setHhName] = useState("");
  const [hhCode, setHhCode] = useState("");
  const [hhItem, setHhItem] = useState("");
  const [remindersOn, setRemindersOn] = useState(() => localStorage.getItem("rb-reminders") === "on");

  const [weekOffset, setWeekOffset] = useState(0);
  const [pickerSource, setPickerSource] = useState<"search" | "saved" | "recommended">("search");
  const [pickerDietary, setPickerDietary] = useState<Set<string>>(new Set());
  const [planServings, setPlanServings] = useState(4);
  const [swapSource, setSwapSource] = useState<number | null>(null);
  const [showWeekShopping, setShowWeekShopping] = useState(false);
  const [showPrep, setShowPrep] = useState(false);

  const byRef = useMemo(() => new Map(props.recipes.map((r) => [r.ref, r])), [props.recipes]);
  const weekStart = mondayKey(weekOffset);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i)),
    [weekStart],
  );
  const weekMeals = useMemo<PlannedMeal[]>(() => props.mealPlan
    .filter((m) => days.includes(m.date))
    .map((m) => {
      const recipe = byRef.get(m.recipeRef);
      return recipe ? { date: m.date, slot: m.slot, recipe, servings: m.servings } : null;
    })
    .filter((x): x is PlannedMeal => x !== null), [props.mealPlan, days, byRef]);
  const weekLines = useMemo(
    () => buildShoppingList(weekMeals.map((m) => ({ recipe: m.recipe, servings: m.servings })), props.have),
    [weekMeals, props.have],
  );
  const prepSessions = useMemo(
    () => buildMealPrepPlan(weekMeals, props.recipes),
    [weekMeals, props.recipes],
  );
  const prepDone = useMemo(
    () => new Set(props.prepChecks.filter((c) => c.weekStart === weekStart && c.done).map((c) => c.taskKey)),
    [props.prepChecks, weekStart],
  );
  const planResults = useMemo(() => {
    let pool = pickerSource === "saved"
      ? props.recipes.filter((r) => props.saved.has(r.ref))
      : pickerSource === "recommended"
        ? [...props.recipes]
          .map((r) => ({ r, pct: matchOf(r, props.have, pickerDietary).pct }))
          .filter((x) => x.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 30).map((x) => x.r)
        : props.recipes;
    pool = pool.filter((r) => [...pickerDietary].every((d) => r.dietary.includes(d)));
    const q = planSearch.trim();
    if (q) {
      pool = pool.map((r) => ({ r, score: searchScore(r, q) }))
        .filter((x) => x.score !== null)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((x) => x.r);
    }
    return pool.slice(0, 12);
  }, [planSearch, props.recipes, props.saved, props.have, pickerSource, pickerDietary]);

  // Leftovers: ingredients expiring within 4 days, recipes that use them.
  const expiring = useMemo(() => {
    const soon = dateKey(4);
    return Object.entries(props.inventoryExpiry)
      .filter(([, date]) => date <= soon)
      .sort((a, b) => a[1].localeCompare(b[1]));
  }, [props.inventoryExpiry]);
  const useItUp = useMemo(() => {
    if (!expiring.length) return [];
    const ids = new Set(expiring.map(([id]) => id));
    return props.recipes
      .map((r) => ({ r, uses: r.ing.filter((i) => ids.has(i.id)).length, pct: matchOf(r, props.have).pct }))
      .filter((x) => x.uses > 0)
      .sort((a, b) => b.uses - a.uses || b.pct - a.pct)
      .slice(0, 6);
  }, [expiring, props.recipes, props.have]);

  async function startScan() {
    const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setBarcodeMsg("Barcode scanning isn't supported on this device/browser — type the ingredient name below instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      setBarcodeMsg("Point the camera at a barcode…");
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              setBarcode(codes[0].rawValue);
              setBarcodeMsg(`Scanned ${codes[0].rawValue}. Now confirm which ingredient it is below.`);
              stopScan();
              return;
            }
          } catch { /* keep scanning */ }
          window.setTimeout(tick, 400);
        };
        void tick();
      });
    } catch {
      setBarcodeMsg("Camera access was blocked — type the ingredient name below instead.");
    }
  }
  function stopScan() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  }

  const barcodeMatches = useMemo(() => {
    const q = barcode.trim().toLowerCase();
    if (q.length < 2 || /^\d+$/.test(q)) return [];
    return INGREDIENTS.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 8);
  }, [barcode]);

  if (!props.account) {
    return (
      <div className="pt-safe">
        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <h1 className="font-display text-3xl">{t(props.lang, "mealPlanner")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm font-bold text-[var(--dim)]">
            Sign in to plan meals, organise collections, track ingredient expiry and get “use it up” suggestions.
          </p>
          <button type="button" onClick={props.onAuth} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-extrabold text-[var(--on-accent)]">Sign in / Sign up</button>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-safe">
      <h1 className="font-display mt-4 text-3xl">{t(props.lang, "mealPlanner")}</h1>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        Schedule what you'll cook for the whole week (Mon–Sun), generate one shopping
        list for the week, then follow the meal-prep plan after shopping.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Week navigation">
        <button type="button" onClick={() => setWeekOffset(weekOffset - 1)}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-extrabold">← Previous week</button>
        <button type="button" onClick={() => setWeekOffset(0)} aria-pressed={weekOffset === 0}
          className={`rounded-full border px-4 py-2 font-extrabold ${weekOffset === 0 ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
          This week
        </button>
        <button type="button" onClick={() => setWeekOffset(weekOffset + 1)}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-extrabold">Next week →</button>
        <span className="font-extrabold" role="status">
          Week of {dateLabel(weekStart)} · {weekMeals.length} meal{weekMeals.length === 1 ? "" : "s"} planned
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button"
          onClick={() => void api.copyMealWeek({ token: props.token, fromWeekStart: mondayKey(weekOffset - 1), toWeekStart: weekStart })
            .then((d) => { props.invalidate(); props.showNotice(d.copied ? `Copied ${d.copied} meals from last week.` : "Last week had no meals to copy."); })
            .catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't copy that week."))}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">
          Copy previous week here
        </button>
        <button type="button"
          onClick={() => void api.copyMealWeek({ token: props.token, fromWeekStart: weekStart, toWeekStart: mondayKey(weekOffset + 1) })
            .then((d) => { props.invalidate(); props.showNotice(d.copied ? `Copied ${d.copied} meals to next week.` : "Plan some meals first, then copy the week."); })
            .catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't copy that week."))}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">
          Copy this week to next
        </button>
        <button type="button" aria-expanded={showWeekShopping} disabled={!weekMeals.length}
          onClick={() => setShowWeekShopping(!showWeekShopping)}
          className="rounded-full bg-[var(--basil)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">
          🛒 Shopping list from this week
        </button>
        <button type="button" aria-expanded={showPrep} disabled={!weekMeals.length}
          onClick={() => setShowPrep(!showPrep)}
          className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-[var(--on-accent)] disabled:opacity-50">
          🍳 Meal-prep plan
        </button>
      </div>
      {swapSource !== null && (
        <p role="status" className="mt-2 rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-extrabold">
          Swapping: tap “Swap here” on the meal you want to exchange with.
          <button type="button" onClick={() => setSwapSource(null)} className="ml-2 underline">Cancel swap</button>
        </p>
      )}

      {showWeekShopping && weekMeals.length > 0 && (
        <section aria-label="Shopping list from this week" className="mt-4 rounded-3xl border border-[var(--basil)] bg-[var(--surface)] p-4">
          <h2 className="font-display text-2xl">Shopping list — week of {dateLabel(weekStart)}</h2>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">
            Combined from {weekMeals.length} planned meals, servings counted, ingredients
            you already have subtracted, grouped by department.
          </p>
          {groupShoppingLines(weekLines.filter((l) => !l.haveIt && !l.assumed)).map(([dept, items]) => (
            <div key={dept} className="mt-3">
              <h3 className="text-sm font-black uppercase tracking-wide text-[var(--dim)]">{dept}</h3>
              <ul className="mt-1 space-y-1">
                {items.map((l) => (
                  <li key={l.ingredientId} className="flex flex-wrap gap-x-2 font-bold">
                    <span>{l.label}</span>
                    <span className="text-[var(--accent)]">{l.quantity}</span>
                    <span className="text-xs font-bold text-[var(--dim)]">for {l.forRecipes.join(", ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {weekLines.some((l) => l.haveIt && !l.assumed) && (
            <p className="mt-3 text-sm font-bold text-[var(--basil)]">
              Already have (subtracted): {weekLines.filter((l) => l.haveIt && !l.assumed).map((l) => l.label).join(", ")}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button"
              onClick={() => props.addToShopping(weekLines.filter((l) => !l.haveIt && !l.assumed).map((l) => ({
                ingredientId: l.ingredientId, label: l.label, note: `${l.quantity} · week of ${dateLabel(weekStart)}`,
              })))}
              className="rounded-full bg-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--on-accent)]">
              Add all to shopping list
            </button>
            <button type="button"
              onClick={() => void api.saveShoppingList({
                token: props.token, name: `Week of ${dateLabel(weekStart)}`,
                recipes: weekMeals.map((m) => ({ ref: m.recipe.ref, title: m.recipe.title, servings: m.servings })),
                items: weekLines.filter((l) => !l.assumed).map((l) => ({
                  ingredientId: l.ingredientId, label: l.label, quantity: l.quantity,
                  department: l.department, done: l.haveIt,
                })),
              }).then(() => { props.invalidate(); props.showNotice("Saved as a named list on the Shopping tab."); })
                .catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't save that list."))}
              className="rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)]">
              Save named list
            </button>
            <button type="button"
              onClick={async () => {
                const text = shoppingListText(`Shopping list — week of ${dateLabel(weekStart)}`, weekLines);
                try {
                  if (navigator.share) await navigator.share({ title: "Weekly shopping list", text });
                  else { await navigator.clipboard.writeText(text); props.showNotice("Weekly shopping list copied."); }
                } catch { /* cancelled */ }
              }}
              className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Share / copy</button>
            <button type="button" onClick={() => window.print()}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Print</button>
          </div>
        </section>
      )}

      {showPrep && weekMeals.length > 0 && (
        <section aria-label="Meal prep plan" className="mt-4 rounded-3xl border border-[var(--accent)] bg-[var(--surface)] p-4">
          <h2 className="font-display text-2xl">Meal-prep plan — after shopping</h2>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">
            Total estimated prep + cooking: about {prepSessions.reduce((n, s) => n + s.estimatedMinutes, 0)} minutes
            across the week. Tick tasks off — they save to your account.
            Fridge guidance is general: cooked food 3–4 days, reheat until steaming hot (74°C / 165°F).
          </p>
          {prepSessions.map((session) => (
            <div key={session.id} className="mt-4">
              <h3 className="font-display text-xl">{session.title}</h3>
              <p className="text-sm font-bold text-[var(--dim)]">{session.when} · about {session.estimatedMinutes} minutes</p>
              <ul className="mt-2 space-y-2">
                {session.tasks.map((task) => {
                  const doneTask = prepDone.has(task.key);
                  return (
                    <li key={task.key} className="flex items-start gap-3 rounded-2xl bg-[var(--surface2)] p-3">
                      <input type="checkbox" checked={doneTask} aria-label={`Done: ${task.text.slice(0, 60)}`}
                        onChange={() => void api.togglePrepCheck({
                          token: props.token, weekStart, taskKey: task.key, done: !doneTask,
                        }).then(props.invalidate)}
                        className="mt-1 h-6 w-6 shrink-0 accent-[#2f7d3b]" />
                      <span className={doneTask ? "text-[var(--dim)] line-through" : "font-bold"}>
                        <span className="mr-2 rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-black uppercase text-[var(--accent)]">
                          {task.kind.replace("-", " ")} · {task.minutes} min
                        </span>
                        {task.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button"
              onClick={async () => {
                const text = `Meal-prep plan — week of ${dateLabel(weekStart)}\n\n${mealPrepText(prepSessions)}`;
                try {
                  if (navigator.share) await navigator.share({ title: "Meal-prep plan", text });
                  else { await navigator.clipboard.writeText(text); props.showNotice("Meal-prep plan copied."); }
                } catch { /* cancelled */ }
              }}
              className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Share / copy prep plan</button>
            <button type="button" onClick={() => window.print()}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Print</button>
            <button type="button"
              onClick={async () => {
                if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
                if ("Notification" in window && Notification.permission === "granted") {
                  new Notification("MatchMyFridge meal prep", {
                    body: `Prep session 1 after shopping: about ${prepSessions[0]?.estimatedMinutes ?? 0} minutes. ${weekMeals.length} meals planned this week.`,
                  });
                  props.showNotice("Prep reminder sent to this device.");
                } else {
                  props.showNotice("Notifications aren't available here — the checklist above is your reminder.");
                }
              }}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Remind me to prep</button>
          </div>
        </section>
      )}

      <section aria-label="Weekly meal schedule" className="mt-4 space-y-3">
        {days.map((date) => (
          <div key={date} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-display text-xl">
              {new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long" })}
              <span className="ml-2 text-base text-[var(--dim)]">
                {date === dateKey(0) ? "Today · " : ""}{dateLabel(date)}
              </span>
            </h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {SLOTS.map((slot) => {
                const entry = props.mealPlan.find((m) => m.date === date && m.slot === slot);
                const recipe = entry ? byRef.get(entry.recipeRef) : undefined;
                return (
                  <div key={slot} className="rounded-2xl bg-[var(--surface2)] p-3">
                    <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{slot}</p>
                    {recipe && entry ? (
                      <div className="mt-1">
                        <button type="button" onClick={() => props.onOpen(recipe)} className="text-left font-extrabold text-[var(--accent)] underline">{recipe.title}</button>
                        <span className="ml-2 inline-flex items-center gap-1 align-middle">
                          <button type="button" aria-label={`Fewer servings of ${recipe.title} on ${dateLabel(date)} ${slot}`}
                            onClick={() => void api.setMealPlan({ token: props.token, date, slot, recipeRef: recipe.ref, servings: Math.max(1, entry.servings - 1) }).then(props.invalidate)}
                            className="h-7 w-7 rounded-full border border-[var(--border)] bg-[var(--surface)] font-black">−</button>
                          <span className="text-sm font-extrabold">{entry.servings} serv.</span>
                          <button type="button" aria-label={`More servings of ${recipe.title} on ${dateLabel(date)} ${slot}`}
                            onClick={() => void api.setMealPlan({ token: props.token, date, slot, recipeRef: recipe.ref, servings: Math.min(100, entry.servings + 1) }).then(props.invalidate)}
                            className="h-7 w-7 rounded-full border border-[var(--border)] bg-[var(--surface)] font-black">+</button>
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                          <button type="button" className="text-xs font-extrabold text-[var(--basil)] underline"
                            onClick={() => {
                              const scale = entry.servings / Math.max(1, recipe.serves);
                              const missing = recipe.ing.filter((i) => !props.have.has(i.id));
                              if (!missing.length) props.showNotice("You already have everything for this recipe.");
                              else props.addToShopping(missing.map((i) => ({
                                ingredientId: i.id, label: i.label,
                                note: `${i.qty ? Math.round(i.qty * scale * 100) / 100 : ""} ${i.unit}`.trim(),
                              })));
                            }}>
                            Add missing to shopping
                          </button>
                          <button type="button" className="text-xs font-extrabold underline"
                            onClick={() => { setPlanTarget({ date, slot }); setPlanSearch(""); setPlanServings(entry.servings); }}>
                            Change
                          </button>
                          {swapSource === null ? (
                            <button type="button" className="text-xs font-extrabold underline"
                              onClick={() => setSwapSource(entry.id)}>Swap</button>
                          ) : swapSource === entry.id ? (
                            <button type="button" className="text-xs font-extrabold text-[var(--accent)] underline"
                              onClick={() => setSwapSource(null)}>Cancel swap</button>
                          ) : (
                            <button type="button" className="text-xs font-extrabold text-[var(--accent)] underline"
                              onClick={() => void api.swapMealPlan({ token: props.token, aId: swapSource, bId: entry.id })
                                .then(() => { setSwapSource(null); props.invalidate(); props.showNotice("Meals swapped."); })
                                .catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't swap those meals."))}>
                              Swap here
                            </button>
                          )}
                          <button type="button" className="text-xs font-extrabold text-[#b3352a] underline"
                            onClick={() => void api.removeMealPlan({ token: props.token, id: entry.id }).then(props.invalidate)}>
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button"
                        onClick={() => { setPlanTarget({ date, slot }); setPlanSearch(""); setPlanServings(4); }}
                        className="mt-1 font-extrabold text-[var(--dim)]">
                        + Plan {slot}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {planTarget?.date === date && (
              <div className="mt-3 rounded-2xl border border-[var(--accent)] p-3">
                <label htmlFor={`plan-search-${date}`} className={labelCls}>Choose a recipe for {planTarget.slot} · {dateLabel(date)}</label>
                <div className="mb-2 flex flex-wrap gap-2" aria-label="Recipe source">
                  {([["search", "Search"], ["saved", "♥ Saved"], ["recommended", "Recommended"]] as const).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={pickerSource === id}
                      onClick={() => setPickerSource(id)}
                      className={`rounded-full border px-3 py-1.5 text-sm font-extrabold ${pickerSource === id ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)]"}`}>
                      {label}
                    </button>
                  ))}
                  <span className="ml-auto inline-flex items-center gap-1">
                    <label htmlFor={`plan-servings-${date}`} className="text-sm font-extrabold">Servings</label>
                    <input {...FIELDS.setMealPlan.servings} id={`plan-servings-${date}`} value={planServings}
                      onChange={(e) => setPlanServings(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                      className="w-20 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-bold" />
                  </span>
                </div>
                <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Dietary filters">
                  {COMMON_DIETARY.map((id) => (
                    <button key={id} type="button" aria-pressed={pickerDietary.has(id)}
                      onClick={() => {
                        const next = new Set(pickerDietary);
                        if (next.has(id)) next.delete(id); else next.add(id);
                        setPickerDietary(next);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-xs font-extrabold ${pickerDietary.has(id) ? "border-[var(--basil)] bg-[var(--basil)] text-white" : "border-[var(--border)]"}`}>
                      {DIETARY_BY_ID.get(id)?.label ?? id}
                    </button>
                  ))}
                </div>
                <input id={`plan-search-${date}`} value={planSearch} onChange={(e) => setPlanSearch(e.target.value)} placeholder="Search recipes…" className={`${inputCls} !rounded-full`} autoFocus />
                <div className="mt-2 flex flex-wrap gap-2">
                  {planResults.map((r) => (
                    <button key={r.ref} type="button" className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3 py-1.5 text-sm font-extrabold text-[var(--basil)]"
                      onClick={() => void api.setMealPlan({ token: props.token, date, slot: planTarget.slot as (typeof SLOTS)[number], recipeRef: r.ref, servings: planServings })
                        .then(() => { props.invalidate(); setPlanTarget(null); props.showNotice(`Planned ${r.title} for ${planTarget.slot} (${planServings} servings).`); })}>
                      {r.title}
                    </button>
                  ))}
                  {planResults.length === 0 && <p className="text-sm font-bold text-[var(--dim)]">No recipes match — try another source, search, or clear dietary filters.</p>}
                  <button type="button" onClick={() => setPlanTarget(null)} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-extrabold">Cancel</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </section>

      <section aria-label="Collections" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl">My collections</h2>
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="collection-name">New collection name</label>
          <input {...FIELDS.createCollection.name} id="collection-name" value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="e.g. Weeknight favourites, Festival baking…" className={`${inputCls} flex-1`} />
          <button type="button" disabled={!collectionName.trim()}
            onClick={() => void api.createCollection({ token: props.token, name: collectionName.trim() }).then(() => { props.invalidate(); setCollectionName(""); props.showNotice("Collection created. Add recipes from any recipe page."); })}
            className="shrink-0 rounded-xl bg-[var(--accent)] px-4 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
            Create
          </button>
        </div>
        {props.collections.length === 0 && <p className="mt-3 text-sm font-bold text-[var(--dim)]">No collections yet. Create one, then add recipes from their pages.</p>}
        <div className="mt-3 space-y-3">
          {props.collections.map((c) => (
            <div key={c.id} className="rounded-2xl bg-[var(--surface2)] p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold">{c.name} <span className="text-[var(--dim)]">({c.items.length})</span></h3>
                <button type="button" aria-label={`Delete collection ${c.name}`}
                  onClick={() => void api.deleteCollection({ token: props.token, id: c.id }).then(props.invalidate)}
                  className="text-sm font-extrabold text-[#b3352a]">Delete</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {c.items.map((ref) => {
                  const r = byRef.get(ref);
                  if (!r) return null;
                  return (
                    <button key={ref} type="button" onClick={() => props.onOpen(r)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-bold">
                      {r.title}
                    </button>
                  );
                })}
                {c.items.length === 0 && <p className="text-sm font-bold text-[var(--dim)]">Empty — open a recipe and tap “+ {c.name}”.</p>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Ingredient expiry and leftovers" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl">Use it up — expiry &amp; leftovers</h2>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">Set expiry dates for ingredients you have; recipes using what's expiring soonest appear here.</p>
        {props.have.size === 0 ? (
          <p className="mt-3 text-sm font-bold text-[var(--dim)]">Select ingredients you have on the Recipes tab first.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {[...props.have].slice(0, 30).map((id) => (
              <li key={id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 truncate font-bold">{ING_BY_ID.get(id)?.name ?? id}</span>
                <label className="sr-only" htmlFor={`expiry-${id}`}>Expiry date for {ING_BY_ID.get(id)?.name ?? id}</label>
                <label className="sr-only" htmlFor={`qty-${id}`}>Pantry quantity of {ING_BY_ID.get(id)?.name ?? id}</label>
                <input {...FIELDS.setInventoryQuantity.quantity} id={`qty-${id}`} defaultValue={props.inventoryQuantity[id] ?? ""} placeholder="Qty e.g. 2 bags"
                  onBlur={(e) => { if (e.target.value !== (props.inventoryQuantity[id] ?? "")) void api.setInventoryQuantity({ token: props.token, ingredientId: id, quantity: e.target.value }).then(props.invalidate); }}
                  className="w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2" />
                <input id={`expiry-${id}`} type="date" value={props.inventoryExpiry[id] ?? ""}
                  onChange={(e) => void api.setInventoryExpiry({ token: props.token, ingredientId: id, expiresAt: e.target.value || null }).then(props.invalidate)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2" />
              </li>
            ))}
          </ul>
        )}
        {expiring.length > 0 && (
          <div className="mt-4">
            <h3 className="font-extrabold">Expiring soon: {expiring.map(([id, date]) => `${ING_BY_ID.get(id)?.name ?? id} (${dateLabel(date)})`).join(", ")}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {useItUp.map(({ r, uses, pct }) => (
                <button key={r.ref} type="button" onClick={() => props.onOpen(r)} className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3 py-1.5 text-sm font-extrabold text-[var(--basil)]">
                  {r.title} · uses {uses} · {pct}% match
                </button>
              ))}
              {useItUp.length === 0 && <p className="text-sm font-bold text-[var(--dim)]">No recipes use those yet — try searching the ingredient name.</p>}
            </div>
          </div>
        )}
      </section>

      <section aria-label="Household sharing" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl">Household sharing</h2>
        {props.household ? (
          <div className="mt-2 space-y-3">
            <p className="text-sm font-bold text-[var(--dim)]">
              {props.household.name} · you are {props.household.role} · invite code <span className="font-black text-[var(--text)]">{props.household.inviteCode}</span>
              {" "}· Members: {props.household.members.map((m) => `${m.name} (${m.role})`).join(", ")}
            </p>
            <div>
              <h3 className="font-extrabold">Shared pantry</h3>
              {props.household.pantry.length === 0
                ? <p className="mt-1 text-sm font-bold text-[var(--dim)]">Nothing yet — members' have-it ingredients appear here.</p>
                : <ul className="mt-1 space-y-1 text-sm font-bold">{props.household.pantry.slice(0, 40).map((p, i) => (
                    <li key={i}>{ING_BY_ID.get(p.ingredientId)?.name ?? p.ingredientId}{p.quantity ? ` · ${p.quantity}` : ""} <span className="text-[var(--dim)]">({p.memberName}{p.expiresAt ? `, expires ${p.expiresAt}` : ""})</span></li>
                  ))}</ul>}
            </div>
            <div>
              <h3 className="font-extrabold">Shared shopping list</h3>
              <ul className="mt-1 space-y-1">
                {props.household.shopping.map((item) => (
                  <li key={item.id} className="flex items-center gap-2 text-sm font-bold">
                    <input type="checkbox" checked={item.done} aria-label={`Mark ${item.label} bought`}
                      onChange={() => void api.householdShoppingUpdate({ token: props.token, id: item.id, done: !item.done }).then(props.invalidate)} className="h-5 w-5" />
                    <span className={item.done ? "line-through opacity-50" : ""}>{item.label}{item.note ? ` — ${item.note}` : ""}</span>
                    <button type="button" aria-label={`Remove ${item.label} from household list`}
                      onClick={() => void api.householdShoppingUpdate({ token: props.token, id: item.id, remove: true }).then(props.invalidate)}
                      className="font-extrabold text-[#b3352a]">✕</button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <label className="sr-only" htmlFor="hh-item">Add to household shopping list</label>
                <input {...FIELDS.householdShoppingAdd.label} id="hh-item" value={hhItem} onChange={(e) => setHhItem(e.target.value)} placeholder="Add an item for the household…" className={`${inputCls} flex-1 !rounded-full`} />
                <button type="button" disabled={!hhItem.trim()}
                  onClick={() => void api.householdShoppingAdd({ token: props.token, ingredientId: `custom-${hhItem.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, label: hhItem.trim() }).then(() => { setHhItem(""); props.invalidate(); })}
                  className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">Add</button>
              </div>
            </div>
            <button type="button"
              onClick={() => void api.leaveHousehold({ token: props.token }).then(() => { props.invalidate(); props.showNotice("You left the household."); })}
              className="rounded-full border border-[#b3352a] px-4 py-2.5 font-extrabold text-[#b3352a]">
              {props.household.role === "owner" ? "Delete household" : "Leave household"}
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-sm font-bold text-[var(--dim)]">Share one pantry and shopping list with family. Only members can see or change them; your private recipes stay private.</p>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="hh-name">Household name</label>
              <input {...FIELDS.createHousehold.name} id="hh-name" value={hhName} onChange={(e) => setHhName(e.target.value)} placeholder="Household name, e.g. Patel home" className={`${inputCls} flex-1 !rounded-full`} />
              <button type="button" disabled={!hhName.trim()}
                onClick={() => void api.createHousehold({ token: props.token, name: hhName.trim() }).then((d) => { props.invalidate(); props.showNotice(`Household created — share invite code ${d.inviteCode}.`); }).catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't create household."))}
                className="rounded-full bg-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--on-accent)] disabled:opacity-50">Create</button>
            </div>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="hh-code">Household invite code</label>
              <input {...FIELDS.joinHousehold.inviteCode} id="hh-code" value={hhCode} onChange={(e) => setHhCode(e.target.value)} placeholder="Invite code from family" className={`${inputCls} flex-1 !rounded-full`} />
              <button type="button" disabled={hhCode.trim().length < 4}
                onClick={() => void api.joinHousehold({ token: props.token, inviteCode: hhCode.trim() }).then((d) => { props.invalidate(); props.showNotice(`Joined ${d.name}.`); }).catch((e) => props.showNotice(e instanceof Error ? e.message : "Couldn't join."))}
                className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold disabled:opacity-50">Join</button>
            </div>
          </div>
        )}
      </section>

      <section aria-label="Reminders" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl">Reminders</h2>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">
          {expiring.length ? `${expiring.length} ingredient(s) expiring within 4 days. ` : "Nothing expiring in the next 4 days. "}
          {props.mealPlan.some((m) => m.date === dateKey(0)) ? "You have meals planned today." : "No meals planned for today yet."}
        </p>
        <button type="button" aria-pressed={remindersOn}
          onClick={async () => {
            const next = !remindersOn;
            if (next && "Notification" in window && Notification.permission === "default") await Notification.requestPermission();
            if (next && "Notification" in window && Notification.permission === "granted") {
              new Notification("MatchMyFridge", { body: expiring.length ? `${expiring.length} ingredient(s) expiring soon — check Use it up.` : "Reminders on: expiry and meal-plan nudges will appear here." });
            }
            setRemindersOn(next);
            localStorage.setItem("rb-reminders", next ? "on" : "off");
            props.showNotice(next ? "Reminders on for this device." : "Reminders off.");
          }}
          className="mt-2 rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">
          {remindersOn ? "✓ Reminders on (this device)" : "Turn on expiry & meal-plan reminders"}
        </button>
        <p className="mt-1 text-xs font-bold text-[var(--dim)]">Reminders use your browser's notifications where supported, plus the in-app warnings above.</p>
      </section>

      <section aria-label="Barcode scanning" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl">Add ingredient by barcode</h2>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">Scan a product barcode where your device supports it, or type the ingredient name — manual entry always works.</p>
        {scanning && <video ref={videoRef} className="mt-3 h-52 w-full rounded-2xl bg-black object-cover" playsInline muted aria-label="Barcode scanner camera view" />}
        <div className="mt-3 flex flex-wrap gap-2">
          {scanning ? (
            <button type="button" onClick={stopScan} className="rounded-full border border-[#b3352a] px-4 py-2.5 font-extrabold text-[#b3352a]">Stop scanning</button>
          ) : (
            <button type="button" onClick={startScan} className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Scan barcode</button>
          )}
        </div>
        {barcodeMsg && <p role="status" className="mt-2 text-sm font-bold">{barcodeMsg}</p>}
        <label htmlFor="barcode-manual" className={`${labelCls} mt-3`}>Barcode number or ingredient name</label>
        <input id="barcode-manual" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="e.g. 8901234567890 or paneer" className={`${inputCls} !rounded-full`} />
        <div className="mt-2 flex flex-wrap gap-2">
          {barcodeMatches.map((i) => (
            <button key={i.id} type="button" aria-pressed={props.have.has(i.id)}
              onClick={() => { if (!props.have.has(i.id)) props.toggleHave(i.id); props.showNotice(`${i.name} added to ingredients you have.`); }}
              className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3 py-1.5 text-sm font-extrabold text-[var(--basil)]">
              + I have {i.name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
