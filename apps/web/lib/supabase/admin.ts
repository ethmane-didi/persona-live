import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Supabase client with the SECRET key: bypasses Row Level Security.
 * Server only, and used only by the LiveKit webhook (no signed-in user there).
 * Never import this from a client component.
 */
export function createSupabaseAdmin() {
  if (typeof window !== "undefined") throw new Error("createSupabaseAdmin() must only run on the server.");
  const env = supabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!env || !secretKey || secretKey.includes("your-")) return null;
  return createClient(env.url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
