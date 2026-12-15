import { requireAdmin } from "@/lib/admin";
import type {
  Prisma,
  ProfileCategory,
  Role,
  ServiceRequestStatus,
} from "@prisma/client";

import { getTranslations } from "next-intl/server";

import { appUrl } from "@/lib/app-url";
import { PUBLIC_PAGE_PROFILES } from "@/lib/public-page";
import { verifyReferenceMediaUpload } from "@/lib/media/cloudinary";
import { features } from "@/lib/features";
import { mediaKindFromUrl } from "@/lib/media/kind";
import { db } from "@/lib/db";
import { LOCKED_TRANSACTION, lockInTransaction } from "@/lib/db-lock";
import {
  requestApprovedEmailHtml,
  requestNoOffersEmailHtml,
  requestRejectedEmailHtml,
} from "@/lib/email";
import { resolvePartyName } from "@/lib/party-name";
import { requestDateProblem } from "@/lib/validations/service-request";
import { notify, notifyCritical } from "@/services/notification";
import { notifyMatchingProviders } from "@/services/request-offers";

// Prompt G7 — reverse marketplace. Simplified from the source prompt's
// literal schema per the project owner's explicit decision: one role per
// request, one accepted offer — see prisma/schema.prisma's comment on the
// SERVICE REQUESTS section for the full rationale.
export const REQUEST_TTL_DAYS = 7;
const MAX_OPEN_REQUESTS_PER_CUSTOMER = 3;
const NO_OFFERS_NUDGE_HOURS = 48;
const OPEN_STATUSES: ServiceRequestStatus[] = ["OPEN", "HAS_OFFERS"];
const ACTIVE_REQUEST_STATUSES: ServiceRequestStatus[] = [
  "PENDING_REVIEW",
  ...OPEN_STATUSES,
];

export class ServiceRequestError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404,
  ) {
    super(message);
    this.name = "ServiceRequestError";
  }
}

class ServiceRequestNotFoundError extends ServiceRequestError {
  constructor() {
    super("Service request not found", 404);
  }
}

class ServiceRequestNotOwnedError extends ServiceRequestError {
  constructor() {
    super("You don't own this request", 403);
  }
}

export class ServiceRequestReviewError extends Error {
  constructor(
    message: "not_found" | "already_reviewed",
    public status: 404 | 409,
  ) {
    super(message);
    this.name = "ServiceRequestReviewError";
  }
}

// Callers hold the "service-request-code" lock (see createServiceRequest),
// so the count read here cannot be someone else's count too. It used to be
// "best effort, the caller retries on a collision" — and no caller did: two
// customers posting in the same second were both handed the same number,
// and the second one got a server error.
async function generateRequestCode(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 5; attempt++) {
    const count = await tx.serviceRequest.count({
      where: { code: { startsWith: `YC-${year}-` } },
    });
    const code = `YC-${year}-${String(count + 1 + attempt).padStart(5, "0")}`;
    const existing = await tx.serviceRequest.findUnique({ where: { code } });
    if (!existing) return code;
  }
  // Astronomically unlikely at this app's scale, but never loop forever.
  return `YC-${year}-${Date.now()}`;
}

async function assertUnderOpenRequestCap(
  client: Prisma.TransactionClient | typeof db,
  customerId: string,
) {
  const openCount = await client.serviceRequest.count({
    where: {
      customerId,
      status: { in: ACTIVE_REQUEST_STATUSES },
      isDraft: false,
    },
  });
  if (openCount >= MAX_OPEN_REQUESTS_PER_CUSTOMER) {
    throw new ServiceRequestError(
      `You already have ${MAX_OPEN_REQUESTS_PER_CUSTOMER} open requests — wait for one to resolve before posting another`,
      400,
    );
  }
}

export interface CreateServiceRequestInput {
  title: string;
  description?: string;
  role: Role;
  categories: ProfileCategory[];
  shootDate?: string;
  isDateFlexible: boolean;
  dateRangeStart?: string;
  dateRangeEnd?: string;
  provinceId: string;
  wardId?: string | null;
  areaNote?: string;
  detailedAddress?: string;
  budgetMin?: number;
  budgetMax?: number;
  references?: { mediaUrl: string; publicId: string }[];
  isDraft: boolean;
}

