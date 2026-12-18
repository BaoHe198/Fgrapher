"use client";

import { prepareSignedUpload } from "@/lib/media/signed-upload";

import type { BookingStatus } from "@prisma/client";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCheck,
  ImagePlus,
  Loader2,
  MessageCircle,
  MoreVertical,
  Send,
  Users,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  isFreshResponse,
  MESSAGES_PAGE_SIZE,
  mergeMessages,
  newestIncomingId,
  shouldMarkRead,
} from "@/hooks/polling-policy";
import { usePolling } from "@/hooks/use-polling";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ConversationAvatar,
  useConversationTitle,
  type ConversationParty,
  type ConversationSummary,
} from "@/components/messaging/conversation-list";
import { GroupMembersDialog } from "@/components/messaging/group-members-dialog";
import { MediaLightbox } from "@/components/modals/media-lightbox";
import { ReportModal } from "@/components/modals/report-modal";
import { toast } from "@/components/ui/toast";
import { formatDate, formatDayMonthLong, formatTime } from "@/lib/format";
import { resolvePartyName } from "@/lib/party-name";
import { compressImageFile } from "@/lib/media/image-compression";
import { cn } from "@/lib/utils";

// Chat attachments are viewed inline in a narrow message bubble (and full-
// size in the lightbox) — not a case that needs an uncompressed original.
const CHAT_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const CHAT_UPLOAD_MAX_DIMENSION = 1600;

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  /** Null in a booking group, where a message goes to every member. */
  receiverId: string | null;
  content: string;
  type: string;
  mediaUrl: string | null;
  bookingId: string | null;
  readAt: string | null;
  createdAt: string;
  booking: {
    id: string;
    date: string;
    startTime: string;
    status: BookingStatus;
    service: { name: string } | null;
  } | null;
  /** Group only: who wrote it, by name and picture. */
  sender?: ConversationParty | null;
  /** Group only: "X added / removed Y", "X left". */
  system?: {
    event: "added" | "removed" | "left";
    target: ConversationParty | null;
  } | null;
}

const BOOKING_STATUS_VARIANT: Record<
  BookingStatus,
  "warning" | "success" | "neutral" | "destructive"
> = {
  PENDING: "warning",
  CONFIRMED: "success",
  COMPLETED: "neutral",
  CANCELLED: "destructive",
  DECLINED: "destructive",
  NO_SHOW: "destructive",
  EXPIRED: "neutral",
};

function dateSeparatorLabel(
  date: Date,
  labels: { today: string; yesterday: string; locale: string },
) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return labels.today;
  if (isSameDay(date, yesterday)) return labels.yesterday;
  return formatDayMonthLong(date, labels.locale);
}

async function uploadImage(
  file: File,
): Promise<{ url: string; publicId: string } | null> {
  const compressed = await compressImageFile(file, {
    maxBytes: CHAT_UPLOAD_MAX_BYTES,
    maxDimension: CHAT_UPLOAD_MAX_DIMENSION,
  });

  const { form, url } = await prepareSignedUpload(
    compressed,
    "chat",
    "upload_unavailable",
  );
  const uploadRes = await fetch(url, { method: "POST", body: form });
  const uploadBody = await uploadRes.json();
  return uploadRes.ok
    ? { url: uploadBody.secure_url, publicId: uploadBody.public_id }
    : null;
}

