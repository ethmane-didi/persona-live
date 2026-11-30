"use client";

import type { Conversation, TranscriptLine } from "@/lib/conversations";
import { formatClock } from "@/lib/format";
import type { Persona } from "@/lib/personas";

type Props = {
  persona: Persona;
  conversation: Conversation;
  currentTime: number;
  /** Null when there's nothing to seek (no recording). */
  onSeek: ((seconds: number) => void) | null;
};

/** Timestamped transcript in sections. Clicking a time jumps the player there. */
export function TranscriptView({ persona, conversation, currentTime, onSeek }: Props) {
  if (conversation.sections.length === 0) {
    return (
      <section aria-labelledby="transcript-title" className="rounded-3xl bg-surface p-6 ring-1 ring-line">
        <h2 id="transcript-title" className="font-display text-2xl font-medium lg:text-3xl">
          Transcript
        </h2>
        <p className="mt-2 text-base text-muted">
          No transcript for this conversation. Saved transcripts arrive together with saved recordings.
        </p>
      </section>
    );
  }

  // The line being "played": the last one that started at or before the current time.
  const allLines = conversation.sections.flatMap((s) => s.lines);
  const active = allLines.reduce<TranscriptLine | null>((cur, l) => (l.at <= currentTime ? l : cur), null);

  return (
    <section
      aria-labelledby="transcript-title"
      className="rounded-3xl bg-surface p-5 ring-1 ring-line sm:p-6 lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100dvh-3rem)] lg:flex-col"
    >
      <h2 id="transcript-title" className="font-display text-2xl font-medium lg:text-3xl">
        Transcript
      </h2>
      <div className="mt-5 flex min-h-0 flex-col gap-7 lg:-mr-3 lg:overflow-y-auto lg:pr-3">
        {conversation.sections.map((section) => (
          <section key={section.at} aria-label={section.title}>
            <h3 className="flex items-baseline gap-3 border-b border-line pb-2">
              <TimeButton seconds={section.at} onSeek={onSeek} />
              <span className="text-lg font-medium">{section.title}</span>
            </h3>
            <ol className="mt-3 flex flex-col gap-1.5">
              {section.lines.map((line) => {
                const isActive = line === active;
                return (
                  <li
                    key={line.at}
                    aria-current={isActive ? "true" : undefined}
                    className={`grid grid-cols-[3.5rem_1fr] gap-x-3 rounded-xl px-2 py-2 text-[1.0625rem] leading-relaxed transition-colors ${
                      isActive ? "bg-glow/20" : ""
                    }`}
                  >
                    <TimeButton seconds={line.at} onSeek={onSeek} />
                    <p>
                      <span className={`font-medium ${line.speaker === "persona" ? "text-accent" : "text-ink"}`}>
                        {line.speaker === "persona" ? persona.name : "You"}
                      </span>
                      <span className="sr-only">:</span> <span className="text-ink">{line.text}</span>
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}

function TimeButton({ seconds, onSeek }: { seconds: number; onSeek: ((s: number) => void) | null }) {
  const label = formatClock(seconds);
  if (!onSeek) return <span className="pt-0.5 text-base text-muted tabular-nums">{label}</span>;
  return (
    <button
      type="button"
      onClick={() => onSeek(seconds)}
      aria-label={`Jump to ${label}`}
      className="self-start rounded-md pt-0.5 text-left text-base text-muted tabular-nums underline-offset-4 hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
    >
      {label}
    </button>
  );
}
