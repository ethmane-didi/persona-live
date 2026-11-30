/**
 * The personas shown in the switcher on the welcome screen.
 *
 * Only Lumi exists today. Adding an entry here adds a card, but to make a second
 * persona actually behave differently, the token route also has to tell the agent
 * which one was picked (e.g. room metadata) and the agent has to load that
 * persona's role prompt and voice. That's future work.
 */
export type Persona = {
  id: string;
  name: string;
  /** One line under the name on the welcome screen. */
  tagline: string;
  /** Short description on the switcher card. */
  role: string;
  /** Label for the voice preview button, e.g. "Hear her voice". */
  previewLabel: string;
  /**
   * A short clip of the persona's real voice, served from apps/web/public.
   * Unset until we record one from PersonaPlex on the GPU pod; the button is
   * disabled meanwhile. Never fake it with browser text-to-speech.
   */
  voicePreviewUrl?: string;
  /** A still of the licensed likeness (signed release). Unset: sunrise placeholder. */
  portraitUrl?: string;
};

export const LUMI: Persona = {
  id: "lumi",
  name: "Lumi",
  tagline: "A warm, curious AI to talk with, face to face.",
  role: "Friendly companion for everyday chats",
  previewLabel: "Hear her voice",
};

export const PERSONAS: readonly Persona[] = [LUMI];

export function getPersona(id: string): Persona {
  return PERSONAS.find((p) => p.id === id) ?? LUMI;
}