export async function createServiceRequest(
  customerId: string,
  input: CreateServiceRequestInput,
) {
  // Ràng buộc #2 (chống yêu cầu ảo) — chỉ tài khoản đã xác thực số điện
  // thoại mới đăng được yêu cầu. Drafts are exempt (nothing is visible to
  // providers yet), only publishing is gated.
  if (!input.isDraft) {
    if (features.phoneVerificationRequired) {
      const customer = await db.user.findUnique({
        where: { id: customerId },
        select: { phoneVerified: true },
      });
      if (!customer?.phoneVerified) {
        throw new ServiceRequestError(
          "Verify your phone number before posting a request",
          403,
        );
      }
    }

    await assertUnderOpenRequestCap(db, customerId);
  }

  for (const reference of input.references ?? []) {
    await verifyReferenceMediaUpload({
      publicId: reference.publicId,
      url: reference.mediaUrl,
      userId: customerId,
      type: mediaKindFromUrl(reference.mediaUrl),
      purpose: "request",
    });
  }

  const expiresAt = new Date(
    Date.now() + REQUEST_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  const request = await db.$transaction(async (tx) => {
    // The cap once more, behind a per-customer lock: checked only before
    // the insert, a burst of requests all read "under the cap" together.
    if (!input.isDraft) {
      await lockInTransaction(tx, `request-cap:${customerId}`);
      await assertUnderOpenRequestCap(tx, customerId);
    }
    await lockInTransaction(tx, "service-request-code");
    const code = await generateRequestCode(tx);
    return tx.serviceRequest.create({
      data: {
        code,
        customerId,
        title: input.title,
        description: input.description,
        role: input.role,
        categories: input.categories,
        shootDate: input.shootDate ? new Date(input.shootDate) : undefined,
        isDateFlexible: input.isDateFlexible,
        dateRangeStart: input.dateRangeStart
          ? new Date(input.dateRangeStart)
          : undefined,
        dateRangeEnd: input.dateRangeEnd
          ? new Date(input.dateRangeEnd)
          : undefined,
        provinceId: input.provinceId,
        wardId: input.wardId,
        areaNote: input.areaNote,
        detailedAddress: input.detailedAddress,
        budgetMin: input.budgetMin,
        budgetMax: input.budgetMax,
        status: input.isDraft ? "OPEN" : "PENDING_REVIEW",
        isDraft: input.isDraft,
        expiresAt,
        references: input.references?.length
          ? {
              create: input.references.map((r) => ({
                mediaUrl: r.mediaUrl,
                publicId: r.publicId,
              })),
            }
          : undefined,
      },
      include: { references: true },
    });
  }, LOCKED_TRANSACTION);

  // A submitted request stays private until reviewServiceRequest approves
  // it. Matching providers are notified at approval time, never here.
  return request;
}

export async function updateDraftServiceRequest(
  requestId: string,
  customerId: string,
  input: Partial<CreateServiceRequestInput>,
) {
  const request = await db.serviceRequest.findUnique({
    where: { id: requestId },
  });
  if (!request) throw new ServiceRequestNotFoundError();
  if (request.customerId !== customerId)
    throw new ServiceRequestNotOwnedError();
  if (!request.isDraft) {
    throw new ServiceRequestError("This request has already been posted", 400);
  }

  return db.serviceRequest.update({
    where: { id: requestId },
    data: {
      title: input.title,
      description: input.description,
      role: input.role,
      categories: input.categories,
      shootDate: input.shootDate ? new Date(input.shootDate) : undefined,
      isDateFlexible: input.isDateFlexible,
      dateRangeStart: input.dateRangeStart
        ? new Date(input.dateRangeStart)
        : undefined,
      dateRangeEnd: input.dateRangeEnd
        ? new Date(input.dateRangeEnd)
        : undefined,
      provinceId: input.provinceId,
      wardId: input.wardId,
      areaNote: input.areaNote,
      detailedAddress: input.detailedAddress,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
    },
  });
}

// Publishing a draft goes through the same phone/limit checks as a fresh
// post — re-running createServiceRequest's checks here rather than
// duplicating them would mean creating a second row, so this is its own
// small function instead.
export async function publishDraftServiceRequest(
  requestId: string,
  customerId: string,
) {
  const request = await db.serviceRequest.findUnique({
    where: { id: requestId },
  });
  if (!request) throw new ServiceRequestNotFoundError();
  if (request.customerId !== customerId)
    throw new ServiceRequestNotOwnedError();
  if (!request.isDraft) {
    throw new ServiceRequestError("This request has already been posted", 400);
  }

  // Defense-in-depth, not the primary gate — createServiceRequestSchema/
  // updateDraftServiceRequestSchema's refine()s already block saving an
  // inconsistent budget or date range on every create/PATCH. This is the
  // one code path that flips isDraft without going through either schema
  // (no request body at all), so a request from before that fix shipped,
  // or any other future caller of this function, still can't go live
  // showing a provider a nonsensical "5.000.000 – 2.000.000" range.
  if (
    request.budgetMin !== null &&
    request.budgetMax !== null &&
    request.budgetMin > request.budgetMax
  ) {
    throw new ServiceRequestError(
      "Budget minimum can't be greater than the maximum",
      400,
    );
  }
  if (
    request.dateRangeStart &&
    request.dateRangeEnd &&
    request.dateRangeStart > request.dateRangeEnd
  ) {
    throw new ServiceRequestError(
      "Date range start can't be after the end",
      400,
    );
  }

  // Same reason as the two checks above: this path has no request body, so
  // the schema's "pick a date" and "not in the past" rules never ran. A
  // draft saved without a date could be published as it was and reached
  // providers reading "Thời gian: Chưa điền".
  const dateProblem = requestDateProblem({
    shootDate: request.shootDate?.toISOString().slice(0, 10),
    isDateFlexible: request.isDateFlexible,
    dateRangeEnd: request.dateRangeEnd?.toISOString().slice(0, 10),
  });
  if (dateProblem === "missing") {
    throw new ServiceRequestError(
      "Choose a shoot date, or mark the date as flexible",
      400,
    );
  }
  if (dateProblem === "past") {
    throw new ServiceRequestError("The shoot date has already passed", 400);
  }

  if (features.phoneVerificationRequired) {
    const customer = await db.user.findUnique({
      where: { id: customerId },
      select: { phoneVerified: true },
    });
    if (!customer?.phoneVerified) {
      throw new ServiceRequestError(
        "Verify your phone number before posting a request",
        403,
      );
    }
  }

  // Same cap, same lock as createServiceRequest: publishing several drafts
  // at once is the other way past it.
  const published = await db.$transaction(async (tx) => {
    await lockInTransaction(tx, `request-cap:${customerId}`);
    await assertUnderOpenRequestCap(tx, customerId);
    return tx.serviceRequest.update({
      where: { id: requestId },
      data: {
        isDraft: false,
        status: "PENDING_REVIEW",
        moderationReason: null,
        moderatedAt: null,
      },
      include: { references: true },
    });
  }, LOCKED_TRANSACTION);

  return published;
}

/**
 * Admin gate for public service requests. updateMany makes the transition
 * conditional, so two reviewers cannot both approve/reject the same row and
 * an approval notification is emitted at most once.
 */
export async function reviewServiceRequest({
  requestId,
  action,
  reason,
}: {
  requestId: string;
  action: "approve" | "reject";
  reason?: string;
}) {
  const exists = await db.serviceRequest.findUnique({
    where: { id: requestId },
    select: { id: true },
  });
  if (!exists) throw new ServiceRequestReviewError("not_found", 404);

  const moderatedAt = new Date();
  const reviewed = await db.$transaction(async (tx) => {
    const update = await tx.serviceRequest.updateMany({
      where: {
        id: requestId,
        isDraft: false,
        status: "PENDING_REVIEW",
      },
      data:
        action === "approve"
          ? {
              status: "OPEN",
              moderationReason: null,
              moderatedAt,
              expiresAt: new Date(
                moderatedAt.getTime() + REQUEST_TTL_DAYS * 24 * 60 * 60 * 1000,
              ),
            }
          : {
              status: "REJECTED",
              moderationReason: reason,
              moderatedAt,
            },
    });

    if (update.count !== 1) {
      throw new ServiceRequestReviewError("already_reviewed", 409);
    }

    const row = await tx.serviceRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: { references: true },
    });

    // Approval and its Community identity are atomic: an approved request
    // can never be left out of the feed by a partial serverless execution.
    if (action === "approve") {
      await tx.post.upsert({
        where: { serviceRequestId: row.id },
        create: {
          userId: row.customerId,
          kind: "SERVICE_REQUEST",
          serviceRequestId: row.id,
        },
        update: { deletedAt: null },
      });
    }

    return row;
  });

  if (action === "approve") {
    // Awaited so serverless cannot freeze before delivery. The broadcaster
    // reports failures but never rejects, so an already-approved request is
    // never presented to the admin as if the status change had failed.
    await notifyMatchingProviders(reviewed);
  }
  await notifyCustomerOfReview(reviewed, action, moderatedAt);

  return reviewed;
}

