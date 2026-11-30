import { createSupabaseServer } from "@/lib/supabase/server";

// POST /api/feedback: the end-of-call rating, saved to the `feedback` table as the
// signed-in user. Row Level Security checks the row is theirs (and so is the session).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_000;
const MAX_COMMENT_CHARS = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Feedback = {
  persona_id: string;
  rating: number;
  comment: string;
  session_id: string | null;
};

function parse(body: unknown): Feedback | null {
  if (typeof body !== "object" || body === null) return null;
  const { personaId, rating, comment, sessionId } = body as Record<string, unknown>;
  if (typeof personaId !== "string" || personaId.length < 1 || personaId.length > 40) return null;
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  if (comment !== undefined && typeof comment !== "string") return null;
  if (sessionId !== undefined && sessionId !== null && (typeof sessionId !== "string" || !UUID.test(sessionId))) {
    return null;
  }
  return {
    persona_id: personaId,
    rating,
    comment: (comment ?? "").trim().slice(0, MAX_COMMENT_CHARS),
    session_id: sessionId ?? null,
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

  const supabase = await createSupabaseServer();
  if (!supabase) return Response.json({ error: "Supabase isn't configured." }, { status: 500 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Not signed in." }, { status: 401 });

  // user_id defaults to auth.uid() in the table; RLS rejects anything else.
  const { error } = await supabase.from("feedback").insert(feedback);
  if (error) {
    console.error("[feedback] insert failed:", error.message);
    return Response.json({ error: "Couldn't save your rating." }, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
