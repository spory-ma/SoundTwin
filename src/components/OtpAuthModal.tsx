"use client";

import { useEffect, useState } from "react";
import { KeyRound, Mail, ShieldCheck, X } from "lucide-react";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";

interface OtpAuthModalProps {
  initialEmail?: string;
  exactTwinCount: number;
  audioCousinCount: number;
  title?: string;
  subtitle?: string;
  onAuthenticated: (accessToken: string | null, email: string, userId: string | null) => void;
  onClose: () => void;
}

export function OtpAuthModal({
  initialEmail = "",
  exactTwinCount,
  audioCousinCount,
  title = "Unlock Your Matches",
  subtitle,
  onAuthenticated,
  onClose,
}: OtpAuthModalProps) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabaseReady = isSupabaseConfigured();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!supabaseReady) {
      onAuthenticated(null, cleanEmail, "demo-me");
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      });
      if (otpError) throw otpError;
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.trim().length < 6) {
      setError("Enter the 6- to 8-digit code sent to your email (or click the sign-in link in your email).");
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      if (verifyError) throw verifyError;
      onAuthenticated(
        data.session?.access_token ?? null,
        email.trim(),
        data.session?.user?.id ?? data.user?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setLoading(false);
    }
  };

  const defaultSubtitle =
    exactTwinCount > 0
      ? `We found ${exactTwinCount} potential Exact Twin + ${audioCousinCount} Audio Cousins!`
      : `We found ${audioCousinCount} Audio Cousins right now — plus we'll email you the instant your Exact Twin joins.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-400/15 px-3 py-1 text-xs font-semibold text-lime-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Works in TikTok & IG browsers
            </span>
            <h3 className="mt-3 text-xl font-bold text-white">{title}</h3>
            <p className="mt-1 text-sm text-zinc-400">{subtitle || defaultSubtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === "email" ? (
          <form onSubmit={handleSendCode} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="otp-email-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  id="otp-email-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-3 pl-10 pr-4 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-lime-400 py-3 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:opacity-50"
            >
              {loading
                ? "Sending sign-in email..."
                : supabaseReady
                  ? "Send Sign-In Link / Code"
                  : "Continue in Interactive Demo Mode"}
            </button>
            <p className="text-center text-xs text-zinc-500">
              No password needed. Your email is never shown to other users.
            </p>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
            <div className="rounded-xl border border-lime-400/25 bg-lime-400/10 px-3.5 py-2.5 text-xs text-lime-200">
              Check <strong>{email}</strong> — click the <strong>Sign In link</strong> in the email,
              or enter the numeric code below if included.
            </div>
            <div>
              <label
                htmlFor="otp-code-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Verification Code (6–8 digits)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  id="otp-code-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="12345678"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-3 pl-10 pr-4 text-center font-mono text-lg tracking-[0.28em] text-white placeholder-zinc-600 focus:border-lime-400 focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-lime-400 py-3 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify & Unlock Chat"}
            </button>
            <button
              type="button"
              onClick={() => setStep("email")}
              className="w-full text-center text-xs text-zinc-400 hover:text-white"
            >
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
