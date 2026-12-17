"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { isReplyEditable } from "@/lib/product-review-reply";

// Only the listing's own seller ever opens it, so it is not part of what
// every visitor downloads.
const RespondReviewModal = dynamic(() =>
  import("@/components/modals/respond-review-modal").then(
    (m) => m.RespondReviewModal,
  ),
);

interface ProductReviewReplyProps {
  reviewId: string;
  reviewerName: string;
  rating: number;
  content: string | null;
  response: string | null;
  /** ISO string — when the reply was first posted. */
  respondedAt: string | null;
}

/**
 * The seller's "Trả lời" / "Sửa trả lời" under one review on their own
 * listing. Rendered by the product page only for the listing's owner; the
 * API checks ownership again. Same modal, limits and 24-hour edit window as
 * a provider's reply to a booking review.
 */
export function ProductReviewReply({
  reviewId,
  reviewerName,
  rating,
  content,
  response,
  respondedAt,
}: ProductReviewReplyProps) {
  const t = useTranslations("publicPages.productDetail");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const canEdit = Boolean(response) && isReplyEditable(respondedAt);
  if (response && !canEdit) return null;

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="w-fit"
        onClick={() => setOpen(true)}
      >
        {response ? t("editReply") : t("replyToReview")}
      </Button>
      {open ? (
        <RespondReviewModal
          open={open}
          onOpenChange={setOpen}
          reviewId={reviewId}
          reviewerName={reviewerName}
          rating={rating}
          content={content}
          existingResponse={response}
          endpoint={`/api/product-reviews/${reviewId}/respond`}
          onSuccess={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
