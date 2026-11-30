"use client";

import { useMounted } from "@/hooks/useMounted";

/** A date in the viewer's own time zone. Rendered after hydration, since the server's zone differs. */
export function LocalDateTime({ iso, className = "" }: { iso: string; className?: string }) {
  const mounted = useMounted();
  const date = new Date(iso);
  return (
    <time dateTime={iso} className={className}>
      {mounted
        ? date.toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
        : date.toISOString().slice(0, 10)}
    </time>
  );
}
