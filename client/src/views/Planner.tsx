// VIEW layer: meal planner, collections, leftover/expiry suggestions and
// barcode-assisted ingredient adding.
import { useMemo, useRef, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import { INGREDIENTS, ING_BY_ID, type Recipe, type State } from "../models/recipe";
import { matchOf } from "../controllers/search";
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

  const byRef = useMemo(() => new Map(props.recipes.map((r) => [r.ref, r])), [props.recipes]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => dateKey(i)), []);
  const planResults = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    if (!q) return [];
    return props.recipes.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 8);
  }, [planSearch, props.recipes]);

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

      <section aria-label="Next 7 days" className="mt-4 space-y-3">
        {days.map((date) => (
          <div key={date} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-display text-xl">{date === dateKey(0) ? "Today" : dateLabel(date)}</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {SLOTS.map((slot) => {
                const entry = props.mealPlan.find((m) => m.date === date && m.slot === slot);
                const recipe = entry ? byRef.get(entry.recipeRef) : undefined;
                return (
                  <div key={slot} className="rounded-2xl bg-[var(--surface2)] p-3">
                    <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{slot}</p>
                    {recipe ? (
                      <div className="mt-1">
                        <button type="button" onClick={() => props.onOpen(recipe)} className="text-left font-extrabold text-[var(--accent)] underline">{recipe.title}</button>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          <button type="button" className="text-xs font-extrabold text-[var(--basil)] underline"
                            onClick={() => {
                              const missing = recipe.ing.filter((i) => !props.have.has(i.id));
                              if (!missing.length) props.showNotice("You already have everything for this recipe.");
                              else props.addToShopping(missing.map((i) => ({ ingredientId: i.id, label: i.label, note: `${i.qty || ""} ${i.unit}`.trim() })));
                            }}>
                            Add missing to shopping
                          </button>
                          <button type="button" className="text-xs font-extrabold text-[#b3352a] underline"
                            onClick={() => entry && void api.removeMealPlan({ token: props.token, id: entry.id }).then(props.invalidate)}>
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => { setPlanTarget({ date, slot }); setPlanSearch(""); }} className="mt-1 font-extrabold text-[var(--dim)]">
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
                <input id={`plan-search-${date}`} value={planSearch} onChange={(e) => setPlanSearch(e.target.value)} placeholder="Search recipes…" className={`${inputCls} !rounded-full`} autoFocus />
                <div className="mt-2 flex flex-wrap gap-2">
                  {planResults.map((r) => (
                    <button key={r.ref} type="button" className="rounded-full border border-[var(--basil)] bg-[var(--basil-bg)] px-3 py-1.5 text-sm font-extrabold text-[var(--basil)]"
                      onClick={() => void api.setMealPlan({ token: props.token, date, slot: planTarget.slot as (typeof SLOTS)[number], recipeRef: r.ref })
                        .then(() => { props.invalidate(); setPlanTarget(null); props.showNotice(`Planned ${r.title} for ${planTarget.slot}.`); })}>
                      {r.title}
                    </button>
                  ))}
                  {planSearch.trim() && planResults.length === 0 && <p className="text-sm font-bold text-[var(--dim)]">No recipes match that name.</p>}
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
