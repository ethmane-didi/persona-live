"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { ACCOUNT_DISCLOSURE, AI_DISCLOSURE, DATA_DISCLOSURE } from "@/lib/disclosure";
import type { Persona } from "@/lib/personas";
import { canStartCall, type Usage } from "@/lib/usage";
import { Button } from "../ui/Button";
import { PauseIcon, PlayIcon, SpeakerIcon } from "../ui/icons";
import { LimitReachedText, MinutesChip } from "../ui/MinutesChip";
import { Portrait } from "../ui/Portrait";

type Props = {
  personas: readonly Persona[];
  persona: Persona;
  onPersonaChange: (id: string) => void;
  consent: boolean;
  onConsentChange: (value: boolean) => void;
  onStart: () => void;
  signedIn: boolean;
  /** Today's minutes; null when signed out or unknown. */
  usage: Usage | null;
  focusHeading: boolean;
};

export function Welcome({
  personas,
  persona,
  onPersonaChange,
  consent,
  onConsentChange,
  onStart,
  signedIn,
  usage,
  focusHeading,
}: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const consentRef = useRef<HTMLInputElement | null>(null);
  const [showConsentHint, setShowConsentHint] = useState(false);
  const consentHintId = useId();
  const [showLimit, setShowLimit] = useState(false);
  const limitReached = signedIn && !canStartCall(usage);

  // The button stays clickable (disabled buttons can't be focused or explained);
  // without the tick it says why and moves focus to the checkbox.
  const start = () => {
    if (!consent) {
      setShowConsentHint(true);
      consentRef.current?.focus();
      return;
    }
    if (limitReached) {
      setShowLimit(true);
      return;
    }
    onStart();
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center px-6 pt-14 pb-10 text-center motion-safe:animate-fade-in sm:pt-20">
      <Portrait persona={persona} className="size-52 sm:size-64" />

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-10 font-display text-5xl font-medium tracking-tight focus:outline-none sm:text-6xl"
      >
        {persona.name}
      </h1>
      <p className="mt-3 max-w-sm text-lg text-balance text-muted">{persona.tagline}</p>
      {signedIn && usage && <MinutesChip usage={usage} className="mt-4" />}

      <VoicePreview persona={persona} />

      {personas.length > 0 && (
        <fieldset className="mt-8 w-full">
          <legend className="mb-3 text-sm font-medium text-muted">Who would you like to talk to?</legend>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            {personas.map((p) => {
              const selected = p.id === persona.id;
              return (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                    selected ? "bg-surface ring-2 ring-accent" : "bg-surface/60 ring-line hover:bg-surface"
                  }`}
                >
                  <input
                    type="radio"
                    name="persona"
                    value={p.id}
                    checked={selected}
                    onChange={() => onPersonaChange(p.id)}
                    className="sr-only"
                  />
                  <Portrait persona={p} className="size-10" />
                  <span>
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-sm text-muted">{p.role}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="mt-8 w-full rounded-2xl bg-surface/70 px-4 py-3 text-left ring-1 ring-line">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            ref={consentRef}
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              onConsentChange(e.target.checked);
              if (e.target.checked) setShowConsentHint(false);
            }}
            aria-invalid={showConsentHint || undefined}
            aria-describedby={showConsentHint ? consentHintId : undefined}
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-accent"
          />
          <span className="text-[0.95rem] leading-snug">
            I&apos;m 18 or older, and I understand that {persona.name} is an AI, not a person.
          </span>
        </label>
        {showConsentHint && (
          <p id={consentHintId} role="alert" className="mt-2 pl-8 text-sm font-medium text-danger">
            Please tick the box to continue.
          </p>
        )}
      </div>

      {showLimit && usage && (
        <p role="alert" className="mt-6 text-sm font-medium text-danger">
          <LimitReachedText usage={usage} />
        </p>
      )}
      <Button size="lg" onClick={start} className="mt-6 w-full sm:w-auto">
        Start conversation
      </Button>
      {!signedIn && <p className="mt-3 text-sm text-muted">You&apos;ll sign in first, with a link sent to your email.</p>}

      <footer className="mt-auto space-y-1 pt-10 text-xs text-muted">
        <p>{AI_DISCLOSURE} She listens while she talks, so you can interrupt any time.</p>
        <p>{DATA_DISCLOSURE}</p>
        <p>{ACCOUNT_DISCLOSURE}</p>
      </footer>
    </div>
  );
}

/**
 * Plays a short clip of the persona's real voice. We don't have one until the
 * next GPU session, so for now the button is disabled and says so.
 */
function VoicePreview({ persona }: { persona: Persona }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const noteId = useId();

  useEffect(() => {
    return () => audioRef.current?.pause();
  }, []);

  if (!persona.voicePreviewUrl) {
    return (
      <div className="mt-6 flex flex-col items-center gap-1">
        <Button variant="ghost" disabled aria-describedby={noteId}>
          <SpeakerIcon className="size-5" />
          {persona.previewLabel}
        </Button>
        <p id={noteId} className="text-sm text-muted">
          Voice preview coming soon
        </p>
      </div>
    );
  }

  const url = persona.voicePreviewUrl;
  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(url);
      audioRef.current.addEventListener("ended", () => setPlaying(false));
    }
    const audio = audioRef.current;
    if (playing) {
      audio.pause();
      audio.currentTime = 0;
      setPlaying(false);
    } else {
      void audio.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    }
  };

  return (
    <Button variant="secondary" onClick={toggle} aria-pressed={playing} className="mt-6">
      {playing ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
      {persona.previewLabel}
    </Button>
  );
}
