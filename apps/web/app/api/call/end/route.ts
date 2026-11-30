import { createSupabaseServer } from "@/lib/supabase/server";

// POST /api/call/end {sessionId}: the page says a call ended. cancel_call() only
// closes a call that LiveKit never saw start (so a failed connection isn't counted);
// for real calls, the LiveKit webhook's times are what count.

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => ({}));
  const sessionId = (body as { sessionId?: unknown }).sessionId;
  if (typeof sessionId !== "string" || !UUID.test(sessionId)) {
    return Response.json({ error: "Invalid sessionId." }, { status: 400 });
  }

  const supabase = await createSupabaseServer();
  if (!supabase) return Response.json({ error: "Supabase isn't configured." }, { status: 500 });
  const { error } = await supabase.rpc("cancel_call", { p_session: sessionId });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return new Response(null, { status: 204 });
}