// Recipient-facing copy for events the recipient did not trigger (an admin's
// review, another party's cancellation, the expiry cron): always "vi", for
// the reason notifyMatchingProviders gives — the actor's locale must not
// decide the language somebody else reads.
function recipientTranslations() {
  return Promise.all([
    getTranslations({ locale: "vi", namespace: "libServices.email" }),
    getTranslations({ locale: "vi", namespace: "libServices.notifications" }),
  ]);
}

// Never rejects: the review is already committed, and an admin must not be
// shown "failed" for a decision that went through (a second click would get
// "already reviewed"). A failure is logged, as notifyMatchingProviders does.
async function notifyCustomerOfReview(
  request: {
    id: string;
    code: string;
    title: string;
    customerId: string;
    moderationReason: string | null;
  },
  action: "approve" | "reject",
  moderatedAt: Date,
) {
  try {
    const [emailT, nt] = await recipientTranslations();
    const labels = { title: request.title, code: request.code };
    const email = {
      t: emailT,
      requestTitle: request.title,
      requestCode: request.code,
      requestUrl: appUrl(`/dashboard/requests/${request.id}`),
    };
    // A request can be reviewed again after being reposted from a draft, so
    // each decision is its own event.
    const decision = String(moderatedAt.getTime());

    if (action === "approve") {
      await notifyCritical({
        userId: request.customerId,
        type: "REQUEST_APPROVED",
        title: nt("request.approved.title"),
        message: nt("request.approved.message", {
          ...labels,
          days: REQUEST_TTL_DAYS,
        }),
        data: { requestId: request.id },
        email: {
          subject: emailT("requestApproved.subject"),
          html: requestApprovedEmailHtml(email),
          dedupe: [request.id, "APPROVED", decision],
        },
      });
      return;
    }

    // The sentence supplies the full stop after the reason; a reviewer's
    // note usually ends with one too.
    const reason =
      request.moderationReason?.trim().replace(/[.!?…\s]+$/u, "") || undefined;
    await notifyCritical({
      userId: request.customerId,
      type: "REQUEST_REJECTED",
      title: nt("request.rejected.title"),
      message: reason
        ? nt("request.rejected.messageWithReason", { ...labels, reason })
        : nt("request.rejected.message", labels),
      data: { requestId: request.id },
      email: {
        subject: emailT("requestRejected.subject"),
        html: requestRejectedEmailHtml({ ...email, reason }),
        dedupe: [request.id, "REJECTED", decision],
      },
    });
  } catch (error) {
    console.error("[Service Request] Review notification failed", {
      requestId: request.id,
      action,
      error,
    });
  }
}

