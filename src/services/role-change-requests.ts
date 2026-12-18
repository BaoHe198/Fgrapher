import type { Role, RoleChangeRequest } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { upcomingProviderBookingsWhere } from "@/lib/booking-window";
import { revalidatePublicProfile } from "@/lib/cache";
import { bookingEmailShell } from "@/lib/email";
import { db } from "@/lib/db";
import { LOCKED_TRANSACTION, lockInTransaction } from "@/lib/db-lock";
import { PAID_ROLES } from "@/lib/constants";
import { features } from "@/lib/features";
import { escapeHtml } from "@/lib/utils";
import {
  profileMediaAssets,
  queueCloudDeletion,
} from "@/services/media-cleanup";
import { assignFreePlan } from "@/services/subscription";
import { notifyCritical } from "@/services/notification";
import { withdrawOffer } from "@/services/request-offers";
import { purgeKycDocumentsNow } from "@/services/verification";

// Only an admin changes an account's provider role (project owner,
// 18/12/2026). The account holder can add a first provider role to a
// customer-only account, and nothing more: removing or swapping it, and
// asking for a swap through a RoleChangeRequest, are refused by the user
// routes. An admin changes it from the user's page (adminChangeProviderRole)
// or by approving a request that was already waiting when the rule changed
// (reviewRoleChangeRequest); both run changeProviderRole below.

class RoleChangeRequestError extends Error {
  constructor(
    message: string,
    /** For "upcoming_bookings": how many are left to finish or cancel. */
    readonly upcomingBookings = 0,
  ) {
    super(message);
  }
}

const ERROR_MESSAGE_KEY: Record<string, string> = {
  upcoming_bookings: "roleChangeUpcomingBookings",
  no_provider_role: "roleChangeNoProviderRole",
  role_not_held: "roleChangeRoleNotHeld",
  same_role: "roleChangeSameRole",
  invalid_role: "roleChangeInvalidRole",
  not_found: "roleChangeRequestNotFound",
  already_reviewed: "roleChangeRequestAlreadyReviewed",
};

/**
 * The apiMessages.admin message explaining why a role change was refused,
 * for both admin routes that change a role.
 */
export function roleChangeErrorMessage(
  t: (key: string, values?: Record<string, number>) => string,
  err: RoleChangeRequestError,
) {
  return t(ERROR_MESSAGE_KEY[err.message] ?? "roleChangeFailed", {
    count: err.upcomingBookings,
  });
}

/** See upcomingProviderBookingsWhere. */
export function countUpcomingProviderBookings(
  userId: string,
  role: Role,
  now = new Date(),
) {
  return db.booking.count({
    where: upcomingProviderBookingsWhere(userId, role, now),
  });
}

// One provider role per account; should an older account hold two, the
// active one is the one being changed.
function findProviderRole(userId: string) {
  return db.userRole.findFirst({
    where: { userId, role: { in: PAID_ROLES } },
    orderBy: { active: "desc" },
    select: { role: true },
  });
}

/** The provider roles an admin may move an account holding `current` to. */
export function roleChangeTargets(current: Role) {
  return PAID_ROLES.filter(
    (role) =>
      role !== current &&
      (features.marketplaceEnabled || role !== "CAMERA_SHOP"),
  );
}

/**
 * What the admin's user page needs to offer "Đổi vai trò": the provider
 * role the account holds, where it may go, and how many upcoming bookings
 * stand in the way. Null for an account with no provider role.
 */
export async function getRoleChangeOptions(userId: string) {
  const current = await findProviderRole(userId);
  if (!current) return null;
  return {
    currentRole: current.role,
    targets: roleChangeTargets(current.role),
    upcomingBookings: await countUpcomingProviderBookings(userId, current.role),
  };
}

/**
 * Moves an account from its provider role to another one: the old role's
 * identity documents, open offers, profile (albums, photos and packages
 * with it) and the role itself go; the new role starts active, empty and
 * unverified. The one implementation behind both admin paths.
 *
 * Refused while the account still has upcoming bookings as the provider of
 * the old role — the profile they were made against would be deleted under
 * them. The admin has them finished or cancelled first.
 */
