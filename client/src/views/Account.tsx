// VIEW layer: account summary, data controls and admin moderation.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";

const FIELDS = actionFields<typeof Actions>();
import { downloadText } from "../services/seo";
import { LANGUAGES, type Lang } from "../models/i18n";
import { TesterOnboarding } from "./Feedback";
import { APP_VERSION } from "../models/recipe";
import { CustomIngredientModal, type CustomIngredient } from "./CustomIngredient";
import type { State } from "../models/recipe";
import { inputCls, labelCls } from "./shared";

/* ---------------- Account ---------------- */
export function AccountView(props: {
  account: State["account"];
  token: string;
  myCount: number; savedCount: number; haveCount: number; shoppingCount: number;
  onAuth: () => void; onSignOut: () => void; onMyRecipes: () => void; onCreate: () => void;
  onDocs: () => void;
  onDeveloper: () => void;
  onTechniques: () => void;
  onClearHistory: () => void;
  showNotice: (m: string) => void;
  invalidate: () => void;
  lang: Lang; setLang: (l: Lang) => void;
  customIngredients: CustomIngredient[];
}) {
  const [editingIng, setEditingIng] = useState<CustomIngredient | null>(null);
  const [createIngOpen, setCreateIngOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = props.account?.isAdmin === true;
  const reports = useQuery({
    queryKey: ["admin-reports"],
    queryFn: () => api.adminListReports({ token: props.token }),
    enabled: isAdmin,
  });
  const feedbackItems = useQuery({
    queryKey: ["admin-feedback"],
    queryFn: () => api.adminListFeedback({ token: props.token }),
    enabled: isAdmin,
  });
  const pendingIngs = useQuery({
    queryKey: ["admin-custom-ingredients"],
    queryFn: () => api.adminListCustomIngredients({ token: props.token }),
    enabled: isAdmin,
  });
  const testers = useQuery({
    queryKey: ["admin-testers"],
    queryFn: () => api.adminListTesters({ token: props.token }),
    enabled: isAdmin,
  });
  const [testerEmail, setTesterEmail] = useState("");
  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api.adminStats({ token: props.token }),
    enabled: isAdmin,
  });
  const changePassword = useMutation({
    mutationFn: async () => api.changePassword({ token: props.token, currentPassword, newPassword }),
    onSuccess: () => { setCurrentPassword(""); setNewPassword(""); setError(""); props.showNotice("Password changed."); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't change your password."),
  });
  const deleteAccount = useMutation({
    mutationFn: async () => api.deleteAccount({ token: props.token, password: deletePassword }),
    onSuccess: () => { props.showNotice("Your account and all its data were deleted."); props.onSignOut(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't delete your account."),
  });

  if (!props.account) {
    return (
      <div className="pt-safe">
        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <h1 className="font-display text-3xl">Your recipe account</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm font-bold text-[var(--dim)]">
            Create a free account and your own recipes, have-it ingredients, saved recipes and shopping list follow you on every device. Choose public or private for each recipe you create.
          </p>
          <button type="button" onClick={props.onAuth} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-extrabold text-[var(--on-accent)]">Sign in / Sign up</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pt-safe">
      <div className="mt-4 flex items-center gap-4">
        <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--basil)] text-2xl font-black text-white">{props.account.name.charAt(0).toUpperCase()}</span>
        <div>
          <h1 className="font-display text-3xl">{props.account.name}</h1>
          <p className="font-bold text-[var(--dim)]">
            {props.account.email}
            {props.account.emailVerified ? " · email verified ✓" : " · email not verified"}
            {isAdmin ? " · Admin" : ""}
            {props.account.isTester ? " · 🧪 Beta tester" : ""}
            {` · ${props.account.plan === "premium" ? "Premium" : "Free"} plan · ${APP_VERSION}`}
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {[
          [`${props.myCount}`, "My recipes"],
          [`${props.savedCount}`, "Saved recipes"],
          [`${props.haveCount}`, "Ingredients I have"],
          [`${props.shoppingCount}`, "Shopping list items"],
        ].map(([n, label]) => (
          <div key={label} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
            <p className="font-display text-3xl">{n}</p>
            <p className="text-sm font-bold text-[var(--dim)]">{label}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={props.onCreate} className="rounded-full bg-[var(--accent)] px-5 py-3 font-extrabold text-[var(--on-accent)]">Create a recipe</button>
        <button type="button" onClick={props.onMyRecipes} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-extrabold">Browse recipes</button>
        <button type="button" onClick={props.onDocs} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-extrabold">Help &amp; documentation</button>
        <button type="button" onClick={props.onTechniques} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-extrabold">👩‍🍳 Chef's Encyclopedia</button>
        <button type="button" onClick={props.onDeveloper} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-extrabold">Developer API & keys</button>
        <button type="button" onClick={props.onSignOut} className="rounded-full border border-[#b3352a] bg-[var(--surface)] px-5 py-3 font-extrabold text-[#b3352a]">Sign out</button>
      </div>
      <p className="mt-4 text-sm font-bold text-[var(--dim)]">Tip: use the “My Recipes” filter on the Recipes tab to see everything you created, public and private. Public recipes appear under “Community” for everyone else.</p>

      <section aria-label="Your plan" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Your plan: {props.account.plan === "premium" ? "Premium" : "Free"}</h2>
        <ul className="mt-2 space-y-1 text-sm font-bold text-[var(--dim)]">
          <li>Free: full library, ingredient matching, dietary filters, create recipes, shopping list, meal planner, collections, household sharing.</li>
          <li>Premium (planned): larger collections and photo storage, advanced meal-plan exports, priority support. No payment is taken in this beta.</li>
        </ul>
      </section>

      <section aria-label="My custom ingredients" className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl">My ingredients</h2>
          <button type="button" onClick={() => setCreateIngOpen(true)} className="rounded-full bg-[var(--basil)] px-4 py-2 text-sm font-extrabold text-white">+ Create ingredient</button>
        </div>
        {props.customIngredients.filter((c) => c.mine).length === 0
          ? <p className="mt-2 text-sm font-bold text-[var(--dim)]">No custom ingredients yet. Create one when something is missing from the catalogue — it stays private unless you submit it for review.</p>
          : <ul className="mt-3 space-y-2">
              {props.customIngredients.filter((c) => c.mine).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--surface2)] p-3">
                  <span className="min-w-0 flex-1 font-extrabold">{c.name} <span className="text-xs font-black uppercase text-[var(--dim)]">{c.category} · {c.status}</span></span>
                  <button type="button" onClick={() => setEditingIng(c)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-extrabold">Edit</button>
                  <button type="button" onClick={() => void api.deleteCustomIngredient({ token: props.token, id: c.id }).then(() => { props.invalidate(); props.showNotice("Ingredient deleted. Recipes using it keep their label."); })}
                    className="rounded-full border border-[#b3352a] px-3 py-1.5 text-sm font-extrabold text-[#b3352a]">Delete</button>
                </li>
              ))}
            </ul>}
        {(createIngOpen || editingIng) && (
          <CustomIngredientModal token={props.token} editing={editingIng}
            onClose={() => { setCreateIngOpen(false); setEditingIng(null); }}
            onSaved={() => props.invalidate()} showNotice={props.showNotice} />
        )}
      </section>

      <section aria-label="Recommendation privacy" className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Recommendations & privacy</h2>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">Recommendations use your selected ingredients, saved/rated/viewed recipes, shopping list and feedback — on this account only. They never recommend recipes that break your selected dietary restrictions, and never anyone else's private recipes.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" aria-pressed={props.account.personalization}
            onClick={() => void api.setPersonalization({ token: props.token, enabled: !props.account!.personalization }).then(() => { props.invalidate(); props.showNotice(props.account!.personalization ? "Personalisation off — recommendations use only your current selection." : "Personalisation on."); }).catch(() => props.showNotice("Couldn't update that setting."))}
            className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">
            Personalisation: {props.account.personalization ? "On" : "Off"}
          </button>
          <button type="button"
            onClick={() => { props.onClearHistory(); void api.clearRecHistory({ token: props.token }).then(() => { props.invalidate(); props.showNotice("Recommendation history cleared."); }).catch(() => props.showNotice("Couldn't clear history.")); }}
            className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">
            Clear recommendation history
          </button>
        </div>
      </section>
      <TesterOnboarding token={props.token} showNotice={props.showNotice} />

      <section aria-label="Account settings" className="mt-6 space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl">Account settings</h2>
        <div>
          <label htmlFor="lang-select-account" className={labelCls}>Interface language</label>
          <select id="lang-select-account" value={props.lang} onChange={(e) => props.setLang(e.target.value as Lang)} className={inputCls}>
            {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
        {!props.account.emailVerified && (
          <div>
            <p className="text-sm font-bold text-[var(--dim)]">Verify your email to secure account recovery. Email delivery switches on when a mail service is configured for this deployment.</p>
            <button type="button" className="mt-2 rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold"
              onClick={() => void api.requestEmailVerification({ token: props.token }).then((d) => props.showNotice(d.message))}>
              Send verification email
            </button>
          </div>
        )}
        <div className="space-y-2">
          <h3 className="font-extrabold">Change password</h3>
          <label className="sr-only" htmlFor="current-password">Current password</label>
          <input {...FIELDS.changePassword.currentPassword} id="current-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" placeholder="Current password" className={inputCls} />
          <label className="sr-only" htmlFor="new-password">New password</label>
          <input {...FIELDS.changePassword.newPassword} id="new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="New password (at least 8 characters)" className={inputCls} />
          <button type="button" disabled={!currentPassword || newPassword.length < 8 || changePassword.isPending} onClick={() => changePassword.mutate()}
            className="rounded-full border border-[var(--accent)] px-4 py-2.5 font-extrabold text-[var(--accent)] disabled:opacity-50">
            {changePassword.isPending ? "Changing…" : "Change password"}
          </button>
        </div>
        <div>
          <h3 className="font-extrabold">Your data</h3>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">Download everything on your account — recipes, inventory, shopping list, saved recipes, ratings, collections and meal plan — as JSON.</p>
          <button type="button" className="mt-2 rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold"
            onClick={() => void api.exportData({ token: props.token }).then((d) => { downloadText("matchmyfridge-my-data.json", d.json, "application/json"); props.showNotice("Your data export was downloaded."); })}>
            Export my data
          </button>
        </div>
        <div className="border-t border-[var(--border)] pt-4">
          <h3 className="font-extrabold text-[#b3352a]">Delete account</h3>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">Permanently deletes your account, recipes, lists, ratings, collections and meal plan. This cannot be undone — export your data first if you want a copy.</p>
          {confirmDelete ? (
            <div className="mt-2 space-y-2">
              <label className="sr-only" htmlFor="delete-password">Password to confirm deletion</label>
              <input {...FIELDS.deleteAccount.password} id="delete-password" type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} autoComplete="current-password" placeholder="Enter your password to confirm" className={inputCls} />
              <div className="flex gap-2">
                <button type="button" disabled={!deletePassword || deleteAccount.isPending} onClick={() => deleteAccount.mutate()}
                  className="rounded-full bg-[#b3352a] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">
                  {deleteAccount.isPending ? "Deleting…" : "Permanently delete my account"}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold">Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="mt-2 rounded-full border border-[#b3352a] px-4 py-2.5 font-extrabold text-[#b3352a]">Delete my account…</button>
          )}
        </div>
        {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
      </section>

      {isAdmin && (
        <section aria-label="Admin moderation" className="mt-6 space-y-4 rounded-3xl border border-[var(--accent)] bg-[var(--surface)] p-5">
          <h2 className="font-display text-2xl">Admin — moderation &amp; stats</h2>
          {stats.data && (
            <p className="text-sm font-bold text-[var(--dim)]">
              {stats.data.accounts} accounts · {stats.data.publicRecipes} public recipes · {stats.data.openReports} open reports
            </p>
          )}
          {stats.data && stats.data.events.length > 0 && (
            <div>
              <h3 className="font-extrabold">Usage, last 30 days (aggregate only)</h3>
              <ul className="mt-1 text-sm font-bold text-[var(--dim)]">
                {stats.data.events.slice(0, 12).map((e, i) => <li key={i}>{e.kind}{e.label ? ` · ${e.label}` : ""}: {e.count}</li>)}
              </ul>
            </div>
          )}
          <div>
            <h3 className="font-extrabold">Reports</h3>
            {(reports.data?.reports ?? []).length === 0 && <p className="mt-1 text-sm font-bold text-[var(--dim)]">No reports.</p>}
            <ul className="mt-2 space-y-2">
              {(reports.data?.reports ?? []).map((r) => (
                <li key={r.id} className="rounded-2xl bg-[var(--surface2)] p-3">
                  <p className="font-extrabold">{r.title} <span className="text-xs font-black uppercase text-[var(--dim)]">{r.status}</span></p>
                  <p className="mt-0.5 text-sm">{r.reason}</p>
                  {r.status === "open" && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(["dismiss", "hide", "delete"] as const).map((action) => (
                        <button key={action} type="button"
                          onClick={() => void api.adminResolveReport({ token: props.token, reportId: r.id, action }).then(() => { void reports.refetch(); props.invalidate(); props.showNotice(`Report resolved: ${action}.`); })}
                          className={`rounded-full px-3.5 py-1.5 text-sm font-extrabold ${action === "delete" ? "bg-[#b3352a] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                          {action === "dismiss" ? "Dismiss" : action === "hide" ? "Hide recipe" : "Delete recipe"}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-extrabold">Bug reports, feedback &amp; tester surveys</h3>
            {(feedbackItems.data?.items ?? []).length === 0 && <p className="mt-1 text-sm font-bold text-[var(--dim)]">Nothing yet.</p>}
            <ul className="mt-2 space-y-2">
              {(feedbackItems.data?.items ?? []).map((f) => (
                <li key={f.id} className="rounded-2xl bg-[var(--surface2)] p-3">
                  <p className="font-extrabold">{f.kind} · {f.category || "—"} · {f.screen || "—"} <span className="text-xs font-black uppercase text-[var(--dim)]">{f.status} · {f.severity}{f.hasScreenshot ? " · screenshot" : ""}</span></p>
                  {f.itemName && <p className="mt-0.5 text-sm"><strong>Item:</strong> {f.itemName}{f.askedBy > 1 ? ` · asked by ${f.askedBy} people` : ""}{f.linkedRef ? ` · linked: ${f.linkedRef}` : ""}</p>}
                  {(f.contactName || f.contactEmail) && <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{f.contactName} · {f.contactEmail}</p>}
                  {f.message && <p className="mt-0.5 whitespace-pre-wrap text-sm">{f.message}</p>}
                  {f.steps && <p className="mt-0.5 text-sm"><strong>Steps:</strong> {f.steps}</p>}
                  {(f.expected || f.actual) && <p className="mt-0.5 text-sm"><strong>Expected:</strong> {f.expected} · <strong>Actual:</strong> {f.actual}</p>}
                  <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">{new Date(f.createdAt).toLocaleString()} · {f.device}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(["reviewing", "fixed", "wontfix", "added", "declined"] as const).map((st) => (
                      <button key={st} type="button" aria-pressed={f.status === st}
                        onClick={() => void api.adminUpdateFeedback({ token: props.token, id: f.id, status: st, linkedRef: st === "added" && f.itemName ? f.itemName : undefined }).then(() => void feedbackItems.refetch())}
                        className={`rounded-full px-3 py-1.5 text-sm font-extrabold ${f.status === st ? "bg-[var(--basil)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                        {st}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-extrabold">Custom ingredients awaiting review</h3>
            {(pendingIngs.data?.items ?? []).length === 0 && <p className="mt-1 text-sm font-bold text-[var(--dim)]">None pending.</p>}
            <ul className="mt-2 space-y-2">
              {(pendingIngs.data?.items ?? []).map((c) => (
                <li key={c.id} className="rounded-2xl bg-[var(--surface2)] p-3">
                  <p className="font-extrabold">{c.name} <span className="text-xs font-black uppercase text-[var(--dim)]">{c.category} · by {c.ownerName}{c.aliases.length ? ` · also: ${c.aliases.join(", ")}` : ""}</span></p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void api.adminReviewCustomIngredient({ token: props.token, id: c.id, decision: "approve" }).then(() => { void pendingIngs.refetch(); props.invalidate(); props.showNotice("Ingredient approved into the public catalogue."); })}
                      className="rounded-full bg-[var(--basil)] px-3.5 py-1.5 text-sm font-extrabold text-white">Approve</button>
                    <button type="button" onClick={() => void api.adminReviewCustomIngredient({ token: props.token, id: c.id, decision: "merge", mergedInto: c.name }).then(() => { void pendingIngs.refetch(); props.invalidate(); props.showNotice("Marked as merged into the existing catalogue entry."); })}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm font-extrabold">Merge into existing</button>
                    <button type="button" onClick={() => void api.adminReviewCustomIngredient({ token: props.token, id: c.id, decision: "decline" }).then(() => { void pendingIngs.refetch(); props.invalidate(); })}
                      className="rounded-full border border-[#b3352a] px-3.5 py-1.5 text-sm font-extrabold text-[#b3352a]">Decline (stays private)</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-extrabold">Beta testers</h3>
            <p className="mt-1 text-sm font-bold text-[var(--dim)]">
              {(testers.data?.testers ?? []).length ? testers.data!.testers.map((t) => `${t.name} (${t.email})`).join(", ") : "No testers flagged yet."}
            </p>
            <div className="mt-2 flex gap-2">
              <label className="sr-only" htmlFor="tester-email">Tester email</label>
              <input {...FIELDS.adminListTesters.email} id="tester-email" type="email" value={testerEmail} onChange={(e) => setTesterEmail(e.target.value)} placeholder="Tester email" className={inputCls} />
              <button type="button" disabled={!testerEmail.trim()}
                onClick={() => void api.adminListTesters({ token: props.token, email: testerEmail.trim(), makeTester: true }).then(() => { void testers.refetch(); props.invalidate(); props.showNotice("Tester flag set."); })}
                className="shrink-0 rounded-full bg-[var(--basil)] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">Make tester</button>
              <button type="button" disabled={!testerEmail.trim()}
                onClick={() => void api.adminListTesters({ token: props.token, email: testerEmail.trim(), makeTester: false }).then(() => { void testers.refetch(); props.invalidate(); })}
                className="shrink-0 rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold disabled:opacity-50">Remove</button>
            </div>
          </div>
          <button type="button" className="rounded-full border border-[var(--border)] px-4 py-2.5 font-extrabold"
            onClick={() => void api.adminBackup({ token: props.token }).then((d) => { downloadText("matchmyfridge-backup.json", d.json, "application/json"); props.showNotice("Backup downloaded (no password material included)."); })}>
            Download app data backup
          </button>
        </section>
      )}
    </div>
  );
}
