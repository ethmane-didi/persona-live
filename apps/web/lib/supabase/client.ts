"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

let client: ReturnType<typeof createBrowserClient> | null = null;

/** Supabase client for the browser (sign-in, sign-out). Null when not configured. */
export function getSupabaseBrowser() {
  const env = supabaseEnv();
  if (!env) return null;
  client ??= createBrowserClient(env.url, env.publishableKey);
  return client;
}
