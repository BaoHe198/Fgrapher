import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import type { ConversationSummary } from "@/components/messaging/conversation-list";
import { auth } from "@/lib/auth";
import { asApiJson } from "@/lib/auth-helpers";
import { listConversations } from "@/services/messaging";
import { tabTitle } from "@/lib/page-title";

import { MessagesClient } from "./messages-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.messages");
  return { title: tabTitle(t("pageTitle")) };
}

export default async function MessagesPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const conversations = await listConversations(session.user.id);

  // ConversationSummary (conversation-list.tsx) expects JSON-serialized
  // dates as strings — exactly what the client's own polling fetch
  // produces via res.json().
  const initialConversations = asApiJson<ConversationSummary[]>(conversations);

  return <MessagesClient initialConversations={initialConversations} />;
}
