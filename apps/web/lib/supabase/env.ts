/**
 * Supabase settings from apps/web/.env.local. Both are public by design: the
 * publishable key only allows what Row Level Security allows. The secret key is
 * read separately (lib/supabase/admin.ts) and never gets a NEXT_PUBLIC_ prefix.
 */
export function supabaseEnv(): { url: string; publishableKey: string } | null {
  // Written out literally so Next.js can inline them into the browser bundle.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey || url.includes("your-") || publishableKey.includes("your-")) return null;
  return { url, publishableKey };
}

export const SUPABASE_NOT_CONFIGURED =
  "Supabase isn't configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local (see .env.local.example), then restart npm run dev.";
