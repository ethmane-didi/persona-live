/**
 * What we tell users about their data. Keep this truthful: LiveKit agent
 * observability is on for the dev project and stores traces and transcripts.
 * Update the wording if that changes (or once there's a real privacy policy).
 */
export const DATA_DISCLOSURE =
  "Your camera and voice are sent to Lumi's server. Test sessions may be logged for debugging.";

export const AI_DISCLOSURE = "Lumi is an AI, not a person.";

/** The same, for any persona. */
export function aiDisclosure(personaName: string): string {
  return `${personaName} is an AI, not a person.`;
}

/** The chip that stays on the persona's video for the whole call. */
export const AI_CHIP = "AI persona · not a real person";

/** What signing in stores (Phase 4, Supabase). */
export const ACCOUNT_DISCLOSURE = "Signing in stores your email, your call times and any ratings you send.";
