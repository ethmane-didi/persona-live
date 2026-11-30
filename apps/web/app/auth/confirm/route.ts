import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

// NOT USED YET. For later, once custom SMTP is set up and the email templates can be
// edited to link to /auth/confirm?token_hash={{ .TokenHash }}&type=email (see README).
// Verifying the hash here works even if the link is opened in a different browser.
// Today, with Supabase's default templates, magic links land on /auth/callback instead.
// To switch: edit the templates, then set emailRedirectTo in components/screens/SignIn.tsx
// to /auth/confirm.

export const dynamic = "force-dynamic";

const EMAIL_TYPES: readonly EmailOtpType[] = ["email", "magiclink", "signup", "invite", "email_change"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const supabase = await createSupabaseServer();
  if (supabase && tokenHash && type && EMAIL_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect("/?signed_in=1");
    console.error("[auth] magic link failed:", error.message);
  }
  redirect("/?auth_error=link");
}
