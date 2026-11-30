import type { SupabaseClient } from "@supabase/supabase-js";

/** Today's minutes for the signed-in user (from usage_today() in supabase/schema.sql). */
export type Usage = {
  dailySeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  /** ISO time when the daily allowance resets (midnight UTC). */
  resetsAt: string;
  /** Another call is running right now (e.g. in another tab). */
  activeCall: boolean;
};

/** Matches the 30 s minimum in start_call(). */
export const MIN_START_SECONDS = 30;

type UsageRow = {
  daily_seconds: number;
  used_seconds: number;
  remaining_seconds: number;
  resets_at: string;
  active_call: boolean;
};

/** Reads usage as the signed-in user. Null if the schema isn't set up or the call failed. */
export async function fetchUsage(supabase: SupabaseClient): Promise<Usage | null> {
  const { data, error } = await supabase.rpc("usage_today").single();
  if (error || !data) {
    if (error) console.error("[usage] usage_today failed:", error.message);
    return null;
  }
  const row = data as UsageRow;
  return {
    dailySeconds: row.daily_seconds,
    usedSeconds: row.used_seconds,
    remainingSeconds: row.remaining_seconds,
    resetsAt: row.resets_at,
    activeCall: row.active_call,
  };
}

export function canStartCall(usage: Usage | null): boolean {
  return usage === null || usage.remainingSeconds >= MIN_START_SECONDS;
}

export function minutesLeftLabel(usage: Usage): string {
  const seconds = Math.max(0, usage.remainingSeconds);
  if (seconds < MIN_START_SECONDS) return "No minutes left today";
  if (seconds < 60) return "Less than a minute left today";
  return `${Math.floor(seconds / 60)} min left today`;
}

/** Local time of the reset, e.g. "01:00". Only call in the browser (time zones differ on the server). */
export function formatResetTime(resetsAt: string): string {
  return new Date(resetsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
