"use client";

import { MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";

import { usePolling } from "@/hooks/use-polling";
import { ChatPanel } from "@/components/messaging/chat-panel";
import {
  ConversationList,
  type ConversationSummary,
} from "@/components/messaging/conversation-list";
import { MessagesSkeleton } from "@/components/messaging/messages-skeleton";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MessagesClient({
  initialConversations,
}: {
  initialConversations: ConversationSummary[];
}) {
  const t = useTranslations("dashboardCore.messages");
  const locale = useLocale();
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Why "Nhắn tin" could not open a conversation (e.g. the account is
  // suspended, or both are customer accounts). It used to fail silently.
  const [startError, setStartError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const productId = searchParams.get("product");
  const productName = searchParams.get("productName");
  // An outfit has no page of its own. The draft used to link to the shop's
  // profile instead — sent to that same shop, a link to its own page, and a
  // relative one the chat doesn't make clickable. What the shop actually
  // needs first is the date, since dates, price and deposit are agreed here
  // (project owner, 22/09/2026), so the draft asks for it.
  const costumeId = searchParams.get("costume");
  const costumeName = searchParams.get("costumeName");
  const costumeInfo = (searchParams.get("costumeInfo") ?? "").slice(0, 160);
  // Chợ F's rental calculator (wave 2) sends the chosen pickup day and
  // length, so the draft already says what the customer wants.
  const rentFrom = searchParams.get("rentFrom");
  const rentDays = Number(searchParams.get("rentDays")) || 0;
  // "Bảng ý tưởng": the customer pinned some of this artist's photos and
  // is sending them as the brief. The draft names how many and from which
  // albums; the customer still presses send.
  const boardCount = Math.min(
    Math.max(0, Number(searchParams.get("board")) || 0),
    200,
  );
  const boardAlbums = (searchParams.get("boardAlbums") ?? "").slice(0, 300);
  // The provider's link page (/p/<username>): "Nhắn tin tư vấn" opens the
  // chat with a first question already written, naming the package and the
  // day the customer was looking at there, if any.
  const consult = searchParams.get("consult") === "1";
  const consultPackage = (searchParams.get("pkg") ?? "").slice(0, 120);
  const consultDayRaw = searchParams.get("day") ?? "";
  const consultDay = /^\d{4}-\d{2}-\d{2}$/.test(consultDayRaw)
    ? formatDate(`${consultDayRaw}T00:00:00+07:00`, locale)
    : "";
  const rentalDraft = productId
    ? rentFrom && rentDays > 0
      ? t("rentalDraftDates", {
          product: productName || productId,
          from: rentFrom,
          days: rentDays,
          url: `/shop/${productId}`,
        })
      : t("rentalDraft", {
          product: productName || productId,
          url: `/shop/${productId}`,
        })
    : costumeId
      ? rentFrom && rentDays > 0
        ? t("costumeDraftDates", {
            costume: costumeName || costumeId,
            info: costumeInfo ? "yes" : "no",
            detail: costumeInfo,
            from: rentFrom,
            days: rentDays,
          })
        : t("costumeDraft", {
            costume: costumeName || costumeId,
            info: costumeInfo ? "yes" : "no",
            detail: costumeInfo,
          })
      : boardCount > 0
        ? boardAlbums
          ? t("boardDraftAlbums", { count: boardCount, albums: boardAlbums })
          : t("boardDraft", { count: boardCount })
        : consult
          ? consultPackage && consultDay
            ? t("consultDraftPackageDay", {
                pkg: consultPackage,
                day: consultDay,
              })
            : consultPackage
              ? t("consultDraftPackage", { pkg: consultPackage })
              : consultDay
                ? t("consultDraftDay", { day: consultDay })
                : t("consultDraft")
          : undefined;

  const loadConversations = () => {
    fetch("/api/conversations")
      .then((res) => res.json())
      .then((body) => {
        startTransition(() => {
          setConversations(body.data ?? []);
        });
      });
  };

  // The first page already arrived via SSR (see page.tsx). usePolling would
  // normally fetch immediately on mount, which here would just re-fetch what
  // the server already sent — `skipInitialRun` keeps that saved round trip
  // while still pausing on hidden tabs and catching up on resume.
  usePolling(loadConversations, { intervalMs: 15_000, skipInitialRun: true });

  useEffect(() => {
    const to = searchParams.get("to");
    const c = searchParams.get("c");

    if (to && !startedRef.current) {
      startedRef.current = true;
      fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: to }),
      })
        .then((res) => res.json())
        .then((body) => {
          if (!body.data?.id) {
            setStartError(body.message ?? t("startFailed"));
            return;
          }
          if (body.data?.id) {
            setSelectedId(body.data.id);
            const nextParams = new URLSearchParams({ c: body.data.id });
            if (productId) nextParams.set("product", productId);
            if (productName) nextParams.set("productName", productName);
            if (rentFrom) nextParams.set("rentFrom", rentFrom);
            if (rentDays > 0) nextParams.set("rentDays", String(rentDays));
            if (costumeId) nextParams.set("costume", costumeId);
            if (costumeName) nextParams.set("costumeName", costumeName);
            if (costumeInfo) nextParams.set("costumeInfo", costumeInfo);
            if (boardCount > 0) nextParams.set("board", String(boardCount));
            if (boardAlbums) nextParams.set("boardAlbums", boardAlbums);
            if (consult) nextParams.set("consult", "1");
            if (consultPackage) nextParams.set("pkg", consultPackage);
            if (consultDayRaw) nextParams.set("day", consultDayRaw);
            router.replace(`/dashboard/messages?${nextParams.toString()}`);
            loadConversations();
          }
        })
        .catch(() => setStartError(t("startFailed")));
      return;
    }

    // The address says which conversation is open, and also that none is:
    // with only "if (c)" here, pressing "Tin nhắn" in the menu while a chat
    // was open changed the address to the list and left the chat on screen
    // (on a phone, where the chat covers the list, the tab did nothing).
    // While ?to= is being turned into a conversation there is no ?c= yet,
    // so that case is left alone.
    if (!to) startTransition(() => setSelectedId(c));
    // Only searchParams is a real trigger here (startedRef guards the `to`
    // branch from firing twice) — router and loadConversations are stable/
    // re-created every render but including them wouldn't change when this
    // actually re-runs, only cause needless extra runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const selectedConversation = conversations.find((c) => c.id === selectedId);

  const onSelect = (id: string) => {
    setSelectedId(id);
    router.replace(`/dashboard/messages?c=${id}`);
  };

  const onBack = () => {
    setSelectedId(null);
    router.replace("/dashboard/messages");
  };

  // QA: this used to just return null here — SessionProvider isn't
  // seeded with an SSR session (see auth-provider.tsx), so useSession()
  // genuinely fetches client-side even after the server-rendered page
  // (with its real initialConversations) has already mounted, producing
  // a second blank flash right after loading.tsx's skeleton resolved.
  // Same skeleton shape covers this shorter second window too.
  if (!session?.user) {
    return (
      <>
        <h1 className="sr-only">{t("pageTitle")}</h1>
        <MessagesSkeleton />
      </>
    );
  }

  return (
    <>
      {/* QA: this page had no <h1> anywhere — a chat-style layout (list +
          panel) genuinely doesn't need a big visible page title the way
          other dashboard pages do, but a screen reader still needs one. */}
      <h1 className="sr-only">{t("pageTitle")}</h1>
      {/* 176px below lg: the 72px nav, main's 24px top padding and the 56px
          mobile sidebar toggle sit above this panel, plus a 24px gap. At
          140px the composer ended ~12px under the fold on every phone and
          the whole page had to scroll to type. */}
      <div className="grid h-[calc(100dvh-136px-var(--fg-bottom-bar,0px))] min-h-[420px] grid-cols-1 overflow-hidden rounded-[var(--fg-radius-lg)] border border-border-subtle bg-surface-card lg:h-[calc(100dvh-180px)] lg:grid-cols-[340px_1fr]">
        <div
          className={cn(
            "h-full min-h-0",
            selectedId ? "hidden lg:block" : "block",
          )}
        >
          <ConversationList
            conversations={conversations}
            selectedId={selectedId}
            currentUserId={session.user.id}
            onSelect={onSelect}
          />
        </div>

        <div
          className={cn(
            "h-full min-h-0",
            selectedId ? "block" : "hidden lg:block",
          )}
        >
          {selectedConversation ? (
            <ChatPanel
              key={`${selectedConversation.id}:${productId ?? costumeId ?? ""}`}
              conversation={selectedConversation}
              currentUserId={session.user.id}
              initialDraft={rentalDraft}
              onBack={onBack}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <MessageCircle className="size-16 text-text-tertiary" />
              {startError ? (
                <p
                  role="alert"
                  className="max-w-sm px-6 text-body-md text-text-secondary"
                >
                  {startError}
                </p>
              ) : null}
              <p className="text-body-lg font-semibold! text-text-primary">
                {t("selectConversation")}
              </p>
              <p className="text-body-md text-text-secondary">
                {t("selectConversationHint")}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
