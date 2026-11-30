import type { Conversation } from "./conversations";

/**
 * Made-up sample data so the conversation page can be designed and tested before
 * recordings and transcripts exist. Shown at /conversations/sample and clearly
 * labelled as a sample on the page. Not a real conversation, not real people.
 */
export const SAMPLE_CONVERSATION: Conversation = {
  id: "sample",
  personaId: "lumi",
  title: "Planning a rainy weekend in Bergen",
  startedAt: "2026-11-28T09:12:00Z",
  durationSeconds: 382,
  isSample: true,
  recording: { durationSeconds: 382 },
  sections: [
    {
      title: "Saying hello",
      at: 0,
      lines: [
        { speaker: "persona", at: 1, text: "Hi! I'm Lumi, an AI you can chat with. How's your morning going?" },
        { speaker: "user", at: 6, text: "Pretty good. A bit grey outside, but coffee helps." },
        { speaker: "persona", at: 11, text: "Grey and coffee, the classic combination. Anything on your mind today?" },
        { speaker: "user", at: 17, text: "I'm going to Bergen this weekend and haven't planned anything yet." },
      ],
    },
    {
      title: "What to do in Bergen",
      at: 24,
      lines: [
        { speaker: "persona", at: 24, text: "Oh nice. Are you more of a hiking person or a cafés-and-museums person?" },
        { speaker: "user", at: 31, text: "Both, honestly. Depends on the weather." },
        {
          speaker: "persona",
          at: 36,
          text: "Then let's plan both. One outdoor morning if it's dry, and an indoor plan ready if it pours.",
        },
        { speaker: "user", at: 45, text: "Is the walk up the mountain worth it in the rain?" },
        {
          speaker: "persona",
          at: 50,
          text: "If it's light rain and you've got good shoes, yes. If the clouds are low, you won't see much from the top, so I'd save it for a clearer hour.",
        },
      ],
    },
    {
      title: "Packing for the weather",
      at: 148,
      lines: [
        { speaker: "user", at: 148, text: "What should I pack? I always overpack." },
        {
          speaker: "persona",
          at: 153,
          text: "A proper rain jacket beats an umbrella there; the wind wins against umbrellas. Then layers, and shoes that don't mind puddles.",
        },
        { speaker: "user", at: 166, text: "No umbrella. Got it." },
        { speaker: "persona", at: 169, text: "Bring one if you love it, just don't rely on it." },
      ],
    },
    {
      title: "Wrapping up",
      at: 330,
      lines: [
        { speaker: "user", at: 330, text: "This helps. I think I've got a plan now." },
        {
          speaker: "persona",
          at: 335,
          text: "Lovely. A dry-hour hike, a rainy-day backup, and no umbrella drama. Have a great trip!",
        },
        { speaker: "user", at: 344, text: "Thanks, Lumi." },
      ],
    },
  ],
};
