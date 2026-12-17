"use client";

import type {
  ProfileCategory,
  RequestOfferStatus,
  Role,
  ServiceRequestStatus,
} from "@prisma/client";
import {
  ArrowLeft,
  CalendarDays,
  Loader2,
  LockKeyhole,
  MapPin,
  WalletCards,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";

import { ReferenceMediaGallery } from "@/components/media/reference-media-gallery";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateField } from "@/components/ui/date-field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { offerDisplayStatus } from "@/lib/request-offer-status";
import { formatBudgetRange } from "@/lib/utils";

interface OfferView {
  id: string;
  status: RequestOfferStatus;
  message: string | null;
  proposedPrice: number;
  proposedDate: string | null;
}

interface RequestView {
  id: string;
  code: string;
  title: string;
  description: string | null;
  categories: ProfileCategory[];
  shootDate: string | null;
  isDateFlexible: boolean;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  province: string;
  ward: string | null;
  areaNote: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  references: { mediaUrl: string }[];
  customerName: string;
  status: ServiceRequestStatus;
}

export function OpportunityDetail({
  backLabel,
  role,
  request,
  myOffer,
}: {
  backLabel: string;
  role: Role;
  request: RequestView;
  myOffer: OfferView | null;
}) {
  const t = useTranslations("dashboardCore.opportunities.detail");
  const locale = useLocale();
  const categoryT = useTranslations("profileCategory");

  const [offer, setOffer] = useState(myOffer);
  const [message, setMessage] = useState(myOffer?.message ?? "");
  const [proposedPrice, setProposedPrice] = useState(
    myOffer?.proposedPrice?.toString() ?? "",
  );
  const [proposedDate, setProposedDate] = useState(
    myOffer?.proposedDate?.slice(0, 10) ?? "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A withdrawn offer can be sent again (the server reopens the same row);
  // only an accepted or declined one is final.
  // …and nothing can be sent to a request that has closed. The form used
  // to stay open on a cancelled or expired request for anyone whose offer
  // was withdrawn, and only the server said no.
  const isOpen = request.status === "OPEN" || request.status === "HAS_OFFERS";
  const isPending = offer?.status === "PENDING";
  const isEditable =
    isOpen && (!offer || isPending || offer.status === "WITHDRAWN");
  const shownStatus = offer
    ? offerDisplayStatus(offer.status, request.status)
    : null;
  const closedNote =
    request.status === "CANCELLED" ||
    request.status === "EXPIRED" ||
    request.status === "FULFILLED"
      ? t(`closed.${request.status}`)
      : null;

  const submitOffer = async () => {
    setError(null);
    setIsSubmitting(true);
    const payload = {
      role,
      message: message || undefined,
      proposedPrice: Number(proposedPrice),
      proposedDate: request.isDateFlexible
        ? proposedDate || undefined
        : undefined,
    };
    const res = isPending
      ? await fetch(`/api/offers/${offer.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      : await fetch(`/api/opportunities/${request.id}/offers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
    const body = await res.json();
    setIsSubmitting(false);

    if (!res.ok) {
      setError(body.message ?? t("genericError"));
      return;
    }

    setOffer(body.data);
    toast.add({ title: t("offerSentToast"), type: "success" });
  };

  const withdraw = async () => {
    if (!offer) return;
    if (!window.confirm(t("withdrawConfirm"))) return;
    setIsWithdrawing(true);
    const res = await fetch(`/api/offers/${offer.id}`, { method: "DELETE" });
    setIsWithdrawing(false);
    if (res.ok) {
      setOffer((prev) => (prev ? { ...prev, status: "WITHDRAWN" } : prev));
      toast.add({ title: t("withdrawnToast"), type: "success" });
    }
  };

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5">
      <Link
        href={`/dashboard/opportunities?role=${role}`}
        className="flex w-fit items-center gap-1.5 text-body-sm font-semibold! text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft className="size-4" />
        {backLabel}
      </Link>

      <Card className="flex flex-col gap-4 border border-border-subtle">
        <div>
          <p className="text-heading-md text-text-primary">{request.title}</p>
          <p className="text-body-sm text-text-tertiary">
            {request.code} · {t("postedBy", { name: request.customerName })}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {request.categories.map((c) => (
            <Badge key={c} variant="neutral">
              {categoryT(c)}
            </Badge>
          ))}
        </div>

        {request.description ? (
          <p className="text-body-sm text-text-secondary">
            {request.description}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 text-body-sm sm:grid-cols-3">
          <div className="flex gap-2.5 rounded-[var(--fg-radius-md)] bg-bg-sunken p-3.5">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-text-secondary" />
            <div className="min-w-0">
              <span className="text-text-tertiary">{t("whenLabel")}</span>
              <p className="font-semibold text-text-primary">
                {request.isDateFlexible
                  ? request.dateRangeStart || request.dateRangeEnd
                    ? t("flexibleRange", {
                        start: request.dateRangeStart
                          ? formatDate(request.dateRangeStart, locale)
                          : "—",
                        end: request.dateRangeEnd
                          ? formatDate(request.dateRangeEnd, locale)
                          : "—",
                      })
                    : t("flexibleNoRange")
                  : request.shootDate
                    ? formatDate(request.shootDate, locale)
                    : "—"}
              </p>
            </div>
          </div>
          <div className="flex gap-2.5 rounded-[var(--fg-radius-md)] bg-info-bg p-3.5">
            <MapPin className="mt-0.5 size-4 shrink-0 text-info" />
            <div className="min-w-0">
              <span className="text-info">{t("whereLabel")}</span>
              <p className="font-semibold text-text-primary">
                {request.ward ? `${request.ward}, ` : ""}
                {request.province}
                {request.areaNote ? ` — ${request.areaNote}` : ""}
              </p>
            </div>
          </div>
          <div className="flex gap-2.5 rounded-[var(--fg-radius-md)] bg-gold-100 p-3.5 text-gold-800">
            <WalletCards className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <span>{t("budgetLabel")}</span>
              <p className="font-bold!">
                {formatBudgetRange(request.budgetMin, request.budgetMax) ??
                  t("budgetNotSet")}
              </p>
            </div>
          </div>
        </div>

        <ReferenceMediaGallery
          urls={request.references.map((ref) => ref.mediaUrl)}
        />

        <div className="flex items-start gap-2 rounded-[var(--fg-radius-md)] bg-bg-sunken p-3 text-body-sm text-text-secondary">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-text-tertiary" />
          <p>{t("addressHiddenNote")}</p>
        </div>
      </Card>

      <Card className="flex flex-col gap-3.5 border border-border-subtle">
        <p className="text-body-md font-semibold! text-text-primary">
          {offer ? t("yourOfferTitle") : t("sendOfferTitle")}
        </p>

        {closedNote && offer?.status !== "ACCEPTED" ? (
          <p className="rounded-[var(--fg-radius-md)] bg-bg-sunken p-3 text-body-sm text-text-secondary">
            {closedNote}
          </p>
        ) : null}

        {offer && shownStatus && shownStatus !== "PENDING" ? (
          <Badge
            variant={
              shownStatus === "ACCEPTED"
                ? "success"
                : shownStatus === "DECLINED"
                  ? "destructive"
                  : "neutral"
            }
            className="w-fit"
          >
            {t(`offerStatus.${shownStatus}`)}
          </Badge>
        ) : null}

        <CurrencyInput
          label={t("proposedPriceLabel")}
          value={proposedPrice}
          disabled={!isEditable}
          onChange={setProposedPrice}
        />
        {request.isDateFlexible ? (
          <DateField
            label={t("proposedDateLabel")}
            value={proposedDate}
            disabled={!isEditable}
            onChange={setProposedDate}
          />
        ) : null}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="opportunity-detail-field-1"
            className="text-body-sm font-semibold! text-text-primary"
          >
            {t("messageLabel")}
          </label>
          <Textarea
            id="opportunity-detail-field-1"
            rows={3}
            value={message}
            maxLength={1000}
            disabled={!isEditable}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>

        {error ? <p className="text-body-sm text-danger">{error}</p> : null}

        {isEditable ? (
          <div className="flex items-center gap-2">
            <Button
              variant="accent"
              disabled={isSubmitting || !proposedPrice}
              onClick={submitOffer}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {isPending ? t("updateOffer") : t("sendOffer")}
            </Button>
            {isPending ? (
              <Button
                variant="ghost"
                className="text-danger"
                disabled={isWithdrawing}
                onClick={withdraw}
              >
                {isWithdrawing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {t("withdraw")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