export function ChatPanel({
  conversation,
  currentUserId,
  onBack,
  initialDraft,
  // The full /dashboard/messages page shows the conversation list alongside
  // the chat at lg+ (so the back button there is redundant and stays
  // lg:hidden), but the floating MessagingPopup is a single narrow panel at
  // every viewport width — its own back button needs to stay visible
  // regardless of how wide the browser window is.
  alwaysShowBack = false,
}: {
  conversation: ConversationSummary;
  currentUserId: string;
  onBack?: () => void;
  initialDraft?: string;
  alwaysShowBack?: boolean;
}) {
  const t = useTranslations("sharedComponents.chatPanel");
  const locale = useLocale();
  const conversationId = conversation.id;
  const otherUser = conversation.otherUser;
  const isGroup = conversation.kind === "BOOKING_GROUP";
  const titleOf = useConversationTitle();
  const title = titleOf(conversation);
  const [membersOpen, setMembersOpen] = useState(false);
  // A group's messages have no receiver, so readAt never says "read": the
  // newest message from someone else that has been marked is kept here
  // instead, and a PATCH goes out only when a newer one arrives.
  const markedThroughRef = useRef<string | null>(null);
  const statusT = useTranslations("dashboardCore.bookings.status");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [draft, setDraft] = useState(initialDraft ?? "");
  const [sending, setSending] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Whether I have blocked the person in this chat. Pressing "Chặn" used to
  // give no sign at all: the menu still said "Chặn", every later message
  // from either side was dropped without a word, and nothing could undo it.
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  // Why the last message did not go out (e.g. the other person blocked me).
  const [sendError, setSendError] = useState<string | null>(null);
  // Older pages: whether there are any, and whether one is being fetched.
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  // Scrolling is decided where the data changes and carried out after the
  // list has rendered (the layout effect below). It used to be a
  // requestAnimationFrame right after setMessages — but that update runs in
  // a transition, so the frame usually came first, found the spinner, and
  // scrolled nothing: every conversation opened at its OLDEST message.
  const pendingBottomRef = useRef(false);
  // scrollHeight before older messages were added on top, so the view can
  // be put back on the message the reader was looking at.
  const anchorHeightRef = useRef<number | null>(null);
  // Is the reader at (or near) the newest message? Only then does a new
  // message, or a late-loading photo, pull the view down with it.
  const nearBottomRef = useRef(true);
  const newestIdRef = useRef<string | null>(null);
  const olderKnownRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // A ref, not just the `sending` state, because two calls to onSend() in
  // the same tick (e.g. Enter-key handler firing twice) would both still
  // see the pre-update `sending` value — state updates aren't synchronous,
  // refs are.
  const isSendingRef = useRef(false);

  // Monotonic request stamp. usePolling never overlaps its own runs, but a
  // manual refresh (onSend, a conversation switch) can be in flight next to a
  // scheduled one — whichever was asked for first must not be allowed to
  // overwrite a newer answer.
  const latestSeqRef = useRef(0);
  // The first load for a conversation jumps to the newest message; later
  // polls must not yank the view while someone is reading back through it.
  const scrollOnNextLoadRef = useRef(true);

  const load = async (scrollToBottom?: boolean) => {
    const seq = ++latestSeqRef.current;
    const res = await fetch(`/api/conversations/${conversationId}/messages`);
    const body = await res.json();
    if (!isFreshResponse(seq, latestSeqRef.current)) return;

    const next: ChatMessage[] = body.data ?? [];
    if (!olderKnownRef.current) {
      olderKnownRef.current = true;
      // A full first page is the only sign there is that more lie behind it.
      setHasOlder(next.length >= MESSAGES_PAGE_SIZE);
    }
    const newestId = next.at(-1)?.id ?? null;
    const arrived = newestId !== null && newestId !== newestIdRef.current;
    newestIdRef.current = newestId;
    if (scrollToBottom ?? scrollOnNextLoadRef.current) {
      scrollOnNextLoadRef.current = false;
      pendingBottomRef.current = true;
    } else if (arrived && nearBottomRef.current) {
      // Someone reading the latest messages sees the next one arrive;
      // someone reading back through the thread is left where they are.
      pendingBottomRef.current = true;
    }
    startTransition(() => {
      setMessages((prev) => mergeMessages(prev, next));
      setIsLoading(false);
    });

    // Only when the other side has actually sent something unread. This used
    // to run after every single load — a two-row write every 2s for as long
    // as a conversation stayed open, overwhelmingly writing nothing.
    const groupMark = isGroup ? markedThroughRef.current : undefined;
    if (shouldMarkRead(next, currentUserId, groupMark)) {
      if (isGroup) {
        markedThroughRef.current = newestIncomingId(next, currentUserId);
      }
      fetch(`/api/conversations/${conversationId}/read`, { method: "PATCH" });
    }
  };

  const scrollToNewest = () => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  };

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || isLoading) return;
    if (anchorHeightRef.current !== null) {
      list.scrollTop += list.scrollHeight - anchorHeightRef.current;
      anchorHeightRef.current = null;
      return;
    }
    if (pendingBottomRef.current) {
      pendingBottomRef.current = false;
      list.scrollTop = list.scrollHeight;
      nearBottomRef.current = true;
    }
  }, [messages, isLoading]);

  const loadOlder = async () => {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const res = await fetch(
      `/api/conversations/${conversationId}/messages?cursor=${encodeURIComponent(oldest.id)}`,
    ).catch(() => null);
    const body = res?.ok ? await res.json().catch(() => null) : null;
    setLoadingOlder(false);
    if (!body) {
      toast.add({ title: t("loadOlderFailed"), type: "error" });
      return;
    }
    const page: ChatMessage[] = body.data ?? [];
    anchorHeightRef.current = listRef.current?.scrollHeight ?? null;
    setHasOlder(page.length >= MESSAGES_PAGE_SIZE);
    setMessages((prev) => mergeMessages(prev, page));
  };

  useEffect(() => {
    startTransition(() => setIsLoading(true));
    // Switching conversations invalidates anything still in flight for the
    // previous one, and the new one should open at its newest message.
    latestSeqRef.current++;
    scrollOnNextLoadRef.current = true;
  }, [conversationId]);

  const otherUserId = otherUser?.id ?? null;
  useEffect(() => {
    let alive = true;
    startTransition(() => {
      setBlockedByMe(false);
      setSendError(null);
    });
    // A group has no one person to block: members leave or are removed.
    if (!otherUserId) return;
    fetch(`/api/blocks?userId=${encodeURIComponent(otherUserId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (alive && body?.data?.blocked) setBlockedByMe(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [otherUserId]);

  const setBlock = async (block: boolean) => {
    if (!otherUser) return;
    setBlockBusy(true);
    const res = await fetch("/api/blocks", {
      method: block ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: otherUser.id }),
    }).catch(() => null);
    setBlockBusy(false);
    if (!res?.ok) {
      toast.add({
        title: block ? t("blockFailed") : t("unblockFailed"),
        type: "error",
      });
      return;
    }
    setBlockedByMe(block);
    setSendError(null);
    toast.add({
      title: block
        ? t("blockedToast", { name: title })
        : t("unblockedToast", {
            name: title,
          }),
      type: "success",
    });
  };

  // No live transport (Pusher/Socket.io) in this environment — polling is the
  // pragmatic stand-in while a conversation is open. 2s so incoming messages
  // feel close to real-time; the sender's own messages don't wait on it at
  // all (see onSend). usePolling is what keeps that affordable: it runs the
  // first fetch itself, stops entirely while the tab is hidden, never lets
  // two requests overlap, and refetches the instant the tab comes back.
  usePolling(load, { intervalMs: 2000, resetKey: conversationId });

  const onSend = async (
    overrides?: Partial<{
      content: string;
      type: string;
      mediaUrl: string;
      mediaPublicId: string;
    }>,
  ) => {
    const content = overrides?.content ?? draft.trim();
    if (!content && !overrides?.mediaUrl) return;
    if (isSendingRef.current) return;
    isSendingRef.current = true;

    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          content: overrides?.content ?? draft.trim() ?? t("sentPhoto"),
          type: overrides?.type ?? "text",
          mediaUrl: overrides?.mediaUrl,
          mediaPublicId: overrides?.mediaPublicId,
        }),
      });

      if (!res.ok) {
        // The draft stays in the box. A refused message used to vanish from
        // nowhere: the box kept the text, nothing appeared in the thread, and
        // the sender could not tell it had not been delivered.
        const body = await res.json().catch(() => null);
        setSendError(body?.message ?? t("sendFailed"));
      }
      if (res.ok) {
        setSendError(null);
        const body = await res.json();
        setDraft("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        // Append the just-created message directly instead of waiting on
        // load(true)'s round-trip — the POST response already has the real,
        // persisted row, so there's nothing left to fetch. The next poll
        // reconciles it against the server's list like any other message.
        if (body.data) {
          pendingBottomRef.current = true;
          newestIdRef.current = body.data.id;
          setMessages((prev) => mergeMessages(prev, [body.data]));
        }
      }
    } catch {
      setSendError(t("sendFailed"));
    } finally {
      isSendingRef.current = false;
      setSending(false);
    }
  };

  const onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    const media = await uploadImage(file);
    setUploading(false);
    if (media) {
      await onSend({
        content: t("photo"),
        type: "image",
        mediaUrl: media.url,
        mediaPublicId: media.publicId,
      });
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  // "An đã thêm Bình vào nhóm": names looked up by the server when read.
  const systemLine = (message: ChatMessage) => {
    const actorName =
      message.senderId === currentUserId
        ? t("you")
        : message.sender
          ? resolvePartyName(message.sender, t("unknown"))
          : t("unknown");
    const targetName = message.system?.target
      ? message.system.target.id === currentUserId
        ? t("youObject")
        : resolvePartyName(message.system.target, t("unknown"))
      : t("unknown");
    switch (message.system?.event) {
      case "added":
        return t("systemAdded", { actor: actorName, target: targetName });
      case "removed":
        return t("systemRemoved", { actor: actorName, target: targetName });
      case "left":
        return t("systemLeft", { actor: actorName });
      default:
        return null;
    }
  };

  let lastDateKey = "";

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border-subtle p-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className={alwaysShowBack ? undefined : "lg:hidden"}
          >
            <ArrowLeft className="size-5 text-text-secondary" />
          </button>
        ) : null}
        <ConversationAvatar conversation={conversation} title={title} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-heading-sm text-text-primary">
            {title}
          </span>
          {conversation.group ? (
            <span className="text-body-sm text-text-secondary">
              {t("memberCount", { count: conversation.group.memberCount })}
            </span>
          ) : null}
        </div>

        {isGroup ? (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("groupMembersMenu")}
              onClick={() => setMembersOpen(true)}
            >
              <Users className="size-4" />
            </Button>
            <GroupMembersDialog
              conversationId={conversationId}
              open={membersOpen}
              onOpenChange={setMembersOpen}
              onLeft={() => onBack?.()}
            />
          </>
        ) : otherUser ? (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="icon-sm">
                    <MoreVertical className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                {otherUser.username && otherUser.hasPublicPage ? (
                  <DropdownMenuItem
                    render={<Link href={`/profile/${otherUser.username}`} />}
                  >
                    {t("viewProfile")}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => setReportOpen(true)}>
                  {t("report")}
                </DropdownMenuItem>
                {blockedByMe ? (
                  <DropdownMenuItem
                    disabled={blockBusy}
                    onClick={() => void setBlock(false)}
                  >
                    {t("unblock")}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={blockBusy}
                    onClick={() => void setBlock(true)}
                  >
                    {t("block")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <ReportModal
              open={reportOpen}
              onOpenChange={setReportOpen}
              targetType="user"
              targetId={otherUser.id}
            />
          </>
        ) : null}
      </div>

      {/* min-h-0: without it a flex child defaults to min-height:auto and
          won't shrink below its content, so a full thread pushes the
          composer past the container edge (clipped by overflow-hidden on
          the page grid) instead of scrolling here. */}
      <div
        ref={listRef}
        onScroll={(e) => {
          const list = e.currentTarget;
          nearBottomRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 120;
        }}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5"
      >
        {!isLoading && hasOlder && messages.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-center"
            disabled={loadingOlder}
            onClick={loadOlder}
          >
            {loadingOlder ? <Loader2 className="size-4 animate-spin" /> : null}
            {t("loadOlder")}
          </Button>
        ) : null}
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="size-6 animate-spin text-text-tertiary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <MessageCircle className="size-10 text-text-tertiary" />
            <p className="text-body-md text-text-secondary">
              {t("emptyState")}
            </p>
            <p className="max-w-xs text-body-sm text-text-tertiary">
              {t("safetyNote")}
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const isOwn = message.senderId === currentUserId;
            const date = new Date(message.createdAt);
            const dateKey = date.toDateString();
            const showSeparator = dateKey !== lastDateKey;
            lastDateKey = dateKey;

            const senderName =
              isGroup && !isOwn && message.sender
                ? resolvePartyName(message.sender, t("unknown"))
                : null;

            return (
              <div key={message.id} className="flex flex-col gap-3">
                {showSeparator ? (
                  <div className="flex items-center gap-3 text-body-sm text-text-tertiary">
                    <div className="h-px flex-1 bg-border-subtle" />
                    {dateSeparatorLabel(date, {
                      today: t("today"),
                      yesterday: t("yesterday"),
                      locale,
                    })}
                    <div className="h-px flex-1 bg-border-subtle" />
                  </div>
                ) : null}

                {message.type === "system" ? (
                  <p className="self-center px-4 text-center text-body-sm text-text-tertiary">
                    {systemLine(message)}
                  </p>
                ) : (
                  <div
                    className={cn(
                      "flex flex-col",
                      isOwn ? "items-end" : "items-start",
                    )}
                  >
                    {senderName ? (
                      <span className="mb-1 px-1 text-caption text-text-secondary">
                        {senderName}
                      </span>
                    ) : null}
                    {message.type === "booking_link" && message.booking ? (
                      <Link
                        href={`/dashboard/bookings/${message.booking.id}`}
                        className="flex w-full max-w-[320px] flex-col gap-2 rounded-[16px] border border-border-subtle bg-surface-card p-3.5"
                      >
                        <div className="flex items-center gap-2">
                          <Calendar className="size-4 text-brand-primary" />
                          <span className="text-body-sm font-semibold! text-text-primary">
                            {message.booking.service?.name ??
                              t("bookingRequest")}
                          </span>
                        </div>
                        <span className="text-body-sm text-text-secondary">
                          {formatDate(message.booking.date, locale)} ·{" "}
                          {message.booking.startTime}
                        </span>
                        <Badge
                          variant={
                            BOOKING_STATUS_VARIANT[message.booking.status]
                          }
                          className="w-fit"
                        >
                          {statusT(message.booking.status)}
                        </Badge>
                        <span className="text-body-sm font-semibold! text-brand-primary">
                          {t("viewBooking")}
                        </span>
                      </Link>
                    ) : message.type === "image" && message.mediaUrl ? (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(message.mediaUrl)}
                      >
                        <Image
                          src={message.mediaUrl}
                          alt=""
                          width={280}
                          height={280}
                          // A photo takes its height when it arrives, after
                          // the scroll to the newest message was done.
                          onLoad={() => {
                            if (nearBottomRef.current) scrollToNewest();
                          }}
                          className="max-w-[280px] rounded-[16px] object-cover"
                        />
                      </button>
                    ) : (
                      <div
                        className={cn(
                          // A pasted link has no spaces to wrap at; without
                          // anywhere-wrapping it was cut off at the bubble's edge.
                          "max-w-[70%] px-4 py-2.5 text-body-md whitespace-pre-wrap [overflow-wrap:anywhere]",
                          isOwn
                            ? "rounded-[16px_16px_4px_16px] bg-brand-primary text-text-on-brand"
                            : "rounded-[16px_16px_16px_4px] border border-border-subtle bg-surface-card text-text-primary",
                        )}
                      >
                        {message.content}
                      </div>
                    )}

                    <div className="mt-1 flex items-center gap-1 text-caption text-text-tertiary">
                      <span>{formatTime(date, locale)}</span>
                      {isOwn && message.receiverId ? (
                        message.readAt ? (
                          <CheckCheck className="size-3.5 text-gold-400" />
                        ) : (
                          <Check className="size-3.5" />
                        )
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {conversation.readOnlyReason ? (
        <p className="border-t border-border-subtle p-4 text-body-sm text-text-secondary">
          {conversation.readOnlyReason === "customer_to_customer"
            ? t("readOnlyCustomer")
            : t("readOnlyUnavailable")}
        </p>
      ) : null}

      {sendError && !blockedByMe ? (
        <p
          role="alert"
          className="border-t border-border-subtle bg-danger-bg px-4 py-2 text-body-sm text-danger"
        >
          {sendError}
        </p>
      ) : null}

      {blockedByMe ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle p-4">
          <p className="text-body-sm text-text-secondary">
            {t("blockedNotice")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={blockBusy}
            onClick={() => void setBlock(false)}
          >
            {t("unblock")}
          </Button>
        </div>
      ) : null}

      <div
        className={cn(
          "flex items-end gap-2 border-t border-border-subtle p-4",
          (blockedByMe || conversation.readOnlyReason) && "hidden",
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onFileSelected}
        />
        <Button
          variant="ghost"
          size="icon"
          disabled={uploading}
          aria-label={t("attachImage")}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ImagePlus className="size-4" />
          )}
        </Button>
        <textarea
          ref={textareaRef}
          rows={1}
          value={draft}
          maxLength={2000}
          onChange={(e) => {
            setDraft(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
          }}
          onKeyDown={onKeyDown}
          placeholder={t("writeMessage")}
          // A placeholder is not a name: a screen reader announced this box
          // as an unlabelled edit field.
          aria-label={t("writeMessage")}
          className="max-h-[120px] min-h-10 flex-1 resize-none rounded-[var(--fg-radius-md)] border border-border-default bg-bg-surface px-3.5 py-2.5 text-body-md text-text-primary outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-gold-500/20"
        />
        <Button
          variant="accent"
          size="icon"
          className="rounded-full"
          disabled={!draft.trim() || sending}
          aria-label={t("sendMessage")}
          onClick={() => onSend()}
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </div>

      {lightboxUrl ? (
        <MediaLightbox
          items={[{ url: lightboxUrl }]}
          index={0}
          onClose={() => setLightboxUrl(null)}
          onIndexChange={() => {}}
        />
      ) : null}
    </div>
  );
}
