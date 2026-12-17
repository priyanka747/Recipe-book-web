// App shell / CONTROLLER composition: wires models + controllers + services
// into the views. Platform specifics live in services/api.ts only.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, sessionStore } from "./services/api";
import { LIBRARY, userToRecipe, type Recipe, type ShopItem } from "./models/recipe";
import { Home } from "./views/Home";
import { Detail } from "./views/Detail";
import { Shopping } from "./views/Shopping";
import { AccountView } from "./views/Account";
import { AuthModal } from "./views/AuthModal";
import { RecipeForm } from "./views/RecipeForm";
import { Docs } from "./views/Docs";
import { Planner } from "./views/Planner";
import { EnquiryModal, FeedbackModal } from "./views/Feedback";
import { Encyclopedia } from "./views/Encyclopedia";
import { Techniques } from "./views/Techniques";
import { Developer } from "./views/Developer";
import { TECHNIQUE_BY_ID } from "./models/techniques";
import { APP_VERSION } from "./models/recipe";
import { registerCustomIngredients } from "./models/dietary";
import { loadLang, saveLang, t, type Lang } from "./models/i18n";
import { loadTheme, saveTheme, type ThemeMode } from "./models/theme";
import { applyPageSeo } from "./services/seo";

type View = "home" | "detail" | "create" | "shopping" | "account" | "plan" | "docs" | "encyclopedia" | "techniques" | "developer";

