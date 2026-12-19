"use client";

import { MessageCircle, Search, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { formatDate, formatDayMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { resolvePartyName } from "@/lib/party-name";

export interface ConversationParty {
  id: string;
  name: string | null;
  firstName: string | null;
  avatar: string | null;
  username?: string | null;
  /** Whether /profile/<username> opens: a customer has no public page. */
  hasPublicPage?: boolean;
  profiles?: { displayName: string | null }[] | null;
}

/** A booking's "Nhóm trao đổi" (task 54). Members never carry an email. */
export interface ConversationGroup {
  bookingId: string | null;
  serviceName: string | null;
  date: string | null;
  /** Everyone in it but the viewer, by name and picture. */
  members: ConversationParty[];
  /** Including the viewer. */
  memberCount: number;
}

export interface ConversationSummary {
  id: string;
  kind: "DIRECT" | "BOOKING_GROUP";
  /** The other person of a direct conversation; null for a group. */
  otherUser: ConversationParty | null;
  group: ConversationGroup | null;
  /**
   * Why a direct conversation is read-only now: the other account is
   * suspended or gone, or both are customer-only accounts.
   */
  readOnlyReason: "recipient_unavailable" | "customer_to_customer" | null;
  lastMessage: {
    content: string;
    type: string;
    senderId: string;
    createdAt: string;
  } | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

/**
 * What a conversation is called: the other person's name, or for a group
 * "Nhóm: <service> · dd/MM/yyyy".
 */
export function useConversationTitle() {
  const t = useTranslations("sharedComponents.conversationList");
  const locale = useLocale();
  return (conversation: ConversationSummary) => {
    if (conversation.group) {
      const { serviceName, date } = conversation.group;
      if (!date) return t("groupTitlePlain");
      const day = formatDate(date, locale);
      return serviceName
        ? t("groupTitle", { service: serviceName, date: day })
        : t("groupTitleNoService", { date: day });
    }
    return conversation.otherUser
      ? resolvePartyName(conversation.otherUser, t("unknown"))
      : t("unknown");
  };
}

/** The other person's picture, or the first two members' for a group. */
export function ConversationAvatar({
  conversation,
  title,
  size = "md",
}: {
  conversation: ConversationSummary;
  title: string;
  size?: "md" | "lg";
}) {
  const people = conversation.group
    ? conversation.group.members.slice(0, 2)
    : conversation.otherUser
      ? [conversation.otherUser]
      : [];
  const boxClass = size === "lg" ? "size-11" : "size-10";

  if (!conversation.group || people.length < 2) {
    const person = people[0];
    return (
      <Avatar className={boxClass}>
        {!conversation.group && person?.avatar ? (
          <AvatarImage src={person.avatar} alt="" />
        ) : null}
        <AvatarFallback>
          {conversation.group ? (
            <Users className="size-4" />
          ) : (
            title[0]?.toUpperCase()
          )}
        </AvatarFallback>
      </Avatar>
    );
  }

  return (
    <div className={cn("relative shrink-0", boxClass)} aria-hidden>
      {people.map((person, index) => (
        <Avatar
          key={person.id}
          className={cn(
            "absolute size-7 border-2 border-surface-card",
            index === 0 ? "top-0 left-0" : "right-0 bottom-0",
          )}
        >
          {person.avatar ? <AvatarImage src={person.avatar} alt="" /> : null}
          <AvatarFallback className="text-caption">
            {resolvePartyName(person, "?")[0]?.toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ))}
    </div>
  );
}

// The units come from the catalogue: "3d" is English shorthand, and in
// Vietnamese the list reads "3 ngày".
function relativeTime(
  dateIso: string,
  labels: {
    now: string;
    yesterday: string;
    minutes: (count: number) => string;
    hours: (count: number) => string;
    days: (count: number) => string;
    locale: string;
  },
) {
  const diffMs = Date.now() - new Date(dateIso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return labels.now;
  if (minutes < 60) return labels.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return labels.hours(hours);
  const days = Math.floor(hours / 24);
  if (days === 1) return labels.yesterday;
  if (days < 7) return labels.days(days);
  return formatDayMonth(dateIso, labels.locale);
}

function previewText(
  message: ConversationSummary["lastMessage"],
  userId: string,
  labels: {
    noMessages: string;
    you: string;
    sentPhoto: string;
    sentBooking: string;
    sentSystem: string;
  },
) {
  if (!message) return labels.noMessages;
  if (message.type === "system") return labels.sentSystem;
  const prefix = message.senderId === userId ? labels.you : "";
  if (message.type === "image") return `${prefix}${labels.sentPhoto}`;
  if (message.type === "booking_link") return `${prefix}${labels.sentBooking}`;
  return `${prefix}${message.content}`;
}

export function ConversationList({
  conversations,
  selectedId,
  currentUserId,
  onSelect,
  // The floating MessagingPopup already shows a "Tin nhắn" title in its own
  // header bar directly above this component — the full /dashboard/messages
  // page has no other heading, so it keeps this one by default.
  showHeading = true,
}: {
  conversations: ConversationSummary[];
  selectedId: string | null;
  currentUserId: string;
  onSelect: (id: string) => void;
  showHeading?: boolean;
}) {
  const t = useTranslations("sharedComponents.conversationList");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const titleOf = useConversationTitle();

  // A group is found by its title or by any member's name.
  const q = query.trim().toLowerCase();
  const filtered = q
    ? conversations.filter((c) =>
        [
          titleOf(c),
          ...(c.group?.members ?? []).map((m) => resolvePartyName(m, "")),
        ].some((name) => name.toLowerCase().includes(q)),
      )
    : conversations;

  return (
    <div className="flex h-full flex-col overflow-hidden border-r border-border-subtle">
      <div className="flex flex-col gap-3 border-b border-border-subtle p-4">
        {showHeading ? (
          <h2 className="text-heading-lg text-text-primary">{t("title")}</h2>
        ) : null}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-tertiary" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="pl-9"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
            <MessageCircle className="size-10 text-text-tertiary" />
            <p className="text-body-md font-semibold! text-text-primary">
              {t("emptyTitle")}
            </p>
            <p className="text-body-sm text-text-secondary">
              {t("emptySubtitle")}
            </p>
          </div>
        ) : (
          filtered.map((conversation) => {
            const isSelected = conversation.id === selectedId;
            const title = titleOf(conversation);
            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => onSelect(conversation.id)}
                className={cn(
                  "flex w-full items-center gap-3 p-3.5 text-left",
                  isSelected ? "bg-success-bg" : "hover:bg-bg-sunken",
                )}
              >
                <ConversationAvatar
                  conversation={conversation}
                  title={title}
                  size="lg"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-body-md font-semibold! text-text-primary">
                      {title}
                    </span>
                  </div>
                  <p className="truncate text-body-sm text-text-secondary">
                    {previewText(conversation.lastMessage, currentUserId, {
                      noMessages: t("noMessages"),
                      you: t("youPrefix"),
                      sentPhoto: t("sentPhoto"),
                      sentBooking: t("sentBooking"),
                      sentSystem: t("sentSystem"),
                    })}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1">
                  {conversation.lastMessageAt ? (
                    <span className="text-body-sm text-text-tertiary">
                      {relativeTime(conversation.lastMessageAt, {
                        now: t("now"),
                        yesterday: t("yesterday"),
                        minutes: (count) => t("minutesAgo", { count }),
                        hours: (count) => t("hoursAgo", { count }),
                        days: (count) => t("daysAgo", { count }),
                        locale,
                      })}
                    </span>
                  ) : null}
                  {conversation.unreadCount > 0 ? (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-primary px-1.5 text-sm font-bold text-text-on-brand">
                      {conversation.unreadCount}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
