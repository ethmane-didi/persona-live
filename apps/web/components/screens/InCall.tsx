"use client";

import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import {
  StartAudio,
  VideoTrack,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useTranscriptions,
  useVoiceAssistant,
  type AgentState,
  type TrackReference,
} from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { useIdle } from "@/hooks/useIdle";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { AI_CHIP, DATA_DISCLOSURE } from "@/lib/disclosure";
import { getLumiStatus, STATUS_LABEL, type LumiStatus } from "@/lib/lumi-status";
import { CAMERA_RESOLUTION, mediaErrorMessage, type DevicePrefs } from "@/lib/media";
import type { Persona } from "@/lib/personas";
import { DemoVideo } from "../DemoVideo";
import { Button } from "../ui/Button";
import { DeviceMenu } from "../ui/DeviceMenu";
import { GlowRing, type RingState } from "../ui/GlowRing";
import { IconButton } from "../ui/IconButton";
import {
  CameraIcon,
  CameraOffIcon,
  CaptionsIcon,
  CloseIcon,
  FilmIcon,
  LeaveIcon,
  MicIcon,
  MicOffIcon,
  MoreIcon,
} from "../ui/icons";
import { Portrait } from "../ui/Portrait";

/** After this long in "waiting", explain that the agent is probably offline. */
const AGENT_OFFLINE_HINT_MS = 15_000;
/** The mobile control bar fades after this long without activity (only while live). */
const CONTROLS_IDLE_MS = 3_000;
/** How many of the persona's recent caption segments to show. */
const CAPTION_SEGMENTS = 2;
/** On the video (mobile), show the countdown in the last 2 minutes; the desktop panel always shows it. */
const COUNTDOWN_FROM_S = 120;
/** Screen readers hear the time left only at these points, not every second. */
const ANNOUNCE_AT_S = new Set([120, 60, 10]);

const RING_DOT: Record<RingState, string> = {
  idle: "bg-white/50",
  connecting: "bg-[#f9cf8f]",
  waiting: "bg-[#f4b26a]",
  listening: "bg-[#f6e7d3]",
  speaking: "bg-[#f2a541]",
};

function ringState(status: LumiStatus, agentState: AgentState): RingState {
  switch (status) {
    case "connecting":
    case "reconnecting":
      return "connecting";
    case "waiting":
    case "getting-ready":
      return "waiting";
    case "live":
      return agentState === "speaking" ? "speaking" : "listening";
    default:
      return "idle";
  }
}

