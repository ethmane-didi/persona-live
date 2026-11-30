"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Conversation } from "@/lib/conversations";
import { aiDisclosure } from "@/lib/disclosure";
import { formatDuration } from "@/lib/format";
import { getPersona, otherPersona } from "@/lib/personas";
import { Banner } from "../ui/Banner";
import { Button, buttonClasses } from "../ui/Button";
import { ArrowLeftIcon, DownloadIcon, TrashIcon } from "../ui/icons";
import { LocalDateTime } from "../ui/LocalDateTime";
import { RecordingPlayer } from "./RecordingPlayer";
import { TranscriptView } from "./TranscriptView";

/** How often the simulated sample playback advances. */
const TICK_MS = 250;

export function ConversationView({ conversation, signedIn }: { conversation: Conversation; signedIn: boolean }) {
  const persona = getPersona(conversation.personaId);
  const other = otherPersona(persona.id);
  const title = conversation.title || `Chat with ${persona.name}`;
  const duration = conversation.recording?.durationSeconds ?? 0;

  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  // No media files yet: the sample "plays" by moving the time forward.
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setCurrentTime((t) => {
        const next = t + TICK_MS / 1000;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, duration]);

  const seek = (seconds: number) => setCurrentTime(Math.min(Math.max(0, seconds), duration));
  const togglePlay = () => {
    if (!playing && currentTime >= duration) setCurrentTime(0);
    setPlaying((p) => !p);
  };

  const talkHref = (personaId: string) => `/?persona=${personaId}&start=1`;

  return (
    <div className="flex min-h-dvh flex-col">
      {!signedIn && (
        <Banner
          label="Sign up"
          action={
            <Link
              href="/?signin=1"
              className="rounded-full px-2 py-1 font-medium text-accent underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              Sign up or sign in
            </Link>
          }
        >
          Sign up to start talking and keep a history of your conversations.
        </Banner>
      )}

      <div className="mx-auto w-full max-w-[75rem] px-5 pt-6 pb-16 text-base motion-safe:animate-fade-in sm:px-8 lg:pt-8">
        <Link href="/" className={buttonClasses("ghost", "md", "-ml-3")}>
          <ArrowLeftIcon className="size-5" />
          Back to start
        </Link>

        {conversation.isSample && (
          <p className="mt-4 rounded-2xl bg-glow/20 px-5 py-3.5 text-base text-ink ring-1 ring-line">
            <strong className="font-medium">Sample conversation.</strong> Made-up data to show how a saved conversation
            will look. It isn&apos;t a real recording.
          </p>
        )}

        <header className="mt-6 lg:mt-8">
          <h1 className="font-display text-4xl font-medium tracking-tight text-balance sm:text-5xl">{title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-lg text-muted">
            <span>{persona.name}</span>
            <span aria-hidden="true">·</span>
            <LocalDateTime iso={conversation.startedAt} />
            {conversation.durationSeconds !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(conversation.durationSeconds * 1000)}</span>
              </>
            )}
          </p>
        </header>

        {/* Wide screens: player ~2/3, transcript ~1/3 beside it. Mobile: stacked. */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="flex flex-col gap-6 lg:sticky lg:top-6">
            <RecordingPlayer
              persona={persona}
              conversation={conversation}
              currentTime={currentTime}
              playing={playing}
              onTogglePlay={togglePlay}
              onSeek={seek}
            />

            <div className="flex flex-wrap gap-3">
              {persona.available ? (
                <Link href={talkHref(persona.id)} className={buttonClasses("primary", "lg")}>
                  Talk again
                </Link>
              ) : (
                <Button size="lg" disabled>
                  Talk again
                </Button>
              )}
              {other.available ? (
                <Link href={talkHref(other.id)} className={buttonClasses("secondary", "lg")}>
                  Talk to {other.name}
                </Link>
              ) : (
                <Button variant="secondary" size="lg" disabled title={`${other.name} is coming soon`}>
                  Talk to {other.name}
                </Button>
              )}
              <Button variant="ghost" size="lg" disabled title="Coming with saved recordings">
                <DownloadIcon className="size-5" />
                Download
              </Button>
              <Button variant="ghost" size="lg" disabled title="Coming with saved recordings">
                <TrashIcon className="size-5" />
                Delete
              </Button>
            </div>
            <p className="text-base text-muted">
              {!other.available && `${other.name} is coming soon. `}
              Download and Delete arrive together with saved recordings.
            </p>
            <p className="text-sm text-muted">{aiDisclosure(persona.name)}</p>
          </div>

          <TranscriptView
            persona={persona}
            conversation={conversation}
            currentTime={currentTime}
            onSeek={conversation.recording ? seek : null}
          />
        </div>
      </div>
    </div>
  );
}
