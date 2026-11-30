/**
 * The personas shown in the picker on the welcome screen.
 *
 * Only Lumi can actually be called today: the agent always loads prompts/persona.md
 * and one voice. Kai is a placeholder (available: false) so the picker and the
 * "Talk to <other persona>" buttons can be designed now. To make a persona real:
 * the token route passes persona_id in the room metadata (it already does), the
 * agent loads that persona's role prompt and voice, and you set available: true.
 */
export type Persona = {
  id: string;
  name: string;
  /** One line under the name on the welcome screen. */
  tagline: string;
  /** Short description for screen readers and cards. */
  role: string;
  /** Label for the voice preview button, e.g. "Hear her voice". */
  previewLabel: string;
  /** False = shown as "coming soon"; Start is disabled. */
  available: boolean;
  /** Placeholder portrait style until there's a licensed photo (see globals.css). */
  gradient: "sunrise" | "dusk";
  /**
   * A short clip of the persona's real voice, served from apps/web/public.
   * Unset until we record one on the GPU pod; never fake it with browser text-to-speech.
   */
  voicePreviewUrl?: string;
  /** A still of the licensed likeness (signed release). Unset: gradient placeholder. */
  portraitUrl?: string;
};

export const LUMI: Persona = {
  id: "lumi",
  name: "Lumi",
  tagline: "A warm, curious AI to talk with, face to face.",
  role: "Friendly companion for everyday chats",
  previewLabel: "Hear her voice",
  available: true,
  gradient: "sunrise",
};

/** Placeholder second persona: no prompt, voice or face yet. */
export const KAI: Persona = {
  id: "kai",
  name: "Kai",
  tagline: "A calm, thoughtful AI for thinking things through out loud.",
  role: "Calm partner for talking ideas over",
  previewLabel: "Hear their voice",
  available: false,
  gradient: "dusk",
};

export const PERSONAS: readonly Persona[] = [LUMI, KAI];

export function getPersona(id: string | null | undefined): Persona {
  return PERSONAS.find((p) => p.id === id) ?? LUMI;
}

export function isPersonaId(id: unknown): id is string {
  return typeof id === "string" && PERSONAS.some((p) => p.id === id);
}

/** The persona to suggest next ("Talk to Kai"): the first one that isn't this one. */
export function otherPersona(id: string): Persona {
  return PERSONAS.find((p) => p.id !== id) ?? LUMI;
}