// A provider whose offer was still waiting when the request closed. The
// offer row becomes DECLINED either way (there is no "closed" offer state),
// which on its own reads as "the customer turned you down" — it was nothing
// of the kind, so say what did happen. In-app only.
async function notifyOfferersOfClosure(
  request: { id: string; code: string; title: string },
  providerIds: string[],
  reason: "cancelled" | "expired",
) {
  if (providerIds.length === 0) return;
  try {
    const [, nt] = await recipientTranslations();
    const key =
      reason === "cancelled"
        ? "request.closedCancelled"
        : "request.closedExpired";
    for (const userId of providerIds) {
      await notify({
        userId,
        type: "REQUEST_OFFER_DECLINED",
        title: nt(`${key}.title`),
        message: nt(`${key}.message`, {
          title: request.title,
          code: request.code,
        }),
        data: { requestId: request.id },
      });
    }
  } catch (error) {
    console.error("[Service Request] Closure notification failed", {
      requestId: request.id,
      reason,
      error,
    });
  }
}

export async function listCustomerRequests(customerId: string) {
  const requests = await db.serviceRequest.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    include: {
      province: { select: { name: true } },
      ward: { select: { name: true } },
      _count: { select: { offers: { where: { status: "PENDING" } } } },
    },
    // No pagination UI on /dashboard/requests yet — caps an otherwise-
    // unbounded fetch of a customer's full request history.
    take: 50,
  });
  return requests;
}

