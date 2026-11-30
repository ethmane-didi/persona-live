import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";

// Next 16's "proxy" (formerly middleware): runs before each page/API request and
// refreshes the Supabase session cookie if it's about to expire, so server code
// always sees a valid signed-in user.

export async function proxy(request: NextRequest) {
  const env = supabaseEnv();
  if (!env) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Don't put code between createServerClient and getUser(): this call does the refresh.
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Skip static files and the LiveKit webhook (no user session there).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/livekit/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav)$).*)"],
};
