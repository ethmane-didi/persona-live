"use client";

import { useState } from "react";
import { Button } from "./Button";

/** Top-right corner: who's signed in, and Sign out. */
export function AccountBar({ email, onSignOut }: { email: string; onSignOut: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="absolute top-3 right-3 z-10 flex items-center gap-1 text-sm sm:top-4 sm:right-4">
      <span className="hidden max-w-48 truncate text-muted sm:inline" title={email}>
        {email}
      </span>
      <Button
        variant="ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onSignOut();
        }}
        className="min-h-10! px-3! text-sm!"
      >
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
