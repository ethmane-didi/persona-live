"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import { DisconnectReason, type MediaDeviceFailure } from "livekit-client";
import type { Account } from "@/lib/account";
import type { ConnectionDetails } from "@/lib/connection-details";
import { cameraCaptureOptions, deviceFailureMessage, micCaptureOptions, type DevicePrefs } from "@/lib/media";
import { getPersona, PERSONAS } from "@/lib/personas";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { notifyCallEnded } from "@/lib/token";
import { canStartCall, type Usage } from "@/lib/usage";
import { DeviceCheck } from "./screens/DeviceCheck";
import { End, type CallSummary } from "./screens/End";
import { InCall } from "./screens/InCall";
import { SignIn } from "./screens/SignIn";
import { Welcome } from "./screens/Welcome";
import { AccountBar } from "./ui/AccountBar";

/** The screens: welcome → (sign in) → device check → in-call → end. */
type Step =
  | { kind: "welcome" }
  | { kind: "sign-in" }
  | { kind: "device-check" }
  | { kind: "in-call"; details: ConnectionDetails }
  | { kind: "ended"; summary: CallSummary };

/** The 18+ / AI tick survives the sign-in redirect (the magic link reloads the page). */
const CONSENT_KEY = "lumi:consent";
/** LiveKit's webhook lands a moment after the call ends; refresh minutes again after this. */
const USAGE_RECHECK_MS = 3_000;

type Props = {
  /** The signed-in user (read on the server), or null. */
  account: Account | null;
  /** NEXT_PUBLIC_AUTH_GOOGLE=true once Google is set up in Supabase. */
  googleEnabled: boolean;
  /** "link" / "google" after a failed sign-in redirect. */
  authError: string | null;
  /** From ?persona=… (e.g. "Talk to Kai" on a conversation page). */
  initialPersonaId: string;
  /** ?start=1: skip to the device check when signed in and the 18+ tick is stored. */
  autoStart: boolean;
  /** ?signin=1: open the sign-in screen (the sign-up banner on other pages links here). */
  openSignIn: boolean;
};

/**
 * Supabase sometimes reports a failed link in the URL #fragment
 * (#error=access_denied&error_code=otp_expired&...), which the server can't see.
 */
function hashAuthError(): string | null {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (!hash.get("error") && !hash.get("error_code")) return null;
  return hash.get("error_code") === "otp_expired" ? "expired" : "link";
}

