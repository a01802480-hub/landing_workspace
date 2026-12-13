"use client";

/**
 * /login — Unified Sign In & Create Account page (Email/Password + Google OAuth 2.0).
 *
 * Uses HttpOnly signed sessions via FastAPI (/api/auth/*) with live password
 * strength feedback and mandatory Terms & Research Disclaimer consent on signup.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Dna, Loader2, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/lib/auth";

type Mode = "login" | "register";

export default function LoginPage() {
  const router = useRouter();
  const { user, googleEnabled, login, register, logout, loginWithGoogle } = useAuth();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pwChecks = useMemo(
    () => ({
      length: password.length >= 10,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      digit: /\d/.test(password),
    }),
    [password],
  );
  const pwStrong = pwChecks.length && pwChecks.upper && pwChecks.lower && pwChecks.digit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        if (!acceptedTerms) {
          setError("Please accept the Terms & Research-Only Disclaimer to create an account.");
          setBusy(false);
          return;
        }
        await register(name, email, password, acceptedTerms);
      }
      router.push("/workspace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-mist transition-colors hover:text-frost"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Protheon
        </Link>
        <Link
          href="/workspace"
          className="inline-flex items-center gap-1 text-xs font-medium text-glow-violet hover:underline"
        >
          Continue as guest <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <section className="glass-card w-full max-w-md p-7 sm:p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-glow-violet/15 text-glow-violet">
            <Dna className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-frost">
            {user ? "Signed in to Protheon" : mode === "login" ? "Sign in to Protheon" : "Create your account"}
          </h1>
          <p className="mt-1 text-xs text-mist">
            {user
              ? `Active session for ${user.email}`
              : "HttpOnly session security · scrypt hashing · Google OAuth 2.0"}
          </p>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="glass-panel p-4 text-xs">
              <p className="font-semibold text-frost">{user.name}</p>
              <p className="mt-0.5 text-mist">{user.email}</p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#0ca30c]">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified {user.provider} session
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Link href="/workspace" className="btn-primary justify-center px-4 py-2.5 text-xs">
                Open Workspace <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-ghost justify-center px-4 py-2 text-xs"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode toggle */}
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-ink-950/10 bg-white/80 p-1">
              {(
                [
                  { id: "login", label: "Sign in" },
                  { id: "register", label: "Create account" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMode(t.id);
                    setError(null);
                  }}
                  className={`rounded-full py-1.5 text-xs font-medium transition-colors ${
                    mode === t.id ? "bg-glow-violet text-white shadow-xs" : "text-mist hover:text-frost"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Google OAuth 2.0 button */}
            <button
              type="button"
              onClick={loginWithGoogle}
              disabled={!googleEnabled}
              title={
                googleEnabled
                  ? "Sign in with Google OAuth 2.0 (PKCE)"
                  : "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to enable"
              }
              className="btn-ghost flex w-full items-center justify-center gap-2.5 px-4 py-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-55"
            >
              <GoogleIcon />
              <span>{googleEnabled ? "Continue with Google" : "Continue with Google (configure in backend/.env)"}</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-ink-950/10" />
              <span className="text-[10px] tracking-widest text-mist/70 uppercase">or with email</span>
              <div className="h-px flex-1 bg-ink-950/10" />
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {mode === "register" && (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-mist">Full name</span>
                  <div className="glass-panel flex items-center gap-2 px-3 py-2">
                    <User className="h-3.5 w-3.5 text-mist/70" />
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      minLength={2}
                      placeholder="Dr. Ada Lovelace"
                      autoComplete="name"
                      className="min-w-0 flex-1 bg-transparent text-xs text-frost outline-none placeholder:text-mist/50"
                    />
                  </div>
                </label>
              )}

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-mist">Email address</span>
                <div className="glass-panel flex items-center gap-2 px-3 py-2">
                  <Mail className="h-3.5 w-3.5 text-mist/70" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="researcher@lab.org"
                    autoComplete="email"
                    className="min-w-0 flex-1 bg-transparent text-xs text-frost outline-none placeholder:text-mist/50"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-mist">Password</span>
                <div className="glass-panel flex items-center gap-2 px-3 py-2">
                  <Lock className="h-3.5 w-3.5 text-mist/70" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={mode === "register" ? 10 : 1}
                    placeholder={mode === "register" ? "Min 10 chars, upper, lower & number" : "••••••••••"}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    className="min-w-0 flex-1 bg-transparent text-xs text-frost outline-none placeholder:text-mist/50"
                  />
                </div>
              </label>

              {mode === "register" && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <PwRule ok={pwChecks.length} label="10+ characters" />
                    <PwRule ok={pwChecks.upper} label="Uppercase letter" />
                    <PwRule ok={pwChecks.lower} label="Lowercase letter" />
                    <PwRule ok={pwChecks.digit} label="At least 1 number" />
                  </div>

                  <label className="flex items-start gap-2 pt-1 text-[11px] leading-snug text-mist">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 rounded border-ink-950/25 accent-glow-violet"
                    />
                    <span>
                      I agree to the Terms &amp; Privacy Policy and understand Protheon is a
                      research-only tool, not for clinical diagnostics.
                    </span>
                  </label>
                </>
              )}

              {error && (
                <p role="alert" className="rounded-xl bg-[#c13b3b]/10 px-3 py-2 text-xs text-[#c13b3b]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || (mode === "register" && !pwStrong)}
                className="btn-primary flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs disabled:opacity-45"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {mode === "login" ? "Sign in" : "Create account"}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function PwRule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? "text-[#0ca30c]" : "text-mist/65"}`}>
      <Check className={`h-3 w-3 ${ok ? "opacity-100" : "opacity-30"}`} />
      {label}
    </span>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.32a7.2 7.2 0 0 1 0-4.64V6.59H1.39a12 12 0 0 0 0 10.82l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}
