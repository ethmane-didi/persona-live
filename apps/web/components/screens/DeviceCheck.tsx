"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { useMicLevel } from "@/hooks/useMicLevel";
import { playChime } from "@/lib/chime";
import type { ConnectionDetails } from "@/lib/connection-details";
import { DATA_DISCLOSURE } from "@/lib/disclosure";
import {
  cameraConstraints,
  mediaErrorMessage,
  mediaUnavailableMessage,
  micConstraints,
  stopStream,
  type DevicePrefs,
} from "@/lib/media";
import type { Persona } from "@/lib/personas";
import { fetchConnectionDetails, TOKEN_FRESH_MS } from "@/lib/token";
import { Button } from "../ui/Button";
import { ArrowLeftIcon, CameraIcon, CameraOffIcon, CheckIcon, HeadphonesIcon, SpeakerIcon } from "../ui/icons";
import { LevelMeter } from "../ui/LevelMeter";

type Props = {
  persona: Persona;
  initialPrefs: DevicePrefs;
  onJoin: (prefs: DevicePrefs, details: ConnectionDetails) => void;
  onBack: () => void;
  focusHeading: boolean;
};

type TokenState =
  | { status: "loading" }
  | { status: "ready"; details: ConnectionDetails; fetchedAt: number }
  | { status: "error"; message: string };

type Devices = { mics: MediaDeviceInfo[]; cameras: MediaDeviceInfo[] };

