import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConversationView } from "@/components/conversation/ConversationView";
import { loadConversation, type Conversation } from "@/lib/conversations";
import { SAMPLE_CONVERSATION } from "@/lib/sample-conversation";
import { createSupabaseServer } from "@/lib/supabase/server";

// /conversations/sample: made-up data to show the design (anyone can view it).
// /conversations/<call id>: one of your own calls. Row Level Security returns
// nothing for anyone else's id, and signed-out visitors get a 404 too.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Conversation · Talk to Lumi",
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createSupabaseServer();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  let conversation: Conversation | null = null;
  if (id === SAMPLE_CONVERSATION.id) {
    conversation = SAMPLE_CONVERSATION;
  } else if (supabase && user) {
    conversation = await loadConversation(supabase, id);
  }
  if (!conversation) notFound();

  return (
    <main>
      <ConversationView conversation={conversation} signedIn={user !== null} />
    </main>
  );
}
