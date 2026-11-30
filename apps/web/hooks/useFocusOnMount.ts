"use client";

import { useEffect, useRef } from "react";

/**
 * Moves keyboard / screen-reader focus to an element (a screen's heading, with
 * tabIndex={-1}) when the screen appears. Off on first page load, on for every
 * screen change after that, so people know where they are.
 */
export function useFocusOnMount<T extends HTMLElement>(enabled: boolean) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (enabled) ref.current?.focus();
  }, [enabled]);
  return ref;
}