async function changeProviderRole({
  userId,
  fromRole,
  toRole,
  adminId,
  guidelinesAcceptedAt,
}: {
  userId: string;
  /** The role the caller expects the account to hold, when it knows one. */
  fromRole?: Role;
  toRole: Role;
  adminId: string;
  /** A MODEL's content-guidelines acceptance, when there is one. */
  guidelinesAcceptedAt?: Date;
}) {
  if (
    !PAID_ROLES.includes(toRole) ||
    (!features.marketplaceEnabled && toRole === "CAMERA_SHOP")
  ) {
    throw new RoleChangeRequestError("invalid_role");
  }

  const current = await findProviderRole(userId);
  if (!current) {
    throw new RoleChangeRequestError("no_provider_role");
  }
  if (fromRole && current.role !== fromRole) {
    throw new RoleChangeRequestError("role_not_held");
  }
  if (current.role === toRole) {
    throw new RoleChangeRequestError("same_role");
  }
  const oldRole = current.role;

  // Checked before anything is deleted, and again under the lock below.
  const upcoming = await countUpcomingProviderBookings(userId, oldRole);
  if (upcoming > 0) {
    throw new RoleChangeRequestError("upcoming_bookings", upcoming);
  }

  // The old role's row is deleted below, and with it the only reference
  // to the identity documents it was verified with (kept for 90 days
  // after approval). Delete the files first — see deleteKycFiles.
  await purgeKycDocumentsNow({ userId, role: oldRole }, "role_removed");

  // Offers made in the old role can never be honoured: accepting one
  // books that role, which this account is about to stop holding, and the
  // customer got "Nhà cung cấp hiện không nhận đặt lịch" for an offer
  // still sitting on their request. Withdrawn here, through the function
  // that owns that change (it reopens the request when no offer is left).
  const staleOffers = await db.requestOffer.findMany({
    where: {
      providerId: userId,
      status: "PENDING",
      request: { role: oldRole },
    },
    select: { id: true },
  });
  for (const offer of staleOffers) {
    await withdrawOffer(offer.id, userId);
  }

  // The old profile's photo files, read now (the rows go with the profile
  // by cascade) and queued for deletion inside the same transaction.
  const oldProfileFiles = await profileMediaAssets(userId, { role: oldRole });

  const now = new Date();
  await db.$transaction(async (tx) => {
    // Two admins changing the same account at once (or one approving a
    // request while the other changes the role directly) take turns.
    await lockInTransaction(tx, `role-change:${userId}`);
    const stillUpcoming = await tx.booking.count({
      where: upcomingProviderBookingsWhere(userId, oldRole, now),
    });
    if (stillUpcoming > 0) {
      throw new RoleChangeRequestError("upcoming_bookings", stillUpcoming);
    }

    await tx.profile.deleteMany({ where: { userId, role: oldRole } });
    await queueCloudDeletion(oldProfileFiles, tx);
    await tx.userRole.delete({
      where: { userId_role: { userId, role: oldRole } },
    });
    const guidelines =
      toRole === "MODEL" && guidelinesAcceptedAt
        ? { contentGuidelinesAcceptedAt: guidelinesAcceptedAt }
        : {};
    await tx.userRole.upsert({
      where: { userId_role: { userId, role: toRole } },
      create: { userId, role: toRole, active: true, ...guidelines },
      update: { active: true, ...guidelines },
    });

    // A request still waiting for this account is settled by the change:
    // the one asking for this role is done, any other asked to leave a
    // role the account no longer holds.
    await tx.roleChangeRequest.updateMany({
      where: { userId, status: "PENDING", toRole },
      data: { status: "APPROVED", reviewedBy: adminId, reviewedAt: now },
    });
    await tx.roleChangeRequest.updateMany({
      where: { userId, status: "PENDING" },
      data: { status: "REJECTED", reviewedBy: adminId, reviewedAt: now },
    });
  }, LOCKED_TRANSACTION);

  // Mirrors /api/users/roles' own assignFreePlan call (CLAUDE.md's
  // Stripe ban) — the upsert above only marks the role active, this is
  // what actually unblocks every subscription-gated feature for it.
  // See src/lib/features.ts's freeRoleGrantEnabled comment for why
  // that's now its own condition alongside billingEnabled.
  if (!features.billingEnabled && features.freeRoleGrantEnabled) {
    await assignFreePlan(userId, [toRole]);
  }

  // The old role's Profile (possibly published) is gone and a new role is
  // active — both the browse role facets and this provider's public
  // profile change.
  await revalidatePublicProfile(userId);

  return { fromRole: oldRole, toRole };
}

/**
 * "Đổi vai trò" on the admin's user page. The account holder asked for it
 * through support; there is no request row. A change to MODEL records no
 * content-guidelines acceptance, because the account holder has not given
 * one here.
 */
export async function adminChangeProviderRole({
  userId,
  toRole,
  adminId,
}: {
  userId: string;
  toRole: Role;
  adminId: string;
}) {
  const result = await changeProviderRole({ userId, toRole, adminId });

  const [roleT, emailT] = await Promise.all([
    getTranslations("role"),
    getTranslations("libServices.email"),
  ]);
  const body = emailT("roleChangeApproved.body", { role: roleT(toRole) });
  await notifyCritical({
    userId,
    type: "ROLE_CHANGE_APPROVED",
    title: emailT("roleChangedByAdmin.heading"),
    message: body,
    data: { fromRole: result.fromRole, toRole },
    email: {
      subject: emailT("roleChangedByAdmin.heading"),
      html: bookingEmailShell({
        t: emailT,
        heading: emailT("roleChangedByAdmin.heading"),
        body,
        ctaLabel: emailT("roleChangeApproved.cta"),
        ctaUrl: `${process.env.NEXTAUTH_URL ?? ""}/dashboard/settings/roles`,
      }),
      dedupe: [
        "admin-role-change",
        result.fromRole,
        toRole,
        new Date().toISOString(),
      ],
    },
  });

  return result;
}

