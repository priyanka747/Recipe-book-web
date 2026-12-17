// VIEW layer: bug/feedback reporting, tester onboarding checklist, tester survey.
import { useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";
import { APP_VERSION } from "../models/recipe";
import { inputCls, labelCls } from "./shared";

const FIELDS = actionFields<typeof Actions>();

export function FeedbackModal(props: { token: string; screen: string; onClose: () => void; showNotice: (m: string) => void }) {
  const [kind, setKind] = useState<"bug" | "feedback" | "contact">("bug");
  const [category, setCategory] = useState("Recipe / dietary label");
  const [severity, setSeverity] = useState<"low" | "medium" | "high" | "blocker">("medium");
  const [message, setMessage] = useState("");
  const [steps, setSteps] = useState("");
  const [expected, setExpected] = useState("");
  const [actual, setActual] = useState("");
  const [screenshot, setScreenshot] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onScreenshot(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Screenshot must be a JPEG, PNG or WebP image."); return; }
    if (file.size > 8 * 1024 * 1024) { setError("Screenshot is too large (max 8 MB)."); return; }
    const url = await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = URL.createObjectURL(file);
    });
    setScreenshot(url);
  }

  async function submit() {
    if (!message.trim() && !actual.trim()) { setError("Please describe the problem or your feedback."); return; }
    setBusy(true); setError("");
    try {
      await api.submitFeedback({
        token: props.token || undefined, kind, category, screen: props.screen,
        message, steps, expected, actual, severity, screenshot,
        device: `${navigator.userAgent} · ${window.innerWidth}x${window.innerHeight} · app ${APP_VERSION}`,
      });
      props.showNotice("Thank you — your report was saved for review.");
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your report. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Report a bug or send feedback" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={props.onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-[var(--surface)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Report / feedback</h2>
            <p className="text-sm font-bold text-[var(--dim)]">Screen: {props.screen} · App {APP_VERSION}. Device and browser info are attached automatically.</p>
          </div>
          <button type="button" onClick={props.onClose} aria-label="Close feedback form" className="rounded-full border border-[var(--border)] px-3 py-1.5 font-extrabold">✕</button>
        </div>
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fb-kind" className={labelCls}>Type</label>
              <select id="fb-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={inputCls}>
                <option value="bug">Bug report</option>
                <option value="feedback">Feedback / idea</option>
                <option value="contact">Contact</option>
              </select>
            </div>
            <div>
              <label htmlFor="fb-category" className={labelCls}>Category</label>
              <select id="fb-category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                {["Recipe / dietary label", "Search / filters", "Account / sign-in", "Shopping list", "Layout on my phone", "Missing recipe / ingredient", "Copyright concern", "Other"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          {kind === "bug" && (
            <>
              <div>
                <label htmlFor="fb-steps" className={labelCls}>Steps to reproduce</label>
                <textarea {...FIELDS.submitFeedback.steps} id="fb-steps" value={steps} onChange={(e) => setSteps(e.target.value)} rows={2} placeholder="1. I searched… 2. I tapped…" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fb-expected" className={labelCls}>Expected</label>
                  <textarea {...FIELDS.submitFeedback.expected} id="fb-expected" value={expected} onChange={(e) => setExpected(e.target.value)} rows={2} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="fb-actual" className={labelCls}>Actual</label>
                  <textarea {...FIELDS.submitFeedback.actual} id="fb-actual" value={actual} onChange={(e) => setActual(e.target.value)} rows={2} className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="fb-severity" className={labelCls}>Severity</label>
                <select id="fb-severity" value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className={inputCls}>
                  <option value="low">Low — minor</option>
                  <option value="medium">Medium — annoying</option>
                  <option value="high">High — blocks a task</option>
                  <option value="blocker">Blocker — app unusable / wrong allergen label</option>
                </select>
              </div>
            </>
          )}
          <div>
            <label htmlFor="fb-message" className={labelCls}>{kind === "bug" ? "Anything else?" : "Your message"}</label>
            <textarea {...FIELDS.submitFeedback.message} id="fb-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className={inputCls} />
          </div>
          <div>
            <label htmlFor="fb-shot" className={labelCls}>Screenshot (optional, JPEG/PNG/WebP)</label>
            <input id="fb-shot" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void onScreenshot(e.target.files?.[0])} className="w-full text-sm font-bold" />
            {screenshot && <img src={screenshot} alt="Your attached screenshot preview" className="mt-2 max-h-40 rounded-2xl border border-[var(--border)]" />}
          </div>
          {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
          <button type="button" disabled={busy} onClick={() => void submit()} className="w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
            {busy ? "Sending…" : "Send report"}
          </button>
        </div>
      </div>
    </div>
  );
}

