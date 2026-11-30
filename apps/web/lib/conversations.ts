import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A finished conversation, as /conversations/[id] shows it.
 *
 * Today only call metadata exists (call_sessions: persona, start, length). The
 * recording, transcript and auto-title come in the next step (LiveKit Egress +
 * a transcript table + a small LLM for the title, all behind an explicit
 * "save this conversation" consent). Until then `recording` is null and
 * `sections` is empty, and the page says so.
 */
export type TranscriptLine = {
  speaker: "persona" | "user";
  /** Seconds from the start of the call. */
  at: number;
  text: string;
};

export type TranscriptSection = {
  title: string;
  at: number;
  lines: TranscriptLine[];
};

export type Conversation = {
  id: string;
  personaId: string;
  /** Auto-generated later; for now a default like "Chat with Lumi". */
  title: string;
  /** ISO start time (when the user joined, or when the call was set up). */
  startedAt: string;
  /** Seconds actually spent in the room; null if unknown (e.g. still running). */
  durationSeconds: number | null;
  /** The built-in sample conversation (made-up data for the design). */
  isSample: boolean;
  /** Null until recordings exist. */
  recording: { durationSeconds: number } | null;
  /** Empty until transcripts are saved. */
  sections: TranscriptSection[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SessionRow = {
  id: string;
  persona_id: string;
  created_at: string;
  joined_at: string | null;
  duration_seconds: number | null;
};

/**
 * Loads one of the signed-in user's own calls. Row Level Security means another
 * user's id simply returns nothing (the page then shows a 404).
 */
export async function loadConversation(supabase: SupabaseClient, id: string): Promise<Conversation | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await supabase
    .from("call_sessions")
    .select("id, persona_id, created_at, joined_at, duration_seconds")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as SessionRow;
  return {
    id: row.id,
    personaId: row.persona_id,
    title: "",
    startedAt: row.joined_at ?? row.created_at,
    durationSeconds: row.duration_seconds,
    isSample: false,
    recording: null,
    sections: [],
  };
}
