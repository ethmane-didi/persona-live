"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => undefined;

/** False during server rendering and hydration, true after. For browser-only text (local times). */
export function useMounted(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
