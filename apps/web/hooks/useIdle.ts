"use client";

import { useEffect, useState } from "react";

const WAKE_EVENTS = ["pointermove", "pointerdown", "keydown", "touchstart", "wheel"] as const;

/** True after `timeoutMs` without pointer, touch or keyboard activity. */
export function useIdle(timeoutMs: number, enabled = true): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIdle(false);
      return;
    }
    let timer = window.setTimeout(() => setIdle(true), timeoutMs);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), timeoutMs);
    };
    WAKE_EVENTS.forEach((name) => window.addEventListener(name, wake, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      WAKE_EVENTS.forEach((name) => window.removeEventListener(name, wake));
    };
  }, [timeoutMs, enabled]);

  return idle;
}
