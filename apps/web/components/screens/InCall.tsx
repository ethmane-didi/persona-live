"use client";

import { useEffect, useState, type FocusEvent } from "react";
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
import { DATA_DISCLOSURE } from "@/lib/disclosure";
import { getLumiStatus, STATUS_LABEL, type LumiStatus } from "@/lib/lumi-status";
import { cameraCaptureOptions, mediaErrorMessage, type DevicePrefs } from "@/lib/media";
import type { Persona } from "@/lib/personas";
import { DemoVideo } from "../DemoVideo";
import { GlowRing, type RingState } from "../ui/GlowRing";
import { IconButton } from "../ui/IconButton";
import {
  CameraIcon,
  CameraOffIcon,
  CaptionsIcon,
  FilmIcon,
  LeaveIcon,
  MicIcon,
  MicOffIcon,
} from "../ui/icons";
import { Portrait } from "../ui/Portrait";

/** After this long in "waiting", explain that the agent is probably offline. */
const AGENT_OFFLINE_HINT_MS = 15_000;
/** Controls fade after this long without activity (only while live). */
const CONTROLS_IDLE_MS = 3_000;
/** How many of Lumi's recent caption segments to show. */
const CAPTION_SEGMENTS = 2;
/** Show the countdown in the last 2 minutes of the call's allowance. */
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
function visibleLabel(status: LumiStatus, ring: RingState): string {
  if (status === "live") return ring === "speaking" ? "Speaking" : "Listening";
  if (status === "getting-ready") return "Getting ready";
  return STATUS_LABEL[status];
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

export function InCall({ persona, prefs, deviceError, onLive, onLeave, maxSeconds, onLimit, focusHeading }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const room = useRoomContext();
  const connection = useConnectionState();
  const { agent, state: agentState, audioTrack, videoTrack: lumiVideo } = useVoiceAssistant();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, cameraTrack } = useLocalParticipant();
  const status = getLumiStatus(connection, agent !== undefined, agentState);
  const ring = ringState(status, agentState);

  useEffect(() => {
    if (status === "live") onLive();
  }, [status, onLive]);

  // Lumi's captions: transcription streams published by the agent.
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

  // Controls fade when idle, but never while focused, before the call is live,
  // or when the user prefers reduced motion.
  const reducedMotion = useReducedMotion();
  const [controlsFocused, setControlsFocused] = useState(false);
  const idle = useIdle(CONTROLS_IDLE_MS, status === "live" && !reducedMotion);
  const controlsHidden = idle && !controlsFocused;

  const onControlsBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setControlsFocused(false);
  };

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
      await localParticipant.setCameraEnabled(
        !isCameraEnabled,
        isCameraEnabled ? undefined : cameraCaptureOptions(prefs),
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
    <div className="flex h-dvh flex-col gap-3 p-3 motion-safe:animate-fade-in sm:p-6">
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

      <GlowRing
        state={ring}
        audioTrack={audioTrack}
        className="mx-auto min-h-0 w-full flex-1 rounded-3xl bg-stage md:aspect-video md:w-[min(100%,calc(78dvh*16/9))] md:flex-none md:rounded-[2rem]"
      >
        {/* Lumi: her face video, the demo pattern, or her portrait while there's no video. */}
        {lumiVideo ? (
          <VideoTrack trackRef={lumiVideo} className="h-full w-full object-cover" />
        ) : demoVideo ? (
          <DemoVideo className="h-full w-full object-cover" />
        ) : (
          <Placeholder persona={persona} status={status} hasAgent={agent !== undefined} showOfflineHint={showOfflineHint} />
        )}

        {/* Name + state, top left. */}
        <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/45 py-1.5 pr-3.5 pl-3 text-sm text-white backdrop-blur-md">
          <span aria-hidden="true" className={`size-2 rounded-full ${RING_DOT[ring]}`} />
          <span className="font-medium">{persona.name} · AI</span>
          <span aria-hidden="true" className="text-white/80">
            {visibleLabel(status, ring)}
          </span>
        </div>

        {/* Time left, under the name: only in the last 2 minutes. */}
        {showCountdown && secondsLeft !== null && (
          <div
            aria-hidden="true"
            className="absolute top-14 left-3 rounded-full bg-accent px-3 py-1 text-sm font-medium text-on-accent tabular-nums shadow-lg"
          >
            {formatClock(secondsLeft)} left
          </div>
        )}

        {/* Your self-view, top right. */}
        {selfView && (
          <div className="absolute top-3 right-3 aspect-[3/4] w-24 overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-white/30 sm:aspect-video sm:w-40 md:w-52">
            {/* Mirrored, like every video-call self-view. Lumi receives it unmirrored. */}
            <VideoTrack trackRef={selfView} className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera" />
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

        {/* Captions, above the controls. */}
        {captionsOn && (
          <div aria-live="polite" className="absolute inset-x-4 bottom-24 mx-auto flex max-w-2xl justify-center">
            {captions.length > 0 && (
              <div className="rounded-2xl bg-black/60 px-4 py-2.5 text-center text-base leading-relaxed text-white backdrop-blur-md sm:text-lg">
                {captions.map((c) => (
                  <p key={c.streamInfo.id}>{c.text}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Controls: fade when idle, come back on any pointer, touch or key press. */}
        <div
          role="toolbar"
          aria-label="Call controls"
          onFocus={() => setControlsFocused(true)}
          onBlur={onControlsBlur}
          className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent px-4 pt-14 pb-5 transition-opacity duration-300 ${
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
          {!lumiVideo && (
            <IconButton
              label="Demo video"
              pressed={demoVideo}
              tone={demoVideo ? "selected" : "glass"}
              onClick={() => setDemoVideo((on) => !on)}
            >
              <FilmIcon />
            </IconButton>
          )}
          <IconButton label="Leave call" tone="danger" onClick={leave} className="ml-2">
            <LeaveIcon />
          </IconButton>
        </div>
      </GlowRing>

      <p className="text-center text-xs text-muted">{DATA_DISCLOSURE}</p>
    </div>
  );
}

const PLACEHOLDER_TEXT: Record<LumiStatus, string> = {
  connecting: "Joining the room…",
  waiting: "She'll join in a moment.",
  "getting-ready": "She's getting ready. This takes a few seconds.",
  live: "Go ahead and talk. You can interrupt her any time.",
  reconnecting: "The connection dropped for a moment. Reconnecting…",
  disconnected: "The call has ended.",
};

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
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 pb-24 text-center text-[#f3ebe1]">
      <Portrait persona={persona} className="size-28 sm:size-40" />
      <div className="max-w-sm space-y-1.5">
        <p className="text-base sm:text-lg">{PLACEHOLDER_TEXT[status]}</p>
        {status === "live" && hasAgent && (
          <p className="text-sm text-[#f3ebe1]/70">Audio only for now: her face isn&apos;t running yet.</p>
        )}
        {status === "waiting" && showOfflineHint && (
          <p className="text-sm text-[#f3ebe1]/70">
            Still no {persona.name} after {AGENT_OFFLINE_HINT_MS / 1000} s, so her agent is probably offline. Start it
            on the GPU pod (<code>python main.py dev</code>) and she&apos;ll join this room.
          </p>
        )}
      </div>
    </div>
  );
}
