import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

// Where both sign-in methods land (PKCE flow):
//   magic link:  Supabase's default email link ({{ .ConfirmationURL }}) verifies the
//                token, then redirects here as /auth/callback?via=email&code=...
//   Google:      /auth/callback?via=google&code=...
// We exchange the code for a session cookie. The exchange needs the "code verifier"
// cookie the browser saved when it asked for the link, so a magic link only works
// in the same browser it was requested from.
//
// Errors arrive as ?error=...&error_code=...&error_description=... (or in the URL
// #fragment, which the server never sees; components/TalkToLumi.tsx handles that).
//
// /auth/confirm (token-hash verification, works across browsers) is kept for later,
// once custom SMTP lets us edit the email templates.

export const dynamic = "force-dynamic";

/** Matches AUTH_ERRORS in components/screens/SignIn.tsx. */
function errorCode(via: string | null, supabaseCode: string | null, message: string): string {
  if (supabaseCode === "otp_expired" || /expired|invalid/i.test(message)) return via === "google" ? "google" : "expired";
  if (/code verifier|code_verifier|pkce/i.test(message)) return "other_browser";
  return via === "google" ? "google" : "link";
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const via = params.get("via");
  const code = params.get("code");
  const error = params.get("error");

  if (error) {
    const description = params.get("error_description") ?? error;
    console.error(`[auth] sign-in error (${via ?? "unknown"}): ${params.get("error_code") ?? error}: ${description}`);
    redirect(`/?auth_error=${errorCode(via, params.get("error_code"), description)}`);
  }

  const supabase = await createSupabaseServer();
  if (supabase && code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (!exchangeError) redirect("/?signed_in=1");
    console.error(`[auth] code exchange failed (${via ?? "unknown"}):`, exchangeError.code, exchangeError.message);
    redirect(`/?auth_error=${errorCode(via, exchangeError.code ?? null, exchangeError.message)}`);
  }

  redirect(`/?auth_error=${via === "google" ? "google" : "link"}`);
}
