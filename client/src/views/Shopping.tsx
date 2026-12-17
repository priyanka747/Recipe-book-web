// VIEW layer: shopping list.
import { useMemo } from "react";
import { api } from "../services/api";
import { ING_BY_ID, type ShopItem, type State } from "../models/recipe";
import { DEPARTMENTS, hierarchyOf } from "../models/hierarchy";
import type { Recipe } from "../models/recipe";
import { ShoppingBuilder } from "./ShoppingBuilder";

/* ---------------- Shopping list ---------------- */
export function Shopping(props: {
  items: ShopItem[];
  account: State["account"];
  token: string;
  guestItems: ShopItem[];
  setGuestItems: (next: ShopItem[]) => void;
  removeFromShopping: (id: string) => void;
  invalidate: () => void;
  onAuth: () => void;
  showNotice: (m: string) => void;
  onBrowse: () => void;
  recipes: Recipe[];
  saved: Set<string>;
  mealPlan: State["mealPlan"];
  have: Set<string>;
  namedLists: State["namedShoppingLists"];
  addToShopping: (items: { ingredientId: string; label: string; note: string }[]) => void;
}) {
  // Grouped by Tier 1 department (how you walk the shop); items merge by
  // canonical ingredient ID, so synonyms never duplicate a line.
  const grouped = useMemo(() => {
    const groups = new Map<string, ShopItem[]>();
    for (const item of props.items) {
      const ing = ING_BY_ID.get(item.ingredientId);
      const dept = ing ? hierarchyOf(ing).tier1 : "Other";
      groups.set(dept, [...(groups.get(dept) ?? []), item]);
    }
    return [...groups.entries()].sort(
      (a, b) => DEPARTMENTS.indexOf(a[0] as typeof DEPARTMENTS[number]) - DEPARTMENTS.indexOf(b[0] as typeof DEPARTMENTS[number]),
    );
  }, [props.items]);

  function setDone(item: ShopItem, done: boolean) {
    if (props.account) {
      void api.updateShopping({ token: props.token, ingredientId: item.ingredientId, done }).then(props.invalidate);
    } else {
      props.setGuestItems(props.guestItems.map((i) => (i.ingredientId === item.ingredientId ? { ...i, done } : i)));
    }
  }
  function clear(which: "done" | "all") {
    if (props.account) {
      void api.updateShopping({ token: props.token, clear: which }).then(props.invalidate);
    } else {
      props.setGuestItems(which === "all" ? [] : props.guestItems.filter((i) => !i.done));
    }
    props.showNotice(which === "all" ? "Shopping list cleared." : "Ticked-off items cleared.");
  }
  async function copyList() {
    const text = props.items.filter((i) => !i.done).map((i) => `• ${i.label}${i.note ? ` — ${i.note}` : ""}`).join("\n");
    try {
      await navigator.clipboard.writeText(`Shopping list\n${text}`);
      props.showNotice("Shopping list copied — paste it anywhere.");
    } catch {
      props.showNotice("Couldn't copy on this device.");
    }
  }

  return (
    <div className="pt-safe">
      <h1 className="font-display mt-4 text-3xl">Shopping list</h1>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        {props.account
          ? `Saved to your account, ${props.account.name} — it follows you across devices.`
          : "You're browsing as a guest. Sign in to save this list to your account."}
      </p>
      {!props.account && (
        <button type="button" onClick={props.onAuth} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)]">Sign in / Sign up</button>
      )}
      <ShoppingBuilder
        recipes={props.recipes} saved={props.saved} mealPlan={props.mealPlan}
        have={props.have} account={props.account} token={props.token}
        namedLists={props.namedLists} addToShopping={props.addToShopping}
        invalidate={props.invalidate} onAuth={props.onAuth} showNotice={props.showNotice}
      />
      {props.items.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-display text-xl">Nothing to buy yet</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Open a recipe and add its missing ingredients here.</p>
          <button type="button" onClick={props.onBrowse} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-extrabold text-[var(--on-accent)]">Browse recipes</button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={copyList} className="rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white">Copy list</button>
            <button type="button" className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-extrabold"
              onClick={async () => {
                const text = grouped.map(([cat, items]) => `${cat}:\n${items.filter((i) => !i.done).map((i) => `• ${i.label}${i.note ? ` — ${i.note}` : ""}`).join("\n")}`).join("\n\n");
                try {
                  if (navigator.share) await navigator.share({ title: "Shopping list", text: `Shopping list\n\n${text}` });
                  else { await navigator.clipboard.writeText(`Shopping list\n\n${text}`); props.showNotice("Shopping list copied — paste it anywhere to share."); }
                } catch { /* cancelled */ }
              }}>
              Share list
            </button>
            <button type="button" onClick={() => window.print()} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-extrabold">Print</button>
            <button type="button" onClick={() => clear("done")} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-extrabold">Clear ticked off</button>
            <button type="button" onClick={() => clear("all")} className="rounded-full border border-[#b3352a] bg-[var(--surface)] px-4 py-2.5 font-extrabold text-[#b3352a]">Clear all</button>
          </div>
          {grouped.map(([cat, items]) => (
            <section key={cat} aria-label={`${cat} shopping items`} className="mt-5">
              <h2 className="text-sm font-black uppercase tracking-wide text-[var(--dim)]">{cat}</h2>
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4">
                {items.map((item) => (
                  <li key={item.ingredientId} className="flex items-center gap-3 py-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <input type="checkbox" checked={item.done} onChange={(e) => setDone(item, e.target.checked)} aria-label={`Bought ${item.label}`} className="h-6 w-6 shrink-0 accent-[#2f7d3b]" />
                      <span className={`min-w-0 ${item.done ? "text-[var(--dim)] line-through" : "font-bold"}`}>
                        <span className="block truncate">{item.label}</span>
                        <span className="block text-sm font-normal text-[var(--dim)]">
                          {item.note ? `${item.note} · ` : ""}{(() => { const ing = ING_BY_ID.get(item.ingredientId); return ing ? `${hierarchyOf(ing).tier2} · by ${hierarchyOf(ing).default_unit_type}` : ""; })()}
                        </span>
                      </span>
                    </label>
                    <button type="button" aria-label={`Remove ${item.label} from shopping list`} onClick={() => props.removeFromShopping(item.ingredientId)} className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-black text-[var(--dim)]">Remove</button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