const TESTER_TASKS = [
  "Sign up, then sign out and sign in again",
  "Select ingredients you actually have and check the % match makes sense",
  "Search “eggless vanilla cake” and open it",
  "Turn on 2–3 dietary restrictions at the same time (e.g. Vegan + Gluten-Free + Nut-Free) and check every result truly fits",
  "On a recipe: check-have one missing ingredient, add another to the shopping list",
  "Create your own recipe — first Private, then switch it to Public",
  "Try the baked sections: Cookies, Biscuits, Muffins, Cakes, Loaves, Energy Bars",
  "Use it on your phone in the kitchen: is text readable, are buttons easy to tap?",
  "Report anything confusing, wrong, slow or missing with the Report button",
];

export function TesterOnboarding(props: { token: string; showNotice: (m: string) => void }) {
  const [done, setDone] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("rb-tester-tasks") ?? "[]") as number[]); } catch { return new Set(); }
  });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toggle = (i: number) => {
    const next = new Set(done);
    if (next.has(i)) next.delete(i); else next.add(i);
    setDone(next);
    localStorage.setItem("rb-tester-tasks", JSON.stringify([...next]));
  };
  const questions: [string, string][] = [
    ["worked", "What worked well?"],
    ["confused", "What confused you?"],
    ["wrongLabels", "Any wrong recipe or dietary/allergen labels? (please name the recipe)"],
    ["missing", "Missing recipes or ingredients you expected?"],
    ["weekly", "Would you use this weekly? Why / why not?"],
    ["wish", "One feature you wish it had"],
  ];
  async function submitSurvey() {
    setBusy(true);
    try {
      const message = questions.map(([k, q]) => `${q}\n${answers[k] ?? ""}`).join("\n\n");
      await api.submitFeedback({
        token: props.token || undefined, kind: "survey", category: "Tester survey", screen: "tester",
        message, device: `${navigator.userAgent} · app ${APP_VERSION}`,
      });
      props.showNotice("Thank you — your tester survey was saved.");
      setAnswers({});
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "Couldn't send the survey.");
    } finally { setBusy(false); }
  }
  return (
    <section aria-label="Beta tester onboarding" className="mt-6 space-y-4 rounded-3xl border border-[var(--turmeric)] bg-[var(--surface)] p-5">
      <h2 className="font-display text-2xl">Welcome, beta tester</h2>
      <p className="text-sm font-bold text-[var(--dim)]">
        Thank you for testing MatchMyFridge before launch (version {APP_VERSION}) — What should I cook today? Cook from what you have. No more wastage. Your job is simple: cook with it like you normally would,
        try the tasks below, and tell us honestly what is confusing, wrong or missing. Honest criticism helps more than praise.
      </p>
      <p role="alert" className="rounded-2xl bg-[#fdf3e0] p-3 text-sm font-extrabold text-[#8a5a12]">
        ⚠ Allergen warning: dietary and free-from labels are worked out from ingredient lists and are still being verified.
        Always double-check every ingredient yourself before cooking for anyone with an allergy. If a label looks wrong, report it as a blocker.
      </p>
      <div>
        <h3 className="font-extrabold">Tester task checklist ({done.size}/{TESTER_TASKS.length} done)</h3>
        <ul className="mt-2 space-y-2">
          {TESTER_TASKS.map((task, i) => (
            <li key={task}>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">
                <input type="checkbox" checked={done.has(i)} onChange={() => toggle(i)} className="mt-0.5 h-5 w-5 shrink-0" />
                <span className={done.has(i) ? "line-through opacity-60" : ""}>{task}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="font-extrabold">Short tester survey</h3>
        <div className="mt-2 space-y-3">
          {questions.map(([k, q]) => (
            <div key={k}>
              <label htmlFor={`survey-${k}`} className={labelCls}>{q}</label>
              <textarea id={`survey-${k}`} value={answers[k] ?? ""} onChange={(e) => setAnswers({ ...answers, [k]: e.target.value })} rows={2} className={inputCls} />
            </div>
          ))}
          <button type="button" disabled={busy} onClick={() => void submitSurvey()} className="rounded-full bg-[var(--basil)] px-5 py-2.5 font-extrabold text-white disabled:opacity-50">
            {busy ? "Sending…" : "Send tester survey"}
          </button>
        </div>
      </div>
    </section>
  );
}

export const ENQUIRY_TYPES = [
  "Missing ingredient", "Missing recipe", "Missing category or cuisine",
  "Feature suggestion", "General enquiry", "Bug",
] as const;

export function EnquiryModal(props: {
  token: string;
  account: { name: string; email: string } | null;
  presetItem?: string;
  onClose: () => void;
  showNotice: (m: string) => void;
}) {
  const [name, setName] = useState(props.account?.name ?? "");
  const [email, setEmail] = useState(props.account?.email ?? "");
  const [type, setType] = useState<string>("Missing recipe");
  const [itemName, setItemName] = useState(props.presetItem ?? "");
  const [categoryCuisine, setCategoryCuisine] = useState("");
  const [details, setDetails] = useState("");
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState("");

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Photo must be a JPEG, PNG or WebP image."); return; }
    if (file.size > 8 * 1024 * 1024) { setError("Photo is too large (max 8 MB)."); return; }
    const url = await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = URL.createObjectURL(file);
    });
    setPhoto(url);
  }

  async function submit() {
    if (!name.trim()) { setError("Please add your name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Please enter a valid email address."); return; }
    if (type.startsWith("Missing") && !itemName.trim()) { setError("Please name the missing item."); return; }
    setBusy(true); setError("");
    try {
      const res = await api.submitFeedback({
        token: props.token || undefined, kind: "enquiry", category: type, screen: "enquiry",
        message: [categoryCuisine.trim() ? `Category/cuisine: ${categoryCuisine.trim()}` : "", details.trim()].filter(Boolean).join("\n"),
        screenshot: photo, contactName: name.trim(), contactEmail: email.trim(), itemName: itemName.trim(),
        device: `${navigator.userAgent} · app ${APP_VERSION}`,
      });
      setThanks(res.askedBy > 1
        ? `Thank you! You're one of ${res.askedBy} people who asked for “${itemName.trim()}” — that helps us prioritise it.`
        : "Thank you! Your suggestion was saved and will be reviewed. We'll add missing items to MatchMyFridge as they are approved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your enquiry. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Enquiry and suggest a missing item" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={props.onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-[var(--surface)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Can't find it? Suggest it</h2>
            <p className="text-sm font-bold text-[var(--dim)]">Enquiries and missing ingredients, recipes or categories for MatchMyFridge (MatchMyFridge.com).</p>
          </div>
          <button type="button" onClick={props.onClose} aria-label="Close enquiry form" className="rounded-full border border-[var(--border)] px-3 py-1.5 font-extrabold">✕</button>
        </div>
        {thanks ? (
          <div className="mt-4">
            <p role="status" className="rounded-2xl bg-[var(--basil-bg)] p-4 font-bold text-[var(--basil)]">{thanks}</p>
            <button type="button" onClick={props.onClose} className="mt-3 w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)]">Done</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="enq-name" className={labelCls}>Your name *</label>
                <input {...FIELDS.submitFeedback.contactName} id="enq-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} />
              </div>
              <div>
                <label htmlFor="enq-email" className={labelCls}>Email *</label>
                <input {...FIELDS.submitFeedback.contactEmail} id="enq-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="enq-type" className={labelCls}>Type</label>
              <select id="enq-type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
                {ENQUIRY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="enq-item" className={labelCls}>Item name {type.startsWith("Missing") ? "*" : "(if any)"}</label>
              <input {...FIELDS.submitFeedback.itemName} id="enq-item" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="e.g. Kokum, or Eggless Tiramisu" className={inputCls} />
            </div>
            <div>
              <label htmlFor="enq-cat" className={labelCls}>Category / cuisine (if known)</label>
              <input id="enq-cat" value={categoryCuisine} onChange={(e) => setCategoryCuisine(e.target.value)} placeholder="e.g. Pantry · Goan" className={inputCls} />
            </div>
            <div>
              <label htmlFor="enq-details" className={labelCls}>Details</label>
              <textarea {...FIELDS.submitFeedback.message} id="enq-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={3} placeholder="Anything that helps: other names, where it's used, a link…" className={inputCls} />
            </div>
            <div>
              <label htmlFor="enq-photo" className={labelCls}>Photo (optional, JPEG/PNG/WebP)</label>
              <input id="enq-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void onPhoto(e.target.files?.[0])} className="w-full text-sm font-bold" />
              {photo && <img src={photo} alt="Your attached photo preview" className="mt-2 max-h-40 rounded-2xl border border-[var(--border)]" />}
            </div>
            {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
            <button type="button" disabled={busy} onClick={() => void submit()} className="w-full rounded-full bg-[var(--accent)] py-3 font-extrabold text-[var(--on-accent)] disabled:opacity-50">
              {busy ? "Sending…" : "Send enquiry"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