export function getPendingRoleChangeRequest(userId: string) {
  return db.roleChangeRequest.findFirst({
    where: { userId, status: "PENDING" },
  });
}

export function listRoleChangeRequests({
  status = "PENDING",
}: {
  status?: "PENDING" | "APPROVED" | "REJECTED";
} = {}) {
  return db.roleChangeRequest.findMany({
    where: { status },
    orderBy: { createdAt: "asc" },
    include: {
      user: {
        select: { id: true, name: true, firstName: true, email: true },
      },
    },
  });
}

export async function reviewRoleChangeRequest({
  requestId,
  adminId,
  approve,
  reason,
}: {
  requestId: string;
  adminId: string;
  approve: boolean;
  reason?: string;
}) {
  const request = await db.roleChangeRequest.findUnique({
    where: { id: requestId },
  });
  if (!request) {
    throw new RoleChangeRequestError("not_found");
  }
  if (request.status !== "PENDING") {
    throw new RoleChangeRequestError("already_reviewed");
  }

  // Take the request before doing anything with it. Approving is several
  // steps (identity documents, stale offers, the role swap), and two admins
  // on the queue at once both passed the check above: the second approval
  // died half-way with a server error, and an approval racing a rejection
  // would have deleted documents and withdrawn offers for a request that
  // ended up rejected. The claim is the reviewer's name on a still-pending
  // row; it is given back if the work fails, and one left behind by a
  // crashed request stops counting after two minutes.
  const claim = await db.roleChangeRequest.updateMany({
    where: {
      id: requestId,
      status: "PENDING",
      OR: [
        { reviewedBy: null },
        { reviewedAt: { lt: new Date(Date.now() - REVIEW_CLAIM_MS) } },
      ],
    },
    data: { reviewedBy: adminId, reviewedAt: new Date() },
  });
  if (claim.count === 0) {
    throw new RoleChangeRequestError("already_reviewed");
  }

  try {
    return await applyRoleChangeReview({ request, adminId, approve, reason });
  } catch (error) {
    await db.roleChangeRequest.updateMany({
      where: { id: requestId, status: "PENDING", reviewedBy: adminId },
      data: { reviewedBy: null, reviewedAt: null },
    });
    throw error;
  }
}

const REVIEW_CLAIM_MS = 2 * 60 * 1000;

async function applyRoleChangeReview({
  request,
  adminId,
  approve,
  reason,
}: {
  request: RoleChangeRequest;
  adminId: string;
  approve: boolean;
  reason?: string;
}) {
  const requestId = request.id;
  const [roleT, emailT] = await Promise.all([
    getTranslations("role"),
    getTranslations("libServices.email"),
  ]);

  if (approve) {
    // Marks this request APPROVED in the same transaction as the swap.
    // A request could only be made after accepting the content guidelines
    // when it asked for MODEL, so its creation time is the acceptance time.
    await changeProviderRole({
      userId: request.userId,
      fromRole: request.fromRole,
      toRole: request.toRole,
      adminId,
      guidelinesAcceptedAt: request.createdAt,
    });

    await notifyCritical({
      userId: request.userId,
      type: "ROLE_CHANGE_APPROVED",
      title: emailT("roleChangeApproved.heading"),
      message: emailT("roleChangeApproved.body", {
        role: roleT(request.toRole),
      }),
      data: { requestId },
      email: {
        subject: emailT("roleChangeApproved.heading"),
        html: bookingEmailShell({
          t: emailT,
          heading: emailT("roleChangeApproved.heading"),
          body: emailT("roleChangeApproved.body", {
            role: roleT(request.toRole),
          }),
          ctaLabel: emailT("roleChangeApproved.cta"),
          ctaUrl: `${process.env.NEXTAUTH_URL ?? ""}/dashboard/settings/roles`,
        }),
        dedupe: [requestId, "APPROVED"],
      },
    });
  } else {
    await db.roleChangeRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        reviewedBy: adminId,
        reviewedAt: new Date(),
        reviewNote: reason,
      },
    });

    await notifyCritical({
      userId: request.userId,
      type: "ROLE_CHANGE_REJECTED",
      title: emailT("roleChangeRejected.heading"),
      message: reason
        ? emailT("roleChangeRejected.bodyWithReason", { reason })
        : emailT("roleChangeRejected.body"),
      data: { requestId },
      email: {
        subject: emailT("roleChangeRejected.heading"),
        html: bookingEmailShell({
          t: emailT,
          heading: emailT("roleChangeRejected.heading"),
          body: reason
            ? emailT("roleChangeRejected.bodyWithReason", {
                reason: `<strong>${escapeHtml(reason)}</strong>`,
              })
            : emailT("roleChangeRejected.body"),
          ctaLabel: emailT("roleChangeRejected.cta"),
          ctaUrl: `${process.env.NEXTAUTH_URL ?? ""}/dashboard/settings/roles`,
        }),
        dedupe: [requestId, "REJECTED"],
      },
    });
  }

  return db.roleChangeRequest.findUniqueOrThrow({ where: { id: requestId } });
}

export { RoleChangeRequestError };