export function App() {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string>(() => sessionStore.get());
  const state = useQuery({
    queryKey: ["state", token],
    queryFn: () => api.getState(token ? { token } : {}),
  });
  const account = state.data?.account ?? null;

  const [view, setView] = useState<View>("home");
  const [selectedRef, setSelectedRef] = useState<string>("");
  const [editing, setEditing] = useState<Recipe | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [enquiry, setEnquiry] = useState<{ preset: string } | null>(null);
  const [encyclopediaId, setEncyclopediaId] = useState("");
  const [techniqueId, setTechniqueId] = useState("");
  const [viewedRefs, setViewedRefs] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("rb-viewed") ?? "[]") as string[]; } catch { return []; }
  });
  const openRecipe = (ref: string) => {
    setSelectedRef(ref); setView("detail");
    setViewedRefs((prev) => {
      const next = [ref, ...prev.filter((x) => x !== ref)].slice(0, 30);
      try { localStorage.setItem("rb-viewed", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const recFeedback = (ref: string, signal: "not-interested" | "more-like-this") => {
    if (!account) { showNotice("Sign in so recommendations can learn from your feedback."); return; }
    void api.recFeedback({ token, recipeRef: ref, signal }).then(invalidate)
      .catch(() => showNotice("Couldn't save that feedback."));
    showNotice(signal === "more-like-this" ? "Got it — more like this coming up." : "Got it — we'll show less like that.");
  };
  const [lang, setLangState] = useState<Lang>(() => loadLang());
  const setLang = (l: Lang) => { setLangState(l); saveLang(l); };
  const [theme, setThemeState] = useState<ThemeMode>(() => loadTheme());
  const toggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setThemeState(next);
    saveTheme(next);
  };
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  // Privacy-respecting aggregate analytics: one view event per app open.
  useEffect(() => { void api.logEvent({ kind: "view", label: "app" }).catch(() => undefined); }, []);
  const [notice, setNotice] = useState("");

  // have-it inventory: local mirror for instant match updates
  const [have, setHave] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("rb-guest-have") ?? "[]") as string[]); }
    catch { return new Set(); }
  });
  const [guestShopping, setGuestShopping] = useState<ShopItem[]>(() => {
    try { return JSON.parse(localStorage.getItem("rb-guest-shopping") ?? "[]") as ShopItem[]; }
    catch { return []; }
  });
  const syncedAccount = useRef<number | null>(null);

  // When signed in, the account inventory/shopping are the source of truth;
  // merge anything picked as a guest into the account once.
  useEffect(() => {
    if (!state.data) return;
    if (account && syncedAccount.current !== account.id) {
      syncedAccount.current = account.id;
      const merged = new Set([...state.data.inventory, ...have]);
      setHave(merged);
      if (merged.size !== state.data.inventory.length) {
        void api.setInventory({ token, ingredientIds: [...merged] }).then(() =>
          queryClient.invalidateQueries({ queryKey: ["state"] }));
      }
      localStorage.removeItem("rb-guest-have");
      if (guestShopping.length) {
        void api.addShopping({ token, items: guestShopping.map((i) => ({ ingredientId: i.ingredientId, label: i.label, note: i.note })) })
          .then(() => queryClient.invalidateQueries({ queryKey: ["state"] }));
        setGuestShopping([]);
        localStorage.removeItem("rb-guest-shopping");
      }
    }
    if (!account) syncedAccount.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, state.data]);

  // Offline cache: keep the last server state on-device so saved recipes,
  // shopping list and account data stay readable without a connection.
  useEffect(() => {
    if (state.data) {
      try { localStorage.setItem("rb-offline-state", JSON.stringify(state.data)); } catch { /* storage full */ }
    }
  }, [state.data]);
  const cachedState = useMemo(() => {
    if (state.data) return state.data;
    try { return JSON.parse(localStorage.getItem("rb-offline-state") ?? "null") as typeof state.data; }
    catch { return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data, online]);
  const shopping: ShopItem[] = account ? (state.data?.shopping ?? []) : guestShopping;
  const saved = useMemo(() => new Set(state.data?.saved ?? []), [state.data]);
  const userRecipes = useMemo(() => (state.data?.userRecipes ?? []).map(userToRecipe), [state.data]);
  const ratingByRef = useMemo(() => new Map((state.data?.ratings ?? []).map((r) => [r.recipeRef, r])), [state.data]);
  const allRecipes = useMemo(
    () => [...userRecipes, ...LIBRARY].map((r) => {
      const rating = ratingByRef.get(r.ref);
      return rating ? { ...r, ratingAvg: rating.avg, ratingCount: rating.count, myStars: rating.myStars } : r;
    }),
    [userRecipes, ratingByRef],
  );
  const userUpdatedAt = useMemo(
    () => new Map((state.data?.userRecipes ?? []).map((u) => [`user:${u.id}`, u.updatedAt])),
    [state.data],
  );

  useEffect(() => { registerCustomIngredients(state.data?.customIngredients ?? []); }, [state.data?.customIngredients]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const showNotice = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice(""), 3500); };

  function persistHave(next: Set<string>) {
    setHave(next);
    if (account) {
      void api.setInventory({ token, ingredientIds: [...next] }).then(invalidate)
        .catch(() => showNotice("Couldn't save your ingredients — check your connection."));
    } else {
      localStorage.setItem("rb-guest-have", JSON.stringify([...next]));
    }
  }
  function toggleHave(id: string) {
    const next = new Set(have);
    if (next.has(id)) next.delete(id); else next.add(id);
    persistHave(next);
    if (next.has(id) && shopping.some((i) => i.ingredientId === id)) {
      removeFromShopping(id, true);
    }
  }

  function addToShopping(items: { ingredientId: string; label: string; note: string }[]) {
    const fresh = items.filter((i) => !shopping.some((s) => s.ingredientId === i.ingredientId));
    if (!fresh.length) { showNotice("Already on your shopping list."); return; }
    if (account) {
      void api.addShopping({ token, items: fresh }).then(() => { invalidate(); showNotice(`Added ${fresh.length} item${fresh.length > 1 ? "s" : ""} to your shopping list.`); })
        .catch(() => showNotice("Couldn't add to your shopping list."));
    } else {
      const next = [...guestShopping, ...fresh.map((i) => ({ ...i, done: false }))];
      setGuestShopping(next);
      localStorage.setItem("rb-guest-shopping", JSON.stringify(next));
      showNotice("Added to your shopping list. Sign in to save it to your account.");
    }
  }
  function removeFromShopping(ingredientId: string, silent = false) {
    if (account) {
      void api.updateShopping({ token, ingredientId, remove: true }).then(invalidate);
    } else {
      const next = guestShopping.filter((i) => i.ingredientId !== ingredientId);
      setGuestShopping(next);
      localStorage.setItem("rb-guest-shopping", JSON.stringify(next));
    }
    if (!silent) showNotice("Removed from shopping list.");
  }

  function onSignedIn(newToken: string, name: string) {
    sessionStore.set(newToken);
    setToken(newToken);
    setAuthOpen(false);
    showNotice(`Welcome, ${name}! Your recipes, ingredients and shopping list now save to your account.`);
  }
  function signOut() {
    void api.signout({ token }).catch(() => undefined);
    sessionStore.clear();
    setToken("");
    setHave(new Set());
    setView("home");
    showNotice("Signed out. See you soon!");
  }
  function requireAuth(action: string): boolean {
    if (account) return true;
    showNotice(`Sign in to ${action} — it saves to your account.`);
    setAuthOpen(true);
    return false;
  }

  useEffect(() => { window.scrollTo({ top: 0 }); }, [view, selectedRef]);

  const selected = allRecipes.find((r) => r.ref === selectedRef) ?? null;

  useEffect(() => {
    if (view === "detail" && selected) applyPageSeo({ recipe: selected });
    else if (view === "docs") applyPageSeo({ title: "Documentation & Help | MatchMyFridge", description: "How to use MatchMyFridge: ingredient matching, dietary filters, baked sections, accounts, SEO, architecture and deployment." });
    else if (view === "techniques") {
      const tech = TECHNIQUE_BY_ID.get(techniqueId);
      applyPageSeo(tech
        ? { title: `${tech.title} — Chef's Encyclopedia | MatchMyFridge`, description: `${tech.what} ${tech.why}`.slice(0, 300) }
        : { title: "Chef's Encyclopedia of Cooking Techniques | MatchMyFridge", description: "Blanching, tadka, laminating, proofing, fermenting and more — what each technique is, why chefs use it, timings, mistakes and fixes." });
    }
    else if (view === "developer") applyPageSeo({ title: "Developer API & API Key Generator | MatchMyFridge", description: "Versioned /api/v1 for recipes, ingredient matching, dietary filters, encyclopedias and recommendations. Generate an API key, scopes, quotas and docs." });
    else if (view === "account" || view === "shopping" || view === "plan" || view === "create") applyPageSeo({ noindex: true });
    else applyPageSeo({});
  }, [view, selected, techniqueId]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {notice && (
        <div role="status" className="fixed left-1/2 top-safe-offset-3 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl bg-[var(--text)] px-4 py-3 text-center text-sm font-bold text-[var(--bg)] shadow-lg">
          {notice}
        </div>
      )}

      {!online && (
        <p role="status" className="mx-4 mt-3 rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-center text-sm font-extrabold sm:mx-6 lg:mx-10 xl:mx-14">
          You're offline — showing your saved recipes and shopping list from this device{cachedState ? ` (${cachedState.saved.length} saved, ${cachedState.shopping.length} shopping items cached)` : ""}. Changes will sync when you reconnect.
        </p>
      )}
      <main className="w-full px-4 pb-28 sm:px-6 lg:px-10 xl:px-14">
        {view === "home" && (
          <Home
            recipes={allRecipes}
            have={have}
            toggleHave={toggleHave}
            clearHave={() => persistHave(new Set())}
            account={account}
            saved={saved}
            shoppingCount={shopping.filter((i) => !i.done).length}
            onOpen={(r) => openRecipe(r.ref)}
            onAuth={() => setAuthOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
            onAccount={() => setView("account")}
            onTechniques={() => { setTechniqueId(""); setView("techniques"); }}
            shoppingIds={new Set(shopping.map((i) => i.ingredientId))}
            expiringIds={new Set(Object.entries(state.data?.inventoryExpiry ?? {}).filter(([, d]) => d && new Date(d).getTime() < Date.now() + 3 * 86400000).map(([id]) => id))}
            recFeedback={state.data?.recFeedback ?? []}
            viewedRefs={viewedRefs}
            onRecFeedback={recFeedback}
            onCreate={() => { if (requireAuth("create your own recipe")) { setEditing(null); setView("create"); } }}
            loading={state.isPending}
            lang={lang}
            onSuggest={(preset) => setEnquiry({ preset })}
            onEncyclopedia={(id) => { setEncyclopediaId(id); setView("encyclopedia"); }}
            customIngredients={state.data?.customIngredients ?? []}
            token={token}
            showNotice={showNotice}
            invalidate={invalidate}
          />
        )}
        {view === "detail" && selected && (
          <Detail
            recipe={selected}
            have={have}
            toggleHave={toggleHave}
            shopping={shopping}
            addToShopping={addToShopping}
            removeFromShopping={removeFromShopping}
            saved={saved.has(selected.ref)}
            account={account}
            token={token}
            onBack={() => setView("home")}
            onAuth={() => requireAuth("save recipes")}
            onEdit={() => { setEditing(selected); setView("create"); }}
            onDeleted={() => { setView("home"); invalidate(); showNotice("Recipe deleted."); }}
            showNotice={showNotice}
            invalidate={invalidate}
            collections={state.data?.collections ?? []}
            following={state.data?.following ?? []}
            onForked={(id) => { setSelectedRef(`user:${id}`); setView("detail"); }}
            onOpenRecipe={(ref) => openRecipe(ref)}
            onIngredientInfo={(id) => { setEncyclopediaId(id); setView("encyclopedia"); }}
            allRecipes={allRecipes}
            onTechnique={(id) => { setTechniqueId(id); setView("techniques"); }}
          />
        )}
        {view === "detail" && !selected && (
          <div className="py-16 text-center">
            <p className="font-display text-2xl">That recipe isn't available.</p>
            <button type="button" onClick={() => setView("home")} className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--on-accent)]">Back to recipes</button>
          </div>
        )}
        {view === "create" && account && (
          <RecipeForm
            key={editing?.ref ?? "new"}
            editing={editing}
            token={token}
            customIngredients={state.data?.customIngredients ?? []}
            existingRecipes={allRecipes}
            invalidate={invalidate}
            showNotice={showNotice}
            onCancel={() => setView(editing ? "detail" : "home")}
            onSaved={(id, visibility) => {
              invalidate();
              setSelectedRef(`user:${id}`);
              setView("detail");
              showNotice(visibility === "public" ? "Recipe saved and public — everyone can find it now." : "Recipe saved privately to your account.");
            }}
          />
        )}
        {view === "shopping" && (
          <Shopping
            items={shopping}
            account={account}
            token={token}
            guestItems={guestShopping}
            setGuestItems={(next) => { setGuestShopping(next); localStorage.setItem("rb-guest-shopping", JSON.stringify(next)); }}
            removeFromShopping={removeFromShopping}
            invalidate={invalidate}
            onAuth={() => setAuthOpen(true)}
            showNotice={showNotice}
            onBrowse={() => setView("home")}
            recipes={allRecipes}
            saved={saved}
            mealPlan={state.data?.mealPlan ?? []}
            have={have}
            namedLists={state.data?.namedShoppingLists ?? []}
            addToShopping={addToShopping}
          />
        )}
        {view === "plan" && (
          <Planner
            account={account}
            token={token}
            recipes={allRecipes}
            have={have}
            toggleHave={toggleHave}
            collections={state.data?.collections ?? []}
            mealPlan={state.data?.mealPlan ?? []}
            inventoryExpiry={state.data?.inventoryExpiry ?? {}}
            inventoryQuantity={state.data?.inventoryQuantity ?? {}}
            household={state.data?.household ?? null}
            invalidate={invalidate}
            onAuth={() => setAuthOpen(true)}
            onOpen={(r) => { setSelectedRef(r.ref); setView("detail"); }}
            addToShopping={addToShopping}
            showNotice={showNotice}
            lang={lang}
            saved={saved}
            prepChecks={state.data?.prepChecks ?? []}
          />
        )}
        {view === "encyclopedia" && (
          <Encyclopedia
            key={encyclopediaId}
            recipes={allRecipes}
            have={have}
            customIngredients={state.data?.customIngredients ?? []}
            initialId={encyclopediaId}
            onOpenRecipe={(r) => { setSelectedRef(r.ref); setView("detail"); }}
            onBack={() => setView("home")}
          />
        )}
        {view === "techniques" && (
          <Techniques
            key={techniqueId}
            recipes={allRecipes}
            initialId={techniqueId}
            onOpenRecipe={(r) => openRecipe(r.ref)}
            onBack={() => setView("home")}
          />
        )}
        {view === "developer" && (
          <Developer account={account} token={token} onAuth={() => setAuthOpen(true)} showNotice={showNotice} onBack={() => setView("home")} />
        )}
        {view === "docs" && (
          <Docs recipes={allRecipes} userUpdatedAt={userUpdatedAt} lang={lang} setLang={setLang} showNotice={showNotice} />
        )}
        {view === "account" && (
          <AccountView
            account={account}
            token={token}
            onDocs={() => setView("docs")}
            showNotice={showNotice}
            invalidate={invalidate}
            lang={lang}
            setLang={setLang}
            customIngredients={state.data?.customIngredients ?? []}
            myCount={userRecipes.filter((r) => r.source === "mine").length}
            savedCount={saved.size}
            haveCount={have.size}
            shoppingCount={shopping.length}
            onAuth={() => setAuthOpen(true)}
            onSignOut={signOut}
            onMyRecipes={() => setView("home")}
            onCreate={() => { if (requireAuth("create your own recipe")) { setEditing(null); setView("create"); } }}
            onTechniques={() => { setTechniqueId(""); setView("techniques"); }}
            onClearHistory={() => { setViewedRefs([]); try { localStorage.removeItem("rb-viewed"); } catch { /* ignore */ } }}
          />
        )}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="grid w-full grid-cols-6 sm:px-6 lg:px-10 xl:px-14">
          {([
            ["home", t(lang, "recipes")],
            ["create", t(lang, "create")],
            ["shopping", `${t(lang, "shopping")}${shopping.some((i) => !i.done) ? ` (${shopping.filter((i) => !i.done).length})` : ""}`],
            ["plan", t(lang, "plan")],
            ["docs", t(lang, "help")],
            ["account", account ? t(lang, "account") : t(lang, "signIn")],
          ] as [View, string][]).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-label={label}
              aria-current={view === v || (v === "home" && view === "detail") ? "page" : undefined}
              onClick={() => {
                if (v === "create") { if (requireAuth("create your own recipe")) { setEditing(null); setView("create"); } }
                else if (v === "account" && !account) setAuthOpen(true);
                else setView(v);
              }}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[11px] font-extrabold leading-tight ${view === v || (v === "home" && view === "detail") ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
            >
              <NavIcon view={v} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      <button type="button" onClick={() => setFeedbackOpen(true)} aria-label="Report a bug or send feedback"
        className="fixed bottom-safe-offset-20 right-3 z-40 rounded-full bg-[var(--text)] px-4 py-2.5 text-sm font-extrabold text-[var(--bg)] shadow-lg">
        Report / Feedback
      </button>
      <footer className="w-full px-4 pb-24 text-center text-xs font-bold text-[var(--dim)] sm:px-6 lg:px-10 xl:px-14">
        <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => setEnquiry({ preset: "" })} className="rounded-full bg-[var(--basil)] px-5 py-2.5 text-sm font-extrabold text-white">
            Can't find it? Suggest a missing ingredient or recipe
          </button>
          <button type="button" onClick={() => setView("developer")} aria-current={view === "developer" ? "page" : undefined}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-extrabold text-[var(--text)]">
            Developer API
          </button>
        </div>
        <p>MatchMyFridge · What should I cook today? Cook from what you have. No more wastage. · {APP_VERSION}</p>
        <p className="mt-1">Always double-check allergen labels against ingredients.</p>
      </footer>
      {enquiry && <EnquiryModal token={token} account={account} presetItem={enquiry.preset} onClose={() => setEnquiry(null)} showNotice={showNotice} />}
      {feedbackOpen && <FeedbackModal token={token} screen={view} onClose={() => setFeedbackOpen(false)} showNotice={showNotice} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSignedIn={onSignedIn} />}
    </div>
  );
}


function NavIcon({ view }: { view: View }) {
  const paths: Record<string, string> = {
    home: "M4 11h16M5 11a7 7 0 0 1 14 0M12 4v2M3 19h18",
    create: "M12 5v14M5 12h14",
    shopping: "M5 8h14l-1.5 11h-11L5 8ZM9 8a3 3 0 0 1 6 0",
    account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5",
    plan: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4",
    docs: "M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2ZM12 6v14",
    detail: "",
  };
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[view]} />
    </svg>
  );
}
