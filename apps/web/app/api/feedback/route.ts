// Receives the end-of-call rating. There's no database until Phase 4 (Supabase),
// so for now it's only printed in the `npm run dev` terminal.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_000;
const MAX_COMMENT_CHARS = 500;

type Feedback = {
  personaId: string;
  rating: number;
  comment: string;
  durationSec: number;
};

function parse(body: unknown): Feedback | null {
  if (typeof body !== "object" || body === null) return null;
  const { personaId, rating, comment, durationSec } = body as Record<string, unknown>;
  if (typeof personaId !== "string" || personaId.length > 40) return null;
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  if (comment !== undefined && typeof comment !== "string") return null;
  if (typeof durationSec !== "number" || !Number.isFinite(durationSec) || durationSec < 0) return null;
  return {
    personaId,
    rating,
    comment: (comment ?? "").slice(0, MAX_COMMENT_CHARS),
    durationSec: Math.round(durationSec),
  };
}

export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return Response.json({ error: "Too large." }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const feedback = parse(body);
  if (!feedback) return Response.json({ error: "Invalid feedback." }, { status: 400 });

  console.log("[feedback]", JSON.stringify({ ...feedback, at: new Date().toISOString() }));
  return new Response(null, { status: 204 });
}