export function TalkToLumi({
  account,
  googleEnabled,
  authError: serverAuthError,
  initialPersonaId,
  autoStart,
  openSignIn,
}: Props) {
  const [authError, setAuthError] = useState<string | null>(serverAuthError);
  const [step, setStep] = useState<Step>(
    serverAuthError || (openSignIn && !account) ? { kind: "sign-in" } : { kind: "welcome" },
  );
  // Focus moves to each new screen's heading, but not on first page load.
  const [navigated, setNavigated] = useState(false);
  const [personaId, setPersonaId] = useState(initialPersonaId);
  const [consent, setConsent] = useState(false);
  const [prefs, setPrefs] = useState<DevicePrefs>({ cameraOn: false });
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(account?.usage ?? null);

  // Set when the call is ending on purpose, so that disconnect isn't shown as an error.
  const leavingRef = useRef(false);
  // When the conversation first went live, for the call length on the end screen.
  const liveSinceRef = useRef<number | null>(null);

  const persona = getPersona(personaId);
  const signedIn = account !== null;

  // Restore the consent tick, and tidy ?signed_in / ?auth_error out of the address bar.
  useEffect(() => {
    const storedConsent = window.localStorage.getItem(CONSENT_KEY) === "1";
    if (storedConsent) setConsent(true);
    if (
      autoStart &&
      storedConsent &&
      account &&
      getPersona(initialPersonaId).available &&
      canStartCall(account.usage)
    ) {
      setNavigated(true);
      setStep({ kind: "device-check" });
    }
    const fromHash = hashAuthError();
    if (fromHash && !account) {
      setAuthError(fromHash);
      setStep({ kind: "sign-in" });
    }
    if (window.location.search || window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const changeConsent = useCallback((value: boolean) => {
    setConsent(value);
    if (value) window.localStorage.setItem(CONSENT_KEY, "1");
    else window.localStorage.removeItem(CONSENT_KEY);
  }, []);

  const refreshUsage = useCallback(async () => {
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      if (res.ok) setUsage((await res.json()) as Usage);
    } catch {
      // Keep the last known value.
    }
  }, []);

  const go = useCallback((next: Step) => {
    setNavigated(true);
    setStep(next);
  }, []);

  const signOut = useCallback(async () => {
    await getSupabaseBrowser()?.auth.signOut();
    window.localStorage.removeItem(CONSENT_KEY);
    window.location.assign("/"); // reload so the server sees the signed-out state
  }, []);

  const endCall = useCallback(
    (sessionId: string, reason: CallSummary["reason"], error: string | null = null) => {
      const since = liveSinceRef.current;
      notifyCallEnded(sessionId);
      go({ kind: "ended", summary: { sessionId, reason, liveMs: since === null ? null : Date.now() - since, error } });
      void refreshUsage();
      setTimeout(() => void refreshUsage(), USAGE_RECHECK_MS);
    },
    [go, refreshUsage],
  );

  const join = useCallback(
    (chosen: DevicePrefs, details: ConnectionDetails) => {
      setPrefs(chosen);
      setDeviceError(null);
      leavingRef.current = false;
      liveSinceRef.current = null;
      go({ kind: "in-call", details });
    },
    [go],
  );

  const sessionId = step.kind === "in-call" ? step.details.sessionId : null;

  const onLive = useCallback(() => {
    liveSinceRef.current ??= Date.now();
  }, []);

  const finish = useCallback(
    (reason: CallSummary["reason"], error: string | null = null) => {
      if (leavingRef.current || sessionId === null) return;
      leavingRef.current = true;
      endCall(sessionId, reason, error);
    },
    [endCall, sessionId],
  );

  const leave = useCallback(() => finish("user"), [finish]);
  const onLimit = useCallback(() => finish("limit"), [finish]);

  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (reason === DisconnectReason.CLIENT_INITIATED) return finish("user");
      // ROOM_DELETED: the agent ended the room at the minutes cap.
      if (reason === DisconnectReason.ROOM_DELETED) return finish("limit");
      finish("error", `The call dropped${reason !== undefined ? ` (${DisconnectReason[reason]})` : ""}.`);
    },
    [finish],
  );

  const onError = useCallback((error: Error) => finish("error", `LiveKit error: ${error.message}`), [finish]);

  const onDeviceFailure = useCallback((failure?: MediaDeviceFailure, kind?: MediaDeviceKind) => {
    setDeviceError(deviceFailureMessage(failure, kind));
  }, []);

  // Stable objects: LiveKitRoom re-applies these when they change identity.
  const audioOptions = useMemo(() => micCaptureOptions(prefs), [prefs]);
  const videoOptions = useMemo(() => (prefs.cameraOn ? cameraCaptureOptions(prefs) : false), [prefs]);

  const accountBar =
    account && step.kind !== "in-call" ? <AccountBar email={account.email} onSignOut={signOut} /> : null;

  let screen;
  switch (step.kind) {
    case "welcome":
      screen = (
        <Welcome
          personas={PERSONAS}
          persona={persona}
          onPersonaChange={setPersonaId}
          consent={consent}
          onConsentChange={changeConsent}
          onStart={() => go({ kind: signedIn ? "device-check" : "sign-in" })}
          onSignIn={() => go({ kind: "sign-in" })}
          signedIn={signedIn}
          usage={usage}
          focusHeading={navigated}
        />
      );
      break;

    case "sign-in":
      screen = (
        <SignIn
          persona={persona}
          googleEnabled={googleEnabled}
          key={authError ?? "none"}
          authError={authError}
          onBack={() => go({ kind: "welcome" })}
          focusHeading={navigated}
        />
      );
      break;

    case "device-check":
      screen = (
        <DeviceCheck
          persona={persona}
          initialPrefs={prefs}
          onJoin={join}
          onBack={() => go({ kind: "welcome" })}
          onSignedOut={() => window.location.assign("/")}
          usage={usage}
          focusHeading={navigated}
        />
      );
      break;

    case "in-call":
      screen = (
        <LiveKitRoom
          serverUrl={step.details.serverUrl}
          token={step.details.participantToken}
          connect
          audio={audioOptions}
          video={videoOptions}
          onDisconnected={onDisconnected}
          onError={onError}
          onMediaDeviceFailure={onDeviceFailure}
        >
          <InCall
            persona={persona}
            prefs={prefs}
            deviceError={deviceError}
            onLive={onLive}
            onLeave={leave}
            maxSeconds={step.details.maxSeconds}
            onLimit={onLimit}
            focusHeading={navigated}
          />
          {/* Plays Lumi's audio track. */}
          <RoomAudioRenderer />
        </LiveKitRoom>
      );
      break;

    case "ended":
      screen = (
        <End
          persona={persona}
          summary={step.summary}
          onTalkAgain={() => go({ kind: "device-check" })}
          onRestart={() => go({ kind: "welcome" })}
          usage={usage}
          focusHeading={navigated}
        />
      );
      break;
  }

  return (
    <div className="relative">
      {accountBar}
      {screen}
    </div>
  );
}