/** The short label next to the ring. Live splits into listening / speaking. */
function visibleLabel(status: LumiStatus, ring: RingState, personaName: string): string {
  if (status === "live") return ring === "speaking" ? "Speaking" : "Listening";
  if (status === "getting-ready") return "Getting ready";
  if (status === "waiting") return `Waiting for ${personaName}`;
  return STATUS_LABEL[status];
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Seconds left in this call, counted from when the room connected (that's when
 * LiveKit's webhook starts the server-side count too). Null before connecting.
 */
function useSecondsLeft(connection: ConnectionState, maxSeconds: number): number | null {
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (connection === ConnectionState.Connected && connectedAt === null) setConnectedAt(Date.now());
  }, [connection, connectedAt]);

  useEffect(() => {
    if (connectedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [connectedAt]);

  if (connectedAt === null) return null;
  return maxSeconds - (now - connectedAt) / 1000;
}

type Props = {
  persona: Persona;
  prefs: DevicePrefs;
  /** A mic/camera failure LiveKit reported while joining. */
  deviceError: string | null;
  /** Called whenever the conversation is live (the controller keeps the first time). */
  onLive: () => void;
  onLeave: () => void;
  /** Longest this call may last (the user's remaining minutes, from /api/token). */
  maxSeconds: number;
  /** The allowance ran out: the call is ended (the server counts the real time either way). */
  onLimit: () => void;
  focusHeading: boolean;
};

export function InCall({ persona, prefs, deviceError, onLive, onLeave, maxSeconds, onLimit, focusHeading }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const room = useRoomContext();
  const connection = useConnectionState();
  const { agent, state: agentState, audioTrack, videoTrack: personaVideo } = useVoiceAssistant();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, cameraTrack } = useLocalParticipant();
  const status = getLumiStatus(connection, agent !== undefined, agentState);
  const ring = ringState(status, agentState);
  const stateLabel = visibleLabel(status, ring, persona.name);

  useEffect(() => {
    if (status === "live") onLive();
  }, [status, onLive]);

  // The persona's captions: transcription streams published by the agent.
  const captions = useTranscriptions()
    .filter((t) => agent !== undefined && t.participantInfo.identity === agent.identity)
    .slice(-CAPTION_SEGMENTS);

  const [showOfflineHint, setShowOfflineHint] = useState(false);
  useEffect(() => {
    setShowOfflineHint(false);
    if (status !== "waiting") return;
    const timer = setTimeout(() => setShowOfflineHint(true), AGENT_OFFLINE_HINT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const [captionsOn, setCaptionsOn] = useState(true);
  const [demoVideo, setDemoVideo] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);

  // Mobile bar fades when idle, but never while focused, before the call is live,
  // or when the user prefers reduced motion. The desktop side panel never fades.
  const reducedMotion = useReducedMotion();
  const [controlsFocused, setControlsFocused] = useState(false);
  const idle = useIdle(CONTROLS_IDLE_MS, status === "live" && !reducedMotion);
  const controlsHidden = idle && !controlsFocused;
  const onControlsBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setControlsFocused(false);
  };

  const sheetRef = useRef<HTMLDialogElement | null>(null);

  const selfView: TrackReference | undefined =
    isCameraEnabled && cameraTrack
      ? { participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }
      : undefined;

  const toggleMic = () => {
    void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
  };

  const toggleCamera = async () => {
    setCameraBusy(true);
    setCameraError(null);
    try {
      // Turn on with whichever camera is picked in the menu (or the device check's choice).
      const deviceId = room.getActiveDevice("videoinput") ?? prefs.cameraId;
      await localParticipant.setCameraEnabled(
        !isCameraEnabled,
        isCameraEnabled
          ? undefined
          : { resolution: CAMERA_RESOLUTION, ...(deviceId ? { deviceId } : { facingMode: "user" }) },
      );
    } catch (error) {
      setCameraError(mediaErrorMessage("camera", error));
    } finally {
      setCameraBusy(false);
    }
  };

  const leave = () => {
    onLeave(); // flag first, so the disconnect isn't reported as an error
    void room.disconnect();
  };

  // The minutes cap. The agent also hangs up at the limit (room metadata), and the
  // server bills LiveKit's real times, so skipping this in the browser gains nothing.
  const secondsLeft = useSecondsLeft(connection, maxSeconds);
  const limitHit = secondsLeft !== null && secondsLeft <= 0;
  useEffect(() => {
    if (!limitHit) return;
    onLimit();
    void room.disconnect();
  }, [limitHit, onLimit, room]);
  const showCountdown = secondsLeft !== null && secondsLeft <= COUNTDOWN_FROM_S;
  const wholeSecondsLeft = secondsLeft === null ? null : Math.ceil(secondsLeft);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (wholeSecondsLeft === null || !ANNOUNCE_AT_S.has(wholeSecondsLeft)) return;
    setAnnouncement(
      wholeSecondsLeft >= 60
        ? `${wholeSecondsLeft / 60} minute${wholeSecondsLeft === 60 ? "" : "s"} left in this call`
        : `${wholeSecondsLeft} seconds left in this call`,
    );
  }, [wholeSecondsLeft]);

  const errors = [deviceError, cameraError].filter((m): m is string => Boolean(m));

  return (
    <div className="flex h-dvh flex-col gap-3 p-3 motion-safe:animate-fade-in sm:p-5 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-5 md:p-6 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-6">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        Call with {persona.name}
      </h1>
      {/* Screen readers hear the coarse status once per change, not every listening/speaking flip. */}
      <p role="status" className="sr-only">
        {STATUS_LABEL[status]}
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {/* ---------- The persona's video ---------- */}
      <GlowRing
        state={ring}
        audioTrack={audioTrack}
        className="min-h-0 w-full flex-1 rounded-3xl bg-stage md:h-full md:rounded-[2rem]"
      >
        {personaVideo ? (
          <VideoTrack trackRef={personaVideo} className="h-full w-full object-cover" />
        ) : demoVideo ? (
          <DemoVideo className="h-full w-full object-cover" />
        ) : (
          <Placeholder persona={persona} status={status} hasAgent={agent !== undefined} showOfflineHint={showOfflineHint} />
        )}

        {/* Top left: name + state, and the AI chip (always visible, never fades). */}
        <div className="absolute top-3 left-3 flex flex-col items-start gap-2">
          <div className="flex items-center gap-2 rounded-full bg-black/45 py-1.5 pr-3.5 pl-3 text-sm text-white backdrop-blur-md">
            <span aria-hidden="true" className={`size-2 rounded-full ${RING_DOT[ring]}`} />
            <span className="font-medium">{persona.name}</span>
            <span aria-hidden="true" className="text-white/80">
              {stateLabel}
            </span>
          </div>
          <p className="rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-[#2b2420] shadow-sm md:text-sm">{AI_CHIP}</p>
        </div>

        {/* Top right: time left (last 2 minutes; on desktop it's also in the side panel). */}
        {showCountdown && secondsLeft !== null && (
          <div
            aria-hidden="true"
            className="absolute top-3 right-3 rounded-full bg-accent px-3 py-1 text-sm font-medium text-on-accent tabular-nums shadow-lg"
          >
            {formatClock(secondsLeft)} left
          </div>
        )}

        {/* Notices: errors and the autoplay button. */}
        <div className="absolute inset-x-3 top-24 mx-auto flex max-w-md flex-col items-center gap-2">
          {errors.map((message) => (
            <p
              key={message}
              role="alert"
              className="w-full rounded-xl bg-surface/95 px-4 py-3 text-sm text-danger shadow-lg ring-1 ring-danger/30"
            >
              {message}
            </p>
          ))}
          {/* Shown only if the browser blocked autoplay. */}
          <StartAudio
            label={`Tap to hear ${persona.name}`}
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-on-accent shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          />
        </div>

        {/* Your self-view, bottom right (above the mobile bar). */}
        {selfView && (
          <div className="absolute right-3 bottom-24 aspect-[3/4] w-24 overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-white/30 sm:aspect-video sm:w-40 md:right-4 md:bottom-4 md:w-52">
            {/* Mirrored, like every video-call self-view. The persona receives it unmirrored. */}
            <VideoTrack trackRef={selfView} className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera" />
          </div>
        )}

        {/* Captions: bottom, clear of the self-view and the mobile bar. */}
        {captionsOn && (
          <div
            aria-live="polite"
            className={`absolute bottom-24 left-3 flex justify-center md:bottom-5 md:left-5 ${
              selfView ? "right-30 sm:right-46 md:right-60" : "right-3 md:right-5"
            }`}
          >
            {captions.length > 0 && (
              <div className="max-w-3xl rounded-2xl bg-black/60 px-4 py-2.5 text-center text-base leading-relaxed text-white backdrop-blur-md sm:text-lg xl:text-xl">
                {captions.map((c) => (
                  <p key={c.streamInfo.id}>{c.text}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile control bar: fades when idle, comes back on any touch or key press. */}
        <div
          role="toolbar"
          aria-label="Call controls"
          onFocus={() => setControlsFocused(true)}
          onBlur={onControlsBlur}
          className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent px-4 pt-14 pb-5 transition-opacity duration-300 md:hidden ${
            controlsHidden ? "opacity-0" : "opacity-100"
          }`}
        >
          <IconButton
            label="Mute"
            pressed={!isMicrophoneEnabled}
            tone={isMicrophoneEnabled ? "glass" : "alert"}
            onClick={toggleMic}
          >
            {isMicrophoneEnabled ? <MicIcon /> : <MicOffIcon />}
          </IconButton>
          <IconButton
            label="Camera"
            pressed={isCameraEnabled}
            tone={isCameraEnabled ? "glass" : "alert"}
            onClick={toggleCamera}
            disabled={cameraBusy}
          >
            {isCameraEnabled ? <CameraIcon /> : <CameraOffIcon />}
          </IconButton>
          <IconButton
            label="Captions"
            pressed={captionsOn}
            tone={captionsOn ? "selected" : "glass"}
            onClick={() => setCaptionsOn((on) => !on)}
          >
            <CaptionsIcon />
          </IconButton>
          <IconButton label="More settings" onClick={() => sheetRef.current?.showModal()} aria-haspopup="dialog">
            <MoreIcon />
          </IconButton>
          <IconButton label="End conversation" tone="danger" onClick={leave} className="ml-2">
            <LeaveIcon />
          </IconButton>
        </div>
      </GlowRing>

      <p className="text-center text-sm text-muted md:hidden">{DATA_DISCLOSURE}</p>

      {/* ---------- Desktop side panel ---------- */}
      <aside
        aria-label="Call controls"
        className="hidden min-h-0 flex-col gap-5 overflow-y-auto rounded-3xl bg-surface p-5 ring-1 ring-line md:flex"
      >
        <div className="flex items-center gap-3">
          <Portrait persona={persona} breathe={false} className="size-12" />
          <div className="min-w-0">
            <p className="font-display text-2xl font-medium">{persona.name}</p>
            <p className="flex items-center gap-1.5 text-base text-muted">
              <span aria-hidden="true" className={`size-2 rounded-full ${RING_DOT[ring]} ring-1 ring-line`} />
              {stateLabel}
            </p>
          </div>
        </div>

        {secondsLeft !== null && (
          <p className="flex items-baseline justify-between rounded-2xl bg-surface-2 px-4 py-3 text-base">
            <span className="text-muted">Time left</span>
            <span className={`font-medium tabular-nums ${showCountdown ? "text-accent" : "text-ink"}`}>
              {formatClock(secondsLeft)}
            </span>
          </p>
        )}

        <PanelSection title="Microphone">
          <Button
            variant={isMicrophoneEnabled ? "secondary" : "primary"}
            aria-pressed={!isMicrophoneEnabled}
            onClick={toggleMic}
            className="w-full justify-start"
          >
            {isMicrophoneEnabled ? <MicIcon className="size-5" /> : <MicOffIcon className="size-5" />}
            {isMicrophoneEnabled ? "Mute" : "Muted: tap to unmute"}
          </Button>
          <DeviceMenu kind="audioinput" label="Mic" />
        </PanelSection>

        <PanelSection title="Camera">
          <Button
            variant="secondary"
            aria-pressed={isCameraEnabled}
            onClick={toggleCamera}
            disabled={cameraBusy}
            className="w-full justify-start"
          >
            {isCameraEnabled ? <CameraIcon className="size-5" /> : <CameraOffIcon className="size-5" />}
            {isCameraEnabled ? "Turn camera off" : "Turn camera on"}
          </Button>
          <DeviceMenu kind="videoinput" label="Camera device" />
        </PanelSection>

        <div className="flex flex-col gap-2">
          <ToggleRow label="Captions" on={captionsOn} onChange={setCaptionsOn} icon={<CaptionsIcon className="size-5" />} />
          {!personaVideo && (
            <ToggleRow label="Demo video" on={demoVideo} onChange={setDemoVideo} icon={<FilmIcon className="size-5" />} />
          )}
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <button
            type="button"
            onClick={leave}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#b3261e] px-5 font-medium text-white transition-colors hover:bg-[#9a1f18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <LeaveIcon className="size-5" />
            End conversation
          </button>
          <p className="text-sm text-muted">{DATA_DISCLOSURE}</p>
        </div>
      </aside>

      {/* ---------- Mobile settings sheet (native dialog: focus trap + Esc) ---------- */}
      <dialog
        ref={sheetRef}
        aria-labelledby="sheet-title"
        className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-surface p-5 pb-8 text-ink backdrop:bg-black/50 md:hidden"
      >
        <div className="flex items-center justify-between">
          <h2 id="sheet-title" className="font-display text-xl font-medium">
            Call settings
          </h2>
          <Button variant="ghost" aria-label="Close" onClick={() => sheetRef.current?.close()} className="px-3!">
            <CloseIcon className="size-5" />
          </Button>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          <DeviceMenu kind="audioinput" label="Microphone" />
          <DeviceMenu kind="videoinput" label="Camera" />
          {!personaVideo && (
            <ToggleRow label="Demo video" on={demoVideo} onChange={setDemoVideo} icon={<FilmIcon className="size-5" />} />
          )}
        </div>
      </dialog>
    </div>
  );
}

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-base font-medium">{title}</h2>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  on,
  onChange,
  icon,
}: {
  label: string;
  on: boolean;
  onChange: (value: boolean) => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-base hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {icon}
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-10 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] duration-200 ${
            on ? "left-[1.125rem]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}

function Placeholder({
  persona,
  status,
  hasAgent,
  showOfflineHint,
}: {
  persona: Persona;
  status: LumiStatus;
  hasAgent: boolean;
  showOfflineHint: boolean;
}) {
  const text: Record<LumiStatus, string> = {
    connecting: "Joining the room…",
    waiting: `${persona.name} will join in a moment.`,
    "getting-ready": `${persona.name} is getting ready. This takes a few seconds.`,
    live: "Go ahead and talk. You can interrupt any time.",
    reconnecting: "The connection dropped for a moment. Reconnecting…",
    disconnected: "The call has ended.",
  };
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 pb-24 text-center text-[#f3ebe1] md:pb-6">
      <Portrait persona={persona} className="size-28 sm:size-40" />
      <div className="max-w-sm space-y-1.5">
        <p className="text-base sm:text-lg">{text[status]}</p>
        {status === "live" && hasAgent && (
          <p className="text-sm text-[#f3ebe1]/70">Audio only for now: the face video isn&apos;t running yet.</p>
        )}
        {status === "waiting" && showOfflineHint && (
          <p className="text-sm text-[#f3ebe1]/70">
            Still no {persona.name} after {AGENT_OFFLINE_HINT_MS / 1000} s, so the agent is probably offline. Start it
            on the GPU pod (<code>python main.py dev</code>) and {persona.name} will join this room.
          </p>
        )}
      </div>
    </div>
  );
}
