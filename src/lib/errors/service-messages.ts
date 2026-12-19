/**
 * The review, messaging, post, product-review, stock-alert and verification
 * services throw errors with an English message (useful in logs). Their
 * routes used to send that message to the screen verbatim — "You can only
 * review a completed booking", "You can't message yourself" in a Vietnamese
 * app. Each maps to a key under apiMessages.serviceErrors; the unit test
 * fails if one of those services throws a message with no entry here.
 */
export const SERVICE_ERROR_KEYS: Record<string, string> = {
  // services/reviews.ts
  "You've already reviewed this booking": "alreadyReviewed",
  "You can only review a completed booking": "reviewNotCompleted",
  "The review window for this booking has closed": "reviewWindowClosed",
  "Booking not found": "bookingNotFound",
  "Review not found": "reviewNotFound",
  "Reviews can only be edited within 7 days of posting": "reviewEditWindow",
  "This review already has a response — use edit instead": "alreadyResponded",
  "No response to edit yet": "noResponseYet",
  "Responses can only be edited within 24 hours": "responseEditWindow",
  // services/messaging.ts
  "You can't message yourself": "messageSelf",
  "User not found": "userNotFound",
  "You can't message this user": "cannotMessageUser",
  "You are not part of this conversation": "notInConversation",
  "Conversation not found": "conversationNotFound",
  "Conversation has no other participant": "conversationEmpty",
  "Booking link is missing a booking": "bookingLinkMissing",
  "Booking is not part of this conversation": "bookingNotInConversation",
  "Uploaded media could not be verified": "mediaUnverified",
  "You can't block yourself": "blockSelf",
  "This account can no longer receive messages": "recipientUnavailable",
  "Customers can't message each other one to one": "customerToCustomer",
  // services/booking-group-chat.ts
  "This booking has no group chat yet": "groupNotAvailable",
  "This is not a group conversation": "notAGroup",
  "Only the customer and the provider can add members": "groupAddNotAllowed",
  "No account that can be added has this email": "groupAddNotFound",
  "This person is already in the group": "groupAlreadyMember",
  "This person can't be added to the group": "groupAddBlocked",
  "The group is full": "groupFull",
  "You can only add providers you have an accepted booking with":
    "groupNotBooked",
  "You can't remove this member": "groupRemoveNotAllowed",
  "The customer and the provider can't leave the group": "groupCannotLeave",
  "Crew stay in the group while their booking is active": "groupCrewActive",
  "This person is not in the group": "groupMemberNotFound",
  // services/posts.ts
  "You have posted a lot in the last hour — try again later": "postRateLimit",
  "You have commented a lot in the last hour — try again later":
    "commentRateLimit",
  "A post needs a caption or a photo": "postEmpty",
  "Post not found": "postNotFound",
  "Comment not found": "commentNotFound",
  "Not your comment": "notYourComment",
  "Not your post": "notYourPost",
  "Manage this post from its original item": "postManagedElsewhere",
  // services/product-reviews.ts
  "Order not found": "orderNotFound",
  "This is not your order": "notYourOrder",
  "That item is not in this order": "itemNotInOrder",
  "You can review a rental once it has been returned": "rentalNotReturned",
  "You can review an item once it has been delivered": "itemNotDelivered",
  "You already reviewed this item": "itemAlreadyReviewed",
  // services/stock-alerts.ts
  "Product not found": "productNotFound",
  "You can't follow your own listing": "ownListing",
  // services/verification.ts
  "You don't hold this role": "roleNotHeld",
  "This role is already verified or under review": "alreadyVerified",
  "Uploaded documents could not be verified": "documentsUnverified",
};

export function serviceErrorKey(message: string): string | null {
  return SERVICE_ERROR_KEYS[message] ?? null;
}
