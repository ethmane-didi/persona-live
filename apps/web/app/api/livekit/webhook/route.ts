import { WebhookReceiver } from "livekit-server-sdk";
import { livekitEnv } from "@/lib/livekit-env";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

// POST /api/livekit/webhook: LiveKit Cloud tells us when users join and leave rooms.
// This is the source of truth for minutes used. The request is signed with your
// LiveKit API key/secret; anything without a valid signature is rejected.
//
// LiveKit can't reach localhost: in dev, run a tunnel (cloudflared) and set
// https://<tunnel>/api/livekit/webhook in LiveKit Cloud → Settings → Webhooks.
// proxy.ts skips this path (there's no user session here).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HANDLED = new Set(["participant_joined", "participant_left", "participant_connection_aborted", "room_finished"]);

export async function POST(request: Request): Promise<Response> {
  const lk = livekitEnv();
  const admin = createSupabaseAdmin();
  if ("missing" in lk || !admin) {
    console.error("[livekit webhook] not configured: needs LIVEKIT_* and SUPABASE_SECRET_KEY in .env.local");
    return new Response("Not configured", { status: 500 });
  }

  const body = await request.text();
  let event;
  try {
    const receiver = new WebhookReceiver(lk.apiKey, lk.apiSecret);
    event = await receiver.receive(body, request.headers.get("Authorization") ?? undefined);
  } catch {
    return new Response("Invalid signature", { status: 401 });
  }

  const room = event.room?.name ?? "";
  if (!HANDLED.has(event.event) || !room.startsWith("lumi-")) return new Response(null, { status: 204 });

  const at = event.createdAt > BigInt(0) ? new Date(Number(event.createdAt) * 1000) : new Date();
  const { error } = await admin.rpc("livekit_event", {
    p_room: room,
    p_identity: event.participant?.identity ?? null,
    p_event: event.event,
    p_at: at.toISOString(),
  });
  if (error) {
    console.error("[livekit webhook] livekit_event failed:", error.message);
    return new Response("Database error", { status: 500 }); // LiveKit retries
  }
  console.log(`[livekit webhook] ${event.event} ${room} ${event.participant?.identity ?? ""}`.trim());
  return new Response(null, { status: 204 });
}
