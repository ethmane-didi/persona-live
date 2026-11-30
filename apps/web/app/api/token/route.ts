import { randomUUID } from "node:crypto";
import { AccessToken, RoomConfiguration } from "livekit-server-sdk";
import type { ConnectionDetails, TokenError, TokenErrorCode } from "@/lib/connection-details";
import { livekitEnv, livekitNotConfigured } from "@/lib/livekit-env";
import { LUMI, PERSONAS } from "@/lib/personas";
import { SUPABASE_NOT_CONFIGURED } from "@/lib/supabase/env";
import { createSupabaseServer } from "@/lib/supabase/server";

// Creates a LiveKit access token on the server, for signed-in users only.
//   1. Checks the Supabase session (cookie). Signed out -> 401.
//   2. start_call() in Postgres, as that user: checks today's minutes and that no other
//      call is running, then records the call. Cap used up -> 429, other call -> 409.
//   3. Signs a LiveKit token for a fresh room. The room is created on join with
//      metadata {max_seconds}, which the agent uses to hang up at the limit.
// The LiveKit secret stays here (no NEXT_PUBLIC_ prefix); the browser only gets a
// short-lived token for one room. Minutes are counted from LiveKit's webhook
// (app/api/livekit/webhook), never from what the browser reports.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Long enough to join; once connected, LiveKit keeps the session alive. */
const TOKEN_TTL = "10m";

function fail(status: number, code: TokenErrorCode, error: string): Response {
  const body: TokenError = { error, code };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readPersonaId(request: Request): Promise<string> {
  const body: unknown = await request.json().catch(() => ({}));
  const id = (body as { personaId?: unknown }).personaId;
  // Only personas the agent can actually be (Kai is a placeholder until then).
  return typeof id === "string" && PERSONAS.some((p) => p.id === id && p.available) ? id : LUMI.id;
}

export async function POST(request: Request): Promise<Response> {
  const lk = livekitEnv();
  if ("missing" in lk) return fail(500, "not_configured", livekitNotConfigured(lk.missing));

  const supabase = await createSupabaseServer();
  if (!supabase) return fail(500, "not_configured", SUPABASE_NOT_CONFIGURED);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "not_signed_in", "Please sign in to talk with Lumi.");

  const personaId = await readPersonaId(request);
  const roomName = `lumi-${randomUUID()}`;

  const { data, error } = await supabase.rpc("start_call", { p_room: roomName, p_persona: personaId }).single();
  if (error) {
    if (error.message.includes("limit_reached")) {
      return fail(429, "limit_reached", "You've used today's minutes. They reset at midnight UTC.");
    }
    if (error.message.includes("call_active")) {
      return fail(409, "call_active", "You already have a call running, maybe in another tab. End it first.");
    }
    console.error("[token] start_call failed:", error.message);
    return fail(500, "failed", `Couldn't start the call (${error.message}). Has supabase/schema.sql been run?`);
  }
  const session = data as { session_id: string; max_seconds: number };

  const token = new AccessToken(lk.apiKey, lk.apiSecret, {
    // The webhook matches LiveKit events to call_sessions by this identity.
    identity: `user-${user.id}`,
    name: "You",
    ttl: TOKEN_TTL,
  });
  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });
  // Applied when the room is created by this user joining. The agent joins every
  // new room automatically (LiveKit "automatic dispatch").
  token.roomConfig = new RoomConfiguration({
    name: roomName,
    metadata: JSON.stringify({ max_seconds: session.max_seconds, persona_id: personaId }),
    emptyTimeout: 60,
    departureTimeout: 20,
    maxParticipants: 4,
  });

  const body: ConnectionDetails = {
    serverUrl: lk.url,
    roomName,
    participantToken: await token.toJwt(),
    sessionId: session.session_id,
    maxSeconds: session.max_seconds,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
