import { TalkToLumi } from "@/components/TalkToLumi";
import type { Account } from "@/lib/account";
import { isPersonaId, LUMI } from "@/lib/personas";
import { createSupabaseServer } from "@/lib/supabase/server";
import { fetchUsage } from "@/lib/usage";

// Rendered per request: it reads the signed-in user and today's minutes on the server.
export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const authError = typeof params.auth_error === "string" ? params.auth_error : null;
  const initialPersonaId = isPersonaId(params.persona) ? params.persona : LUMI.id;

  let account: Account | null = null;
  const supabase = await createSupabaseServer();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) account = { email: user.email ?? "", usage: await fetchUsage(supabase) };
  }

  return (
    <main>
      <TalkToLumi
        account={account}
        googleEnabled={process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true"}
        authError={authError}
        initialPersonaId={initialPersonaId}
        autoStart={params.start === "1"}
        openSignIn={params.signin === "1"}
      />
    </main>
  );
}
