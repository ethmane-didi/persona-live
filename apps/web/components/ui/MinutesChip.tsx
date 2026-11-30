"use client";

import { useMounted } from "@/hooks/useMounted";
import { canStartCall, formatResetTime, minutesLeftLabel, type Usage } from "@/lib/usage";

/** "7 min left today", or when used up "No minutes left today · back at 01:00". */
export function MinutesChip({ usage, className = "" }: { usage: Usage; className?: string }) {
  const mounted = useMounted();
  const empty = !canStartCall(usage);
  return (
    <p
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 ${
        empty ? "bg-danger/10 text-danger ring-danger/30" : "bg-surface/70 text-muted ring-line"
      } ${className}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${empty ? "bg-danger" : "bg-accent"}`} />
      {minutesLeftLabel(usage)}
      {empty && mounted && <span>· back at {formatResetTime(usage.resetsAt)}</span>}
    </p>
  );
}

/** The sentence for a used-up allowance, with the local reset time once mounted. */
export function LimitReachedText({ usage }: { usage: Usage }) {
  const mounted = useMounted();
  return (
    <>
      You&apos;ve used today&apos;s minutes.
      {mounted ? ` They're back at ${formatResetTime(usage.resetsAt)}.` : " They reset at midnight UTC."}
    </>
  );
}
