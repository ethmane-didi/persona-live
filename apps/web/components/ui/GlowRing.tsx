"use client";

import type { CSSProperties, ReactNode } from "react";
import { useTrackVolume, type TrackReference } from "@livekit/components-react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/** Lumi's state as a soft halo. Always paired with a text label: never colour alone. */
export type RingState = "idle" | "connecting" | "waiting" | "listening" | "speaking";

type Props = {
  state: RingState;
  /** Lumi's audio; while speaking, the glow swells with her volume. */
  audioTrack?: TrackReference;
  /** Set the shape here (e.g. rounded-3xl): the glow and the content follow it. */
  className?: string;
  children: ReactNode;
};

export function GlowRing({ state, audioTrack, className = "", children }: Props) {
  return (
    <div className={`relative ${className}`}>
      {state === "speaking" ? (
        <SpeakingGlow audioTrack={audioTrack} />
      ) : (
        <div aria-hidden="true" className="glow" data-state={state} />
      )}
      <div className="relative h-full w-full overflow-hidden rounded-[inherit]">{children}</div>
    </div>
  );
}

/** Separate component so only this small div re-renders on every volume update. */
function SpeakingGlow({ audioTrack }: { audioTrack?: TrackReference }) {
  const volume = useTrackVolume(audioTrack);
  const reducedMotion = useReducedMotion();
  const level = reducedMotion ? 0.4 : Math.min(1, volume * 3);
  return (
    <div
      aria-hidden="true"
      className="glow"
      data-state="speaking"
      style={{ "--level": level.toFixed(3) } as CSSProperties}
    />
  );
}
