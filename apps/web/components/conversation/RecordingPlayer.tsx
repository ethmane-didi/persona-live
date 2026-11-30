"use client";

import type { Conversation } from "@/lib/conversations";
import { formatClock } from "@/lib/format";
import type { Persona } from "@/lib/personas";
import { PauseIcon, PlayIcon } from "../ui/icons";
import { Portrait } from "../ui/Portrait";

type Props = {
  persona: Persona;
  conversation: Conversation;
  currentTime: number;
  playing: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
};

/**
 * The recording, laid out like the call: the persona large, your self-view in the
 * bottom-right. No video files exist yet: the sample simulates playback on its
 * timeline, and real calls show that nothing was recorded.
 */
export function RecordingPlayer({ persona, conversation, currentTime, playing, onTogglePlay, onSeek }: Props) {
  const recording = conversation.recording;

  return (
    <section aria-label="Recording" className="flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-3xl bg-stage text-[#f3ebe1]">
        <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
          <Portrait persona={persona} breathe={playing} className="size-24 sm:size-36" />
          {!recording && (
            <div className="max-w-sm space-y-1">
              <p className="font-medium">This conversation wasn&apos;t recorded.</p>
              <p className="text-sm text-[#f3ebe1]/70">Saving conversations (with your consent) is coming soon.</p>
            </div>
          )}
        </div>

        {conversation.isSample && (
          <p className="absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-[#2b2420]">
            Sample: no video file
          </p>
        )}

        {recording && (
          <div
            aria-hidden="true"
            className="absolute right-3 bottom-3 flex aspect-video w-24 items-center justify-center rounded-xl bg-white/10 text-xs text-white/70 ring-1 ring-white/25 sm:w-36"
          >
            You
          </div>
        )}
      </div>

      {recording && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause" : "Play"}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {playing ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
          </button>
          <span className="w-24 shrink-0 text-sm text-muted tabular-nums">
            {formatClock(currentTime)} / {formatClock(recording.durationSeconds)}
          </span>
          <div className="relative flex-1">
            {/* Section starts, as ticks on the timeline. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-0">
              {conversation.sections.map((s) => (
                <span
                  key={s.at}
                  className="absolute -top-2 h-4 w-0.5 rounded-full bg-muted/60"
                  style={{ left: `${(s.at / recording.durationSeconds) * 100}%` }}
                />
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={recording.durationSeconds}
              step={1}
              value={Math.round(currentTime)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek"
              aria-valuetext={`${formatClock(currentTime)} of ${formatClock(recording.durationSeconds)}`}
              className="relative w-full cursor-pointer accent-accent"
            />
          </div>
        </div>
      )}
    </section>
  );
}
