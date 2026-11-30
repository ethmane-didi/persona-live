import { createSupabaseServer } from "@/lib/supabase/server";
import { fetchUsage } from "@/lib/usage";

// GET /api/usage: today's minutes for the signed-in user (refreshes the chip after a call).

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const supabase = await createSupabaseServer();
  if (!supabase) return Response.json({ error: "Supabase isn't configured." }, { status: 500 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Not signed in." }, { status: 401 });

  const usage = await fetchUsage(supabase);
  if (!usage) return Response.json({ error: "Couldn't read usage." }, { status: 500 });
  return Response.json(usage, { headers: { "Cache-Control": "no-store" } });
}