export async function getServiceRequestForCustomer(
  requestId: string,
  customerId: string,
) {
  const request = await db.serviceRequest.findUnique({
    where: { id: requestId },
    include: {
      province: { select: { name: true } },
      ward: { select: { name: true } },
      references: true,
      offers: {
        orderBy: { createdAt: "asc" },
        include: {
          provider: {
            select: {
              id: true,
              firstName: true,
              name: true,
              avatar: true,
              username: true,
              profiles: {
                where: { isPublished: true },
                select: { displayName: true, role: true },
              },
              // Not filtered by the request's own role here — the UI
              // matches request.role against this list itself, since a
              // provider can hold several roles and only one is relevant
              // to this particular offer.
              roles: { select: { role: true, verificationStatus: true } },
            },
          },
        },
      },
    },
  });
  if (!request) throw new ServiceRequestNotFoundError();
  if (request.customerId !== customerId)
    throw new ServiceRequestNotOwnedError();
  return request;
}

export async function cancelServiceRequest(
  requestId: string,
  customerId: string,
) {
  const request = await db.serviceRequest.findUnique({
    where: { id: requestId },
  });
  if (!request) throw new ServiceRequestNotFoundError();
  if (request.customerId !== customerId)
    throw new ServiceRequestNotOwnedError();
  if (!ACTIVE_REQUEST_STATUSES.includes(request.status)) {
    throw new ServiceRequestError("This request can't be cancelled", 400);
  }

  const waiting = await db.requestOffer.findMany({
    where: { requestId, status: "PENDING" },
    select: { providerId: true },
  });

  // Cancelled only if it is still open at this instant. The customer
  // choosing an offer in another tab takes the request first (acceptOffer);
  // an unconditional write here then answered "đã hủy", told the providers
  // the request was withdrawn, and was overwritten a moment later by the
  // acceptance — a cancelled request with a live booking.
  await db.$transaction(async (tx) => {
    const cancelled = await tx.serviceRequest.updateMany({
      where: { id: requestId, status: { in: ACTIVE_REQUEST_STATUSES } },
      data: { status: "CANCELLED" },
    });
    if (cancelled.count === 0) {
      throw new ServiceRequestError("This request can't be cancelled", 400);
    }
    await tx.requestOffer.updateMany({
      where: { requestId, status: "PENDING" },
      data: { status: "DECLINED" },
    });
  });

  await notifyOfferersOfClosure(
    request,
    waiting.map((offer) => offer.providerId),
    "cancelled",
  );
}

// Top-nav "Danh sách yêu cầu" — a system-wide, filterable browse of every
// open request, distinct from listOpportunitiesForProvider's strict
// auto-match feed (verified role + service area + same-day availability).
// Here the provider picks their own filters, so role/verification/profile
// pre-conditions are not enforced. A viewer's own requests remain visible
// for a complete system-wide list, but are marked so the UI routes them to
// customer management rather than the offer form.
export interface BrowsableRequestFilters {
  role?: Role;
  provinceId?: string;
  wardId?: string;
}

