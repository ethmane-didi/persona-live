"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { ACCOUNT_DISCLOSURE } from "@/lib/disclosure";
import type { Persona } from "@/lib/personas";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { SUPABASE_NOT_CONFIGURED } from "@/lib/supabase/env";
import { Button } from "../ui/Button";
import { ArrowLeftIcon, CheckIcon } from "../ui/icons";
import { Portrait } from "../ui/Portrait";

/** Wait before "Send again", so people don't trip Supabase's email rate limit. */
const RESEND_COOLDOWN_S = 60;

/** Set by app/auth/callback (or a #error in the URL). */
const AUTH_ERRORS: Record<string, string> = {
  expired: "That sign-in link has expired or was already used. Send yourself a new one.",
  other_browser:
    "That link was opened in a different browser from the one that asked for it. Open the email in this browser, or send a new link from the browser you want to use.",
  link: "That sign-in link didn't work. Send yourself a new one.",
  google: "Google sign-in didn't finish. Try again, or use your email instead.",
};

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

type Props = {
  persona: Persona;
  googleEnabled: boolean;
  /** From the URL after a failed magic link / Google redirect. */
  authError: string | null;
  onBack: () => void;
  focusHeading: boolean;
};

export function SignIn({ persona, googleEnabled, authError, onBack, focusHeading }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const sentHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const emailId = useId();
  const supabase = getSupabaseBrowser();

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>(() =>
    !supabase
      ? { kind: "error", message: SUPABASE_NOT_CONFIGURED }
      : authError
        ? { kind: "error", message: AUTH_ERRORS[authError] ?? "Sign-in didn't work. Please try again." }
        : { kind: "idle" },
  );
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (status.kind === "sent") sentHeadingRef.current?.focus();
  }, [status.kind]);

  const sendLink = async (address: string) => {
    if (!supabase) return;
    setStatus({ kind: "sending" });
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      // Supabase's default email link verifies the token, then redirects here with ?code=.
      // (Switch to /auth/confirm once custom SMTP lets us edit the template; see README.)
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?via=email` },
    });
    if (error) {
      setStatus({
        kind: "error",
        message:
          error.status === 429
            ? "Too many emails just now. Supabase's free email sender only allows a few per hour, so wait a bit and try again."
            : `Couldn't send the link: ${error.message}`,
      });
      return;
    }
    setCooldown(RESEND_COOLDOWN_S);
    setStatus({ kind: "sent", email: address });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (address) void sendLink(address);
  };

  const signInWithGoogle = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?via=google` },
    });
    if (error) setStatus({ kind: "error", message: `Couldn't start Google sign-in: ${error.message}` });
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-6 pb-10 motion-safe:animate-fade-in">
      <div>
        <Button variant="ghost" onClick={onBack} className="-ml-3">
          <ArrowLeftIcon className="size-5" />
          Back
        </Button>
      </div>

      <div className="mt-8 flex flex-col items-center text-center">
        <Portrait persona={persona} className="size-24" />

        {status.kind === "sent" ? (
          <>
            <h1
              ref={sentHeadingRef}
              tabIndex={-1}
              className="mt-8 font-display text-3xl font-medium tracking-tight focus:outline-none"
            >
              Check your email
            </h1>
            <p className="mt-3 text-muted">
              We sent a sign-in link to <span className="font-medium text-ink">{status.email}</span>. Open it <strong className="font-medium text-ink">in this browser</strong> and
              you&apos;ll come straight back here, signed in.
            </p>
            <div className="mt-8 flex w-full flex-col gap-3">
              <Button variant="secondary" disabled={cooldown > 0} onClick={() => void sendLink(status.email)}>
                {cooldown > 0 ? `Send again in ${cooldown} s` : "Send again"}
              </Button>
              <Button variant="ghost" onClick={() => setStatus({ kind: "idle" })}>
                Use a different email
              </Button>
            </div>
            <p className="mt-6 flex items-start gap-2 text-left text-sm text-muted">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>Nothing there? Check your spam folder. The link works once and expires after an hour.</span>
            </p>
          </>
        ) : (
          <>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mt-8 font-display text-3xl font-medium tracking-tight text-balance focus:outline-none"
            >
              Sign in to talk with {persona.name}
            </h1>
            <p className="mt-3 text-muted">No password: we&apos;ll email you a link.</p>

            {status.kind === "error" && (
              <p
                role="alert"
                className="mt-6 w-full rounded-xl bg-danger/10 px-4 py-3 text-left text-sm text-danger ring-1 ring-danger/30"
              >
                {status.message}
              </p>
            )}

            <form onSubmit={submit} className="mt-6 flex w-full flex-col gap-3 text-left">
              <label htmlFor={emailId} className="text-sm font-medium">
                Email
              </label>
              <input
                id={emailId}
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={!supabase}
                className="min-h-12 rounded-xl bg-surface px-4 text-base ring-1 ring-line placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
              <Button type="submit" size="lg" disabled={!supabase || status.kind === "sending"}>
                {status.kind === "sending" ? "Sending…" : "Send me a link"}
              </Button>
            </form>

            {googleEnabled && supabase && (
              <>
                <div className="my-6 flex w-full items-center gap-3 text-sm text-muted" aria-hidden="true">
                  <span className="h-px flex-1 bg-line" />
                  or
                  <span className="h-px flex-1 bg-line" />
                </div>
                <Button variant="secondary" size="lg" onClick={signInWithGoogle} className="w-full">
                  Continue with Google
                </Button>
              </>
            )}
          </>
        )}
      </div>

      <p className="mt-auto pt-10 text-center text-xs text-muted">{ACCOUNT_DISCLOSURE}</p>
    </div>
  );
}
