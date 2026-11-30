"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { useFocusOnMount } from "@/hooks/useFocusOnMount";
import { formatDuration } from "@/lib/format";
import type { Persona } from "@/lib/personas";
import { canStartCall, type Usage } from "@/lib/usage";
import { Button, buttonClasses } from "../ui/Button";
import { CheckIcon, StarIcon } from "../ui/icons";
import { LimitReachedText, MinutesChip } from "../ui/MinutesChip";
import { Portrait } from "../ui/Portrait";

export type CallSummary = {
  /** The call_sessions row, so the rating links to this call. */
  sessionId: string;
  /** How the call ended. */
  reason: "user" | "limit" | "error";
  /** How long the conversation was live; null if Lumi never joined. */
  liveMs: number | null;
  /** Why the call ended, if it wasn't the user leaving. */
  error: string | null;
};

type Props = {
  persona: Persona;
  summary: CallSummary;
  onTalkAgain: () => void;
  onRestart: () => void;
  /** Today's minutes after this call; null if unknown. */
  usage: Usage | null;
  focusHeading: boolean;
};

export function End({ persona, summary, onTalkAgain, onRestart, usage, focusHeading }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  const talked = summary.liveMs !== null;
  const canTalkAgain = canStartCall(usage);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-6 py-12 text-center motion-safe:animate-fade-in">
      <Portrait persona={persona} className="size-28" />
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-8 font-display text-4xl font-medium tracking-tight text-balance focus:outline-none"
      >
        {talked ? `Thanks for talking with ${persona.name}` : `${persona.name} couldn't join this time`}
      </h1>
      {talked && summary.liveMs !== null && (
        <p className="mt-3 text-muted">You talked for {formatDuration(summary.liveMs)}.</p>
      )}
      {summary.reason === "limit" && (
        <p className="mt-4 text-ink">You reached the time limit for this call.</p>
      )}
      {usage && <MinutesChip usage={usage} className="mt-4" />}
      {summary.error && (
        <p role="alert" className="mt-4 w-full rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger ring-1 ring-danger/30">
          {summary.error}
        </p>
      )}

      {talked && <Rating persona={persona} sessionId={summary.sessionId} />}

      {talked && (
        <Link href={`/conversations/${summary.sessionId}`} className={buttonClasses("ghost", "md", "mt-6")}>
          View conversation
        </Link>
      )}

      {!canTalkAgain && usage && (
        <p className="mt-8 text-sm text-muted">
          <LimitReachedText usage={usage} />
        </p>
      )}
      <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Button size="lg" onClick={onTalkAgain} disabled={!canTalkAgain}>
          Talk again
        </Button>
        <Button size="lg" variant="secondary" onClick={onRestart}>
          Back to start
        </Button>
      </div>
    </div>
  );
}

const RATING_WORDS = ["", "Not great", "Could be better", "Okay", "Good", "Loved it"] as const;

type SendState = "idle" | "sending" | "sent" | "error";

function Rating({ persona, sessionId }: { persona: Persona; sessionId: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [send, setSend] = useState<SendState>("idle");
  const commentId = useId();
  const shown = hover || rating;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (rating === 0) return;
    setSend("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaId: persona.id,
          rating,
          comment: comment.trim(),
          sessionId,
        }),
      });
      setSend(res.ok ? "sent" : "error");
    } catch {
      setSend("error");
    }
  };

  if (send === "sent") {
    return (
      <p role="status" className="mt-8 flex items-center gap-2 text-ink">
        <CheckIcon className="size-5 text-accent" />
        Thanks for the feedback!
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 w-full rounded-3xl bg-surface p-5 text-left ring-1 ring-line">
      <fieldset>
        <legend className="font-medium">How was your chat?</legend>
        <div className="mt-3 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              onMouseEnter={() => setHover(n)}
              className="cursor-pointer rounded-full p-1.5 text-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent"
            >
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="sr-only"
              />
              <span className="sr-only">
                {n} of 5: {RATING_WORDS[n]}
              </span>
              <StarIcon filled={n <= shown} className="size-8" />
            </label>
          ))}
          <span aria-hidden="true" className="ml-2 text-sm text-muted">
            {RATING_WORDS[shown] ?? ""}
          </span>
        </div>
      </fieldset>

      <label htmlFor={commentId} className="mt-4 block text-sm text-muted">
        Anything to add? (optional)
      </label>
      <textarea
        id={commentId}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={3}
        className="mt-1 w-full resize-none rounded-xl bg-canvas px-3 py-2 ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />

      {send === "error" && (
        <p role="alert" className="mt-2 text-sm text-danger">
          Couldn&apos;t send your rating. Try again?
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">Your rating is saved to your account.</p>
        <Button type="submit" variant="secondary" disabled={rating === 0 || send === "sending"}>
          {send === "sending" ? "Sending…" : "Send"}
        </Button>
      </div>
    </form>
  );
}
