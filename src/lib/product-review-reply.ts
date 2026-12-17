/**
 * The shop's reply to a Chợ F product review — the same rules a provider's
 * reply to a booking review follows (services/reviews.ts): one reply per
 * review, at most 500 characters, editable for 24 hours after it is first
 * posted. Kept free of server imports so the product page's reply button can
 * decide whether to offer "Sửa trả lời" with the rule the API enforces.
 */
export const PRODUCT_REVIEW_REPLY_MAX_LENGTH = 500;
export const PRODUCT_REVIEW_REPLY_EDIT_WINDOW_HOURS = 24;

/** Whether a reply first posted at `respondedAt` may still be edited. */
export function isReplyEditable(
  respondedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!respondedAt) return false;
  const posted = new Date(respondedAt).getTime();
  if (Number.isNaN(posted)) return false;
  const hours = (now.getTime() - posted) / 3_600_000;
  return hours <= PRODUCT_REVIEW_REPLY_EDIT_WINDOW_HOURS;
}