export function DeviceCheck({ persona, initialPrefs, onJoin, onBack, focusHeading }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const [prefs, setPrefs] = useState<DevicePrefs>(initialPrefs);

  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micAttempt, setMicAttempt] = useState(0);
  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [devices, setDevices] = useState<Devices>({ mics: [], cameras: [] });

  const [token, setToken] = useState<TokenState>({ status: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Mic preview: needed for the level meter (and to ask for permission up front).
  useEffect(() => {
    const unavailable = mediaUnavailableMessage();
    if (unavailable) {
      setMicError(unavailable);
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    setMicError(null);
    navigator.mediaDevices.getUserMedia({ audio: micConstraints(prefs.micId) }).then(
      (s) => {
        if (cancelled) return stopStream(s);
        stream = s;
        setMicStream(s);
      },
      (error: unknown) => {
        if (cancelled) return;
        setMicStream(null);
        setMicError(mediaErrorMessage("microphone", error));
      },
    );
    return () => {
      cancelled = true;
      stopStream(stream);
      setMicStream(null);
    };
  }, [prefs.micId, micAttempt]);

  // Camera preview, only while the camera toggle is on.
  useEffect(() => {
    // Turning the camera off (also done automatically on failure) keeps the error visible.
    if (!prefs.cameraOn || mediaUnavailableMessage()) return;
    setCamError(null);
    let cancelled = false;
    let stream: MediaStream | null = null;
    navigator.mediaDevices.getUserMedia({ video: cameraConstraints(prefs.cameraId) }).then(
      (s) => {
        if (cancelled) return stopStream(s);
        stream = s;
        setCamStream(s);
      },
      (error: unknown) => {
        if (cancelled) return;
        setCamStream(null);
        setCamError(mediaErrorMessage("camera", error));
        setPrefs((p) => ({ ...p, cameraOn: false }));
      },
    );
    return () => {
      cancelled = true;
      stopStream(stream);
      setCamStream(null);
    };
  }, [prefs.cameraOn, prefs.cameraId]);

  // Device lists. Labels only appear once permission is granted, so refresh when streams start.
  useEffect(() => {
    if (mediaUnavailableMessage()) return;
    const update = () => {
      navigator.mediaDevices.enumerateDevices().then(
        (list) =>
          setDevices({
            mics: list.filter((d) => d.kind === "audioinput" && d.deviceId),
            cameras: list.filter((d) => d.kind === "videoinput" && d.deviceId),
          }),
        () => undefined,
      );
    };
    update();
    navigator.mediaDevices.addEventListener("devicechange", update);
    return () => navigator.mediaDevices.removeEventListener("devicechange", update);
  }, [micStream, camStream]);

  // Fetch the room token while the user checks their devices, so Join is instant.
  // No AbortController: aborting on unmount (which React's dev mode does once on
  // purpose) shows up as a runtime error in the Next.js overlay. The request is
  // tiny, so a stale one is simply ignored.
  useEffect(() => {
    let cancelled = false;
    fetchConnectionDetails().then(
      (details) => {
        if (!cancelled) setToken({ status: "ready", details, fetchedAt: Date.now() });
      },
      (error: unknown) => {
        if (!cancelled) setToken({ status: "error", message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const join = async () => {
    setJoinError(null);
    setJoining(true);
    try {
      const details =
        token.status === "ready" && Date.now() - token.fetchedAt < TOKEN_FRESH_MS
          ? token.details
          : await fetchConnectionDetails();
      // Release the preview so LiveKit can open the same devices cleanly.
      stopStream(micStream);
      stopStream(camStream);
      onJoin(prefs, details);
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : String(error));
      setJoining(false);
    }
  };

  const activeMicId = prefs.micId ?? micStream?.getAudioTracks()[0]?.getSettings().deviceId;
  const activeCameraId = prefs.cameraId ?? camStream?.getVideoTracks()[0]?.getSettings().deviceId;
  const micReady = micStream !== null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col px-5 pt-6 pb-10 motion-safe:animate-fade-in sm:px-8">
      <div>
        <Button variant="ghost" onClick={onBack} className="-ml-3">
          <ArrowLeftIcon className="size-5" />
          Back
        </Button>
      </div>

      <header className="mt-4 text-center sm:mt-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-3xl font-medium tracking-tight focus:outline-none sm:text-4xl"
        >
          Let&apos;s check your mic and camera
        </h1>
        <p className="mt-2 text-muted">You can change these during the call too.</p>
      </header>

      <div className="mt-8 grid gap-5 md:grid-cols-[1.35fr_1fr]">
        {/* Camera */}
        <section aria-labelledby="camera-title" className="flex flex-col gap-4 rounded-3xl bg-surface p-4 ring-1 ring-line">
          <h2 id="camera-title" className="sr-only">
            Camera
          </h2>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-stage">
            {camStream ? (
              <CameraPreview stream={camStream} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-[#f3ebe1]">
                <CameraOffIcon className="size-8 opacity-80" />
                <p className="font-medium">{prefs.cameraOn ? "Starting camera…" : "Camera is off"}</p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={prefs.cameraOn ? "secondary" : "primary"}
              aria-pressed={prefs.cameraOn}
              onClick={() => setPrefs((p) => ({ ...p, cameraOn: !p.cameraOn }))}
            >
              {prefs.cameraOn ? <CameraOffIcon className="size-5" /> : <CameraIcon className="size-5" />}
              {prefs.cameraOn ? "Turn camera off" : "Turn camera on"}
            </Button>
            {prefs.cameraOn && devices.cameras.length > 1 && (
              <DeviceSelect
                label="Camera"
                devices={devices.cameras}
                value={activeCameraId}
                onChange={(id) => setPrefs((p) => ({ ...p, cameraId: id }))}
              />
            )}
          </div>
          {camError && <Notice>{camError}</Notice>}
          <p className="text-sm text-muted">
            Optional. With your camera on, {persona.name} gets a short description of one frame when the call starts,
            so she can see who she&apos;s talking to.
          </p>
        </section>

        <div className="flex flex-col gap-5">
          {/* Microphone */}
          <section aria-labelledby="mic-title" className="flex flex-col gap-3 rounded-3xl bg-surface p-5 ring-1 ring-line">
            <h2 id="mic-title" className="font-medium">
              Microphone
            </h2>
            {micError ? (
              <>
                <Notice>{micError}</Notice>
                <div>
                  <Button variant="secondary" onClick={() => setMicAttempt((n) => n + 1)}>
                    Try again
                  </Button>
                </div>
              </>
            ) : (
              <MicCheck stream={micStream} />
            )}
            {devices.mics.length > 1 && (
              <DeviceSelect
                label="Microphone"
                devices={devices.mics}
                value={activeMicId}
                onChange={(id) => setPrefs((p) => ({ ...p, micId: id }))}
              />
            )}
          </section>

          {/* Speakers */}
          <section aria-labelledby="speaker-title" className="flex flex-col gap-3 rounded-3xl bg-surface p-5 ring-1 ring-line">
            <h2 id="speaker-title" className="font-medium">
              Speakers
            </h2>
            <SpeakerTest />
            <p className="flex items-start gap-2 text-sm text-muted">
              <HeadphonesIcon className="mt-0.5 size-5 shrink-0" />
              <span>Headphones help: otherwise {persona.name} can hear herself through your speakers.</span>
            </p>
          </section>
        </div>
      </div>

      <div className="mt-8 flex flex-col items-center gap-3 text-center">
        {joinError && <Notice>{joinError}</Notice>}
        {!joinError && token.status === "error" && <Notice>{token.message}</Notice>}
        {!micReady && !micError && <p className="text-sm text-muted">Waiting for your microphone…</p>}
        {micError && <p className="text-sm text-muted">{persona.name} needs your microphone to hear you.</p>}
        <Button size="lg" onClick={join} disabled={!micReady || joining} className="w-full sm:w-auto sm:min-w-56">
          {joining ? "Joining…" : `Join ${persona.name}`}
        </Button>
        <p className="max-w-md text-xs text-muted">{DATA_DISCLOSURE}</p>
      </div>
    </div>
  );
}

function CameraPreview({ stream }: { stream: MediaStream }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);
  return (
    // Mirrored, like every video-call self-view.
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      aria-label="Your camera preview"
      className="h-full w-full -scale-x-100 object-cover"
    />
  );
}

function MicCheck({ stream }: { stream: MediaStream | null }) {
  const level = useMicLevel(stream);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (level > 0.35) setHeard(true);
  }, [level]);

  return (
    <div className="flex flex-col gap-2">
      <LevelMeter level={level} />
      <p aria-live="polite" className="flex items-center gap-1.5 text-sm text-muted">
        {heard ? (
          <>
            <CheckIcon className="size-4 text-accent" />
            <span>We can hear you.</span>
          </>
        ) : stream ? (
          "Say something to test your mic."
        ) : (
          "Starting your microphone…"
        )}
      </p>
    </div>
  );
}

function SpeakerTest() {
  const [playing, setPlaying] = useState(false);
  const test = async () => {
    setPlaying(true);
    try {
      await playChime();
    } finally {
      setPlaying(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={test} disabled={playing}>
        <SpeakerIcon className="size-5" />
        Test speakers
      </Button>
      <span aria-live="polite" className="text-sm text-muted">
        {playing ? "Playing a chime…" : ""}
      </span>
    </div>
  );
}

function DeviceSelect({
  label,
  devices,
  value,
  onChange,
}: {
  label: string;
  devices: MediaDeviceInfo[];
  value: string | undefined;
  onChange: (deviceId: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full truncate rounded-xl bg-canvas px-3 text-[0.95rem] ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `${label} ${i + 1}`}
          </option>
        ))}
      </select>
    </div>
  );
}

function Notice({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="w-full rounded-xl bg-danger/10 px-4 py-3 text-left text-sm text-danger ring-1 ring-danger/30"
    >
      {children}
    </p>
  );
}
