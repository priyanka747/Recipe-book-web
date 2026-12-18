// VIEW layer: sign-in / sign-up.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { api } from "../services/api";
import { inputCls, labelCls } from "./shared";

const FIELDS = actionFields<typeof Actions>();

/* ---------------- Auth modal ---------------- */
export function AuthModal({ onClose, onSignedIn }: { onClose: () => void; onSignedIn: (token: string, name: string) => void }) {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signup");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [info, setInfo] = useState("");
  const [pending, setPending] = useState<{ token: string; name: string } | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === "signup") {
        const data = await api.signup({ name: name.trim(), email: email.trim(), password });
        setRecoveryCode(data.recoveryCode);
        setPending({ token: data.token, name: data.account.name });
        return data;
      }
      return api.signin({ email: email.trim(), password });
    },
    onSuccess: (data) => { if (mode === "signin") onSignedIn(data.token, data.account.name); },
    onError: (e) => setError(e instanceof Error ? e.message : "Something went wrong. Please try again."),
  });
  const reset = useMutation({
    mutationFn: async () => api.resetPasswordWithRecovery({ email: email.trim(), recoveryCode: resetCode.trim(), newPassword }),
    onSuccess: (data) => { setRecoveryCode(data.recoveryCode); setInfo("Password reset. Sign in with your new password — and save your new recovery code below."); setMode("signin"); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't reset your password."),
  });
  const requestReset = useMutation({
    mutationFn: async () => api.requestPasswordReset({ email: email.trim() }),
    onSuccess: (data) => setInfo(data.message),
    onError: () => setInfo("If an account exists for that email, a reset link will be sent once email delivery is configured."),
  });

  // After a successful sign-up (or password reset) the form is gone: only
  // the one-time recovery code, a copy button, the save-it warning and
  // Continue. Continue signs the new user in and closes the modal.
  if (recoveryCode) {
    const copyCode = async () => {
      try {
        await navigator.clipboard.writeText(recoveryCode);
        setCopied(true);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = recoveryCode;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); setCopied(true); } catch { setCopied(false); }
        ta.remove();
      }
    };
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Save your recovery code">
        <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-6 pb-safe sm:rounded-3xl">
          <h2 className="font-display text-3xl">{pending ? "Account created 🎉" : "Password reset"}</h2>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">
            {pending ? `Welcome${pending.name ? `, ${pending.name}` : ""}! One last step before you start cooking.` : "Sign in with your new password once you've saved the code below."}
          </p>
          <div className="mt-4 rounded-2xl bg-[var(--basil-bg)] p-4" role="status">
            <p className="font-extrabold text-[var(--basil)]">Save your recovery code</p>
            <p className="mt-2 break-all font-mono text-xl font-black tracking-wider">{recoveryCode}</p>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              ⚠️ This code is shown <strong>only once</strong>. If you forget your password, this code is the only way to reset it.
              Save it in your password manager or somewhere safe — do not share it with anyone.
            </p>
            <button type="button" onClick={() => void copyCode()} className="mt-3 rounded-full border border-[var(--basil)] px-5 py-2.5 font-extrabold text-[var(--basil)]">
              {copied ? "Copied ✓" : "Copy recovery code"}
            </button>
          </div>
          {info && <p role="status" className="mt-3 rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">{info}</p>}
          <button
            type="button"
            onClick={() => {
              const p = pending;
              setRecoveryCode("");
              setPending(null);
              if (p) onSignedIn(p.token, p.name);
              else { setMode("signin"); setPassword(""); }
            }}
            className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 text-base font-extrabold text-[var(--on-accent)]"
          >
            I've saved it — continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Sign in"}>
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-6 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between">
          <h2 className="font-display text-3xl">{mode === "signup" ? "Create your account" : mode === "reset" ? "Reset password" : "Welcome back"}</h2>
          <button type="button" onClick={onClose} aria-label="Close sign in" className="h-9 w-9 rounded-full border border-[var(--border)] font-black">✕</button>
        </div>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">Your recipes, ingredients and shopping list save to your account and follow you across devices.</p>
        <div className="mt-4 grid grid-cols-2 rounded-full border border-[var(--border)] p-1" role="tablist" aria-label="Sign in or sign up">
          {(["signup", "signin"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(""); }} className={`rounded-full py-2.5 font-extrabold ${mode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
              {m === "signup" ? "Sign up" : "Sign in"}
            </button>
          ))}
        </div>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (mode === "signup" && !name.trim()) { setError("Please enter your name — it shows on your public recipes."); return; }
            if (!email.trim()) { setError("Please enter your email address."); return; }
            if (mode === "reset") {
              if (!email.trim()) { setError("Please enter your email address."); return; }
              if (resetCode.trim().length < 8) { setError("Enter the recovery code you saved at sign-up."); return; }
              if (newPassword.length < 8) { setError("New password needs at least 8 characters."); return; }
              reset.mutate();
              return;
            }
            if (mode === "signup" && password.length < 8) { setError("Password needs at least 8 characters."); return; }
            if (!password) { setError("Please enter your password."); return; }
            submit.mutate();
          }}
        >
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className={labelCls}>Your name</label>
              <input {...FIELDS.signup.name} id="auth-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Priya" className={inputCls} />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className={labelCls}>Email</label>
            <input {...FIELDS.signup.email} id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" className={inputCls} />
          </div>
          {mode !== "reset" && (
          <div>
            <label htmlFor="auth-password" className={labelCls}>Password</label>
            <input {...FIELDS.signup.password} id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="At least 8 characters" className={inputCls} />
          </div>
          )}
          {mode === "reset" && (
            <>
              <div>
                <label htmlFor="auth-recovery" className={labelCls}>Recovery code</label>
                <input {...FIELDS.resetPasswordWithRecovery.recoveryCode} id="auth-recovery" value={resetCode} onChange={(e) => setResetCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" className={inputCls} />
              </div>
              <div>
                <label htmlFor="auth-new-password" className={labelCls}>New password</label>
                <input {...FIELDS.resetPasswordWithRecovery.newPassword} id="auth-new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" className={inputCls} />
              </div>
              <button type="button" disabled={!email.trim() || requestReset.isPending} onClick={() => requestReset.mutate()} className="text-sm font-extrabold text-[var(--accent)] underline disabled:opacity-50">
                Email me a reset link instead
              </button>
            </>
          )}
          {info && <p role="status" className="rounded-2xl bg-[var(--surface2)] p-3 text-sm font-bold">{info}</p>}
          {error && <p role="alert" className="rounded-2xl bg-[#fde8e4] p-3 text-sm font-bold text-[#b3352a]">{error}</p>}
          <button type="submit" disabled={submit.isPending} className="w-full rounded-full bg-[var(--accent)] py-3.5 text-base font-extrabold text-[var(--on-accent)] disabled:opacity-60">
            {submit.isPending || reset.isPending ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Reset password" : "Sign in"}
          </button>
          {mode === "signin" && (
            <button type="button" onClick={() => { setMode("reset"); setError(""); }} className="w-full text-center text-sm font-extrabold text-[var(--accent)] underline">
              Forgot your password?
            </button>
          )}
          {mode === "reset" && (
            <button type="button" onClick={() => { setMode("signin"); setError(""); }} className="w-full text-center text-sm font-extrabold text-[var(--accent)] underline">
              Back to sign in
            </button>
          )}
          <p className="text-center text-xs font-bold text-[var(--dim)]">Passwords are stored only as strong one-way hashes. At sign-up you get a one-time recovery code for password resets.</p>
        </form>
      </div>
    </div>
  );
}

