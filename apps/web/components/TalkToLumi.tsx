"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import { DisconnectReason, type MediaDeviceFailure } from "livekit-client";
import type { ConnectionDetails } from "@/lib/connection-details";
import { cameraCaptureOptions, deviceFailureMessage, micCaptureOptions, type DevicePrefs } from "@/lib/media";
import { getPersona, LUMI, PERSONAS } from "@/lib/personas";
import { DeviceCheck } from "./screens/DeviceCheck";
import { End, type CallSummary } from "./screens/End";
import { InCall } from "./screens/InCall";
import { Welcome } from "./screens/Welcome";

/** The four screens, in order: welcome → device check → in-call → end. */
type Step =
  | { kind: "welcome" }
  | { kind: "device-check" }
  | { kind: "in-call"; details: ConnectionDetails }
  | { kind: "ended"; summary: CallSummary };

export function TalkToLumi() {
  const [step, setStep] = useState<Step>({ kind: "welcome" });
  // Focus moves to each new screen's heading, but not on first page load.
  const [navigated, setNavigated] = useState(false);
  const [personaId, setPersonaId] = useState(LUMI.id);
  const [consent, setConsent] = useState(false);
  const [prefs, setPrefs] = useState<DevicePrefs>({ cameraOn: false });
  const [deviceError, setDeviceError] = useState<string | null>(null);

  // Set when the user clicks Leave, so that disconnect isn't shown as an error.
  const leavingRef = useRef(false);
  // When the conversation first went live, for the call length on the end screen.
  const liveSinceRef = useRef<number | null>(null);

  const persona = getPersona(personaId);

  const go = useCallback((next: Step) => {
    setNavigated(true);
    setStep(next);
  }, []);

  const endCall = useCallback(
    (error: string | null) => {
      const since = liveSinceRef.current;
      go({ kind: "ended", summary: { liveMs: since === null ? null : Date.now() - since, error } });
    },
    [go],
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

  const onLive = useCallback(() => {
    liveSinceRef.current ??= Date.now();
  }, []);

  const leave = useCallback(() => {
    leavingRef.current = true;
    endCall(null);
  }, [endCall]);

  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (leavingRef.current || reason === DisconnectReason.CLIENT_INITIATED) return;
      leavingRef.current = true;
      endCall(`The call dropped${reason !== undefined ? ` (${DisconnectReason[reason]})` : ""}.`);
    },
    [endCall],
  );

  const onError = useCallback(
    (error: Error) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      endCall(`LiveKit error: ${error.message}`);
    },
    [endCall],
  );

  const onDeviceFailure = useCallback((failure?: MediaDeviceFailure, kind?: MediaDeviceKind) => {
    setDeviceError(deviceFailureMessage(failure, kind));
  }, []);

  // Stable objects: LiveKitRoom re-applies these when they change identity.
  const audioOptions = useMemo(() => micCaptureOptions(prefs), [prefs]);
  const videoOptions = useMemo(() => (prefs.cameraOn ? cameraCaptureOptions(prefs) : false), [prefs]);

  switch (step.kind) {
    case "welcome":
      return (
        <Welcome
          personas={PERSONAS}
          persona={persona}
          onPersonaChange={setPersonaId}
          consent={consent}
          onConsentChange={setConsent}
          onStart={() => go({ kind: "device-check" })}
          focusHeading={navigated}
        />
      );

    case "device-check":
      return (
        <DeviceCheck
          persona={persona}
          initialPrefs={prefs}
          onJoin={join}
          onBack={() => go({ kind: "welcome" })}
          focusHeading={navigated}
        />
      );

    case "in-call":
      return (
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
            focusHeading={navigated}
          />
          {/* Plays Lumi's audio track. */}
          <RoomAudioRenderer />
        </LiveKitRoom>
      );

    case "ended":
      return (
        <End
          persona={persona}
          summary={step.summary}
          onTalkAgain={() => go({ kind: "device-check" })}
          onRestart={() => go({ kind: "welcome" })}
          focusHeading={navigated}
        />
      );
  }
}