export async function listBrowsableRequests(
  filters: BrowsableRequestFilters,
  viewerId: string,
) {
  const requests = await db.serviceRequest.findMany({
    where: {
      isDraft: false,
      status: { in: OPEN_STATUSES },
      ...(filters.role ? { role: filters.role } : {}),
      ...(filters.provinceId ? { provinceId: filters.provinceId } : {}),
      ...(filters.wardId ? { wardId: filters.wardId } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      code: true,
      customerId: true,
      title: true,
      role: true,
      budgetMin: true,
      budgetMax: true,
      isDateFlexible: true,
      shootDate: true,
      createdAt: true,
      customer: {
        select: {
          firstName: true,
          name: true,
          username: true,
          profiles: {
            where: { isPublished: true },
            select: { displayName: true, role: true },
            orderBy: { role: "asc" },
          },
        },
      },
      province: { select: { name: true } },
      ward: { select: { name: true } },
      _count: { select: { offers: true } },
    },
    // No pagination UI on /requests (browse) yet — caps an otherwise-
    // unbounded fetch of every open request nationwide.
    take: 50,
  });

  return requests.map(({ customerId, customer, ...request }) => ({
    ...request,
    customerDisplayName: resolvePartyName(customer, ""),
    isOwner: customerId === viewerId,
  }));
}

// Admin queue combines requests awaiting a content decision with approved
// requests that still have no offers. OPEN (not HAS_OFFERS) already means
// zero offers because the first offer moves a request to HAS_OFFERS.
export async function listServiceRequestsForAdmin() {
  await requireAdmin();
  const include = {
    customer: {
      select: {
        firstName: true,
        name: true,
        email: true,
        username: true,
        profiles: {
          where: { isPublished: true },
          select: { displayName: true, role: true },
          orderBy: { role: "asc" as const },
        },
      },
    },
    province: { select: { name: true } },
    ward: { select: { name: true } },
    references: { select: { mediaUrl: true } },
  };

  // Keep the two limits independent. A large backlog of old, approved
  // requests must never consume the result cap and hide newer moderation
  // work from admins.
  const [pending, unclaimed] = await Promise.all([
    db.serviceRequest.findMany({
      where: { isDraft: false, status: "PENDING_REVIEW" },
      orderBy: { createdAt: "asc" },
      include,
      take: 100,
    }),
    db.serviceRequest.findMany({
      where: { isDraft: false, status: "OPEN" },
      orderBy: { createdAt: "asc" },
      include,
      take: 100,
    }),
  ]);

  return { pending, unclaimed };
}

// Called by /api/cron/expire-service-requests — never touches a FULFILLED
// or already-CANCELLED request, and only ever moves OPEN/HAS_OFFERS
// forward once past expiresAt. A FULFILLED request's Booking is
// completely untouched by this (it isn't even queried).
export async function expireOverdueRequests() {
  const overdue = await db.serviceRequest.findMany({
    where: {
      status: { in: OPEN_STATUSES },
      isDraft: false,
      expiresAt: { lt: new Date() },
    },
    select: {
      id: true,
      code: true,
      title: true,
      customerId: true,
      offers: { where: { status: "PENDING" }, select: { providerId: true } },
    },
  });
  if (overdue.length === 0) return { expired: 0 };

  // Conditional on the request still being open, so one the customer
  // cancelled (or whose offer they accepted) between the read above and
  // this write is left alone, and nobody is told it "expired".
  const ids = overdue.map((r) => r.id);
  await db.$transaction([
    db.requestOffer.updateMany({
      where: {
        requestId: { in: ids },
        status: "PENDING",
        request: { status: { in: OPEN_STATUSES } },
      },
      data: { status: "DECLINED" },
    }),
    db.serviceRequest.updateMany({
      where: { id: { in: ids }, status: { in: OPEN_STATUSES } },
      data: { status: "EXPIRED" },
    }),
  ]);

  const expired = await db.serviceRequest.findMany({
    where: { id: { in: ids }, status: "EXPIRED" },
    select: { id: true },
  });
  const expiredIds = new Set(expired.map((r) => r.id));

  try {
    const [, nt] = await recipientTranslations();
    for (const request of overdue) {
      if (!expiredIds.has(request.id)) continue;
      await notify({
        // Deterministic, so a retried or manually re-run cron cannot tell
        // the customer twice.
        notificationId: `request-expired-${request.id}`,
        userId: request.customerId,
        type: "REQUEST_EXPIRED",
        title: nt("request.expired.title"),
        message: nt("request.expired.message", {
          title: request.title,
          code: request.code,
        }),
        data: { requestId: request.id },
      });
      await notifyOfferersOfClosure(
        request,
        request.offers.map((offer) => offer.providerId),
        "expired",
      );
    }
  } catch (error) {
    console.error("[Service Request] Expiry notification failed", { error });
  }

  return { expired: expiredIds.size };
}

// Ràng buộc #3 — "Sau 48h không có đề nghị nào: thông báo cho khách."
// noOffersNudgedAt guards against re-notifying every cron run.
export async function nudgeUnansweredRequests() {
  const cutoff = new Date(Date.now() - NO_OFFERS_NUDGE_HOURS * 60 * 60 * 1000);
  const stale = await db.serviceRequest.findMany({
    where: {
      status: "OPEN",
      isDraft: false,
      createdAt: { lt: cutoff },
      noOffersNudgedAt: null,
    },
    select: { id: true, code: true, customerId: true, title: true },
  });

  // Cron-triggered — no request context, explicit "vi" locale.
  const [emailT, nt] = await Promise.all([
    getTranslations({ locale: "vi", namespace: "libServices.email" }),
    getTranslations({ locale: "vi", namespace: "libServices.notifications" }),
  ]);

  for (const request of stale) {
    await notify({
      userId: request.customerId,
      type: "REQUEST_NO_OFFERS_48H",
      title: nt("request.noOffers.title"),
      message: nt("request.noOffers.message", {
        title: request.title,
        code: request.code,
      }),
      data: { requestId: request.id },
      email: {
        subject: emailT("requestNoOffers.subject"),
        html: requestNoOffersEmailHtml({
          t: emailT,
          requestTitle: request.title,
          requestCode: request.code,
          requestUrl: appUrl(`/dashboard/requests/${request.id}`),
        }),
        dedupe: [request.id, "NUDGE"],
      },
    });
    await db.serviceRequest.update({
      where: { id: request.id },
      data: { noOffersNudgedAt: new Date() },
    });
  }

  return { nudged: stale.length };
}

/**
 * Đặt lịch F's public page (wave 2): the latest open requests reduced to
 * what a stranger may see - the service, the first style, the province and
 * the budget. No title, description, date, ward or requester: those can
 * identify a person and stay behind sign-in in listBrowsableRequests.
 */
export async function listRecentRequestTeasers(limit = 6) {
  const requests = await db.serviceRequest.findMany({
    where: { isDraft: false, status: { in: OPEN_STATUSES } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      role: true,
      categories: true,
      budgetMin: true,
      budgetMax: true,
      province: { select: { name: true } },
    },
  });
  return requests.map((request) => ({
    id: request.id,
    role: request.role,
    category: request.categories[0] ?? null,
    province: request.province.name,
    budgetMin: request.budgetMin,
    budgetMax: request.budgetMax,
  }));
}

/**
 * What a proposal card shows beside the offer itself (wave 2, request
 * page): the artist's real rating - or nothing, never a 0-star row - and
 * three approved photos from the profile for the requested role, in the
 * artist's own order. Public data only, the same bar as the profile page.
 */
export async function getOfferProviderExtras(
  providerIds: string[],
  role: Role,
) {
  if (providerIds.length === 0) return new Map<string, OfferProviderExtras>();
  const [ratings, profiles, reachable] = await Promise.all([
    db.review.groupBy({
      by: ["reviewedId"],
      where: { reviewedId: { in: providerIds } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    db.profile.findMany({
      where: { userId: { in: providerIds }, role, isPublished: true },
      select: {
        userId: true,
        media: {
          where: {
            type: "IMAGE",
            moderationStatus: "APPROVED",
            deletedAt: null,
          },
          orderBy: { order: "asc" },
          take: 3,
          select: { url: true, width: true, height: true },
        },
      },
    }),
    // Who still has a public page at all. An offer outlives the profile it
    // was made from — the provider changed role, lost their plan or was
    // suspended — and "Xem hồ sơ" on that offer then led to a 404. Same
    // conditions as getPublicProfileUser.
    db.user.findMany({
      where: {
        id: { in: providerIds },
        deletedAt: null,
        isSuspended: false,
        username: { not: null },
        profiles: { some: PUBLIC_PAGE_PROFILES },
      },
      select: { id: true },
    }),
  ]);
  const reachableIds = new Set(reachable.map((user) => user.id));
  const extras = new Map<string, OfferProviderExtras>();
  for (const id of providerIds) {
    const rating = ratings.find((r) => r.reviewedId === id);
    extras.set(id, {
      avgRating: rating?._avg.rating ?? null,
      reviewCount: rating?._count._all ?? 0,
      samples: profiles.find((p) => p.userId === id)?.media ?? [],
      hasPublicProfile: reachableIds.has(id),
    });
  }
  return extras;
}

export interface OfferProviderExtras {
  avgRating: number | null;
  reviewCount: number;
  samples: { url: string; width: number | null; height: number | null }[];
  /** False when /profile/<username> would be a 404 right now. */
  hasPublicProfile: boolean;
}
