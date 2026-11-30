"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { ACCOUNT_DISCLOSURE, aiDisclosure, DATA_DISCLOSURE } from "@/lib/disclosure";
import type { Persona } from "@/lib/personas";
import { canStartCall, type Usage } from "@/lib/usage";
import { Button } from "../ui/Button";
import { PauseIcon, PlayIcon, SpeakerIcon } from "../ui/icons";
import { LimitReachedText, MinutesChip } from "../ui/MinutesChip";
import { Banner } from "../ui/Banner";
import { PersonaPicker } from "../ui/PersonaPicker";

type Props = {
  personas: readonly Persona[];
  persona: Persona;
  onPersonaChange: (id: string) => void;
  consent: boolean;
  onConsentChange: (value: boolean) => void;
  onStart: () => void;
  /** Go to the sign-in screen (from the sign-up banner). */
  onSignIn: () => void;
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
  onSignIn,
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
  const unavailableId = useId();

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
    <div className="flex min-h-dvh flex-col">
      {!signedIn && (
        <Banner
          label="Sign up"
          action={
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-full px-2 py-1 font-medium text-accent underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              Sign up or sign in
            </button>
          }
        >
          Sign up to start talking and keep a history of your conversations.
        </Banner>
      )}

    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-6 pt-12 pb-10 text-center motion-safe:animate-fade-in sm:pt-16 lg:max-w-2xl lg:pt-20">
      <PersonaPicker personas={personas} selectedId={persona.id} onChange={onPersonaChange} />

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-8 font-display text-5xl font-medium tracking-tight focus:outline-none sm:text-6xl lg:mt-10 lg:text-7xl"
      >
        {persona.name}
      </h1>
      <p className="mt-3 max-w-md text-lg text-balance text-muted lg:text-xl">{persona.tagline}</p>
      {!persona.available && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-surface/70 px-3 py-1 text-sm text-muted ring-1 ring-line">
          Coming soon
        </p>
      )}
      {persona.available && signedIn && usage && <MinutesChip usage={usage} className="mt-4" />}

      <VoicePreview key={persona.id} persona={persona} />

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
          <span className="text-base leading-snug">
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
      <Button
        size="lg"
        onClick={start}
        disabled={!persona.available}
        aria-describedby={persona.available ? undefined : unavailableId}
        className="mt-6 w-full sm:w-auto"
      >
        Start conversation
      </Button>
      {!persona.available ? (
        <p id={unavailableId} className="mt-3 text-base text-muted">
          {persona.name} isn&apos;t available yet. Pick another persona to talk now.
        </p>
      ) : (
        !signedIn && <p className="mt-3 text-base text-muted">You&apos;ll sign in first, with a link sent to your email.</p>
      )}

      <footer className="mt-auto space-y-1 pt-10 text-sm text-muted">
        <p>
          {aiDisclosure(persona.name)} {persona.name} listens while talking, so you can interrupt any time.
        </p>
        <p>{DATA_DISCLOSURE}</p>
        <p>{ACCOUNT_DISCLOSURE}</p>
      </footer>
    </div>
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
