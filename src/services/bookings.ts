import type { BookingStatus, Role } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import {
  BOOKABLE_ROLES_BY_ROLE,
  MIN_NOTICE_HOURS,
  PAID_ROLES,
  PROVIDER_ROLES,
} from "@/lib/constants";
import { db } from "@/lib/db";
import {
  UploadVerificationError,
  verifyReferenceMediaUpload,
} from "@/lib/media/cloudinary";
import { mediaKindFromUrl } from "@/lib/media/kind";
import {
  holdSlot,
  isOverlapViolation,
  releaseSlot,
} from "@/services/booking-allocation";
import {
  bookingCancelledEmailHtml,
  bookingCompletedEmailHtml,
  bookingConfirmedEmailHtml,
  bookingDeclinedEmailHtml,
  bookingExpiredEmailHtml,
  bookingRelatedCancelledEmailHtml,
  bookingReminderEmailHtml,
  bookingRequestEmailHtml,
  bookingRescheduleAcceptedEmailHtml,
  bookingRescheduleDeclinedEmailHtml,
  bookingRescheduleProposedEmailHtml,
} from "@/lib/email";
import { formatDate } from "@/lib/format";
import { resolvePartyName, type NamedParty } from "@/lib/party-name";
import { placeHref } from "@/lib/places";
import { PUBLIC_PAGE_PROFILES } from "@/lib/public-page";
import { providerMaySeeContact } from "@/lib/privacy/booking-contact";
import { PUBLIC_PLACE } from "@/services/places";
import { normalizeZaloUrl } from "@/lib/zalo";
import { isSlotBookable, timeToMinutes } from "@/services/availability";
import {
  movedWindow,
  upcomingBookingFilter,
  parseRescheduleNote,
  rescheduleNote,
  vietnamInstant,
} from "@/lib/booking-window";
import { getOrCreateConversation, sendMessage } from "@/services/messaging";
import { notify } from "@/services/notification";
import type { CreateBookingInput } from "@/lib/validations/booking";
import { bookingErrorKey } from "@/lib/errors/booking-messages";
import { LOCKED_TRANSACTION, lockInTransaction } from "@/lib/db-lock";

// Translation helper for the shared email templates in @/lib/email —
// namespace "libServices.email". Request-triggered functions (called from a
// Route Handler, which always has the locale cookie next-intl reads — see
// src/i18n/request.ts) use getTranslations() with no override. Two call
// sites here have no request context of their own — sendBookingReminders
// (daily cron) and transitionBooking's actorId===null branch (the
// system/cron actor that expires bookings) — those pass
// { locale: "vi" } explicitly, matching this platform's Vietnamese-first
// default (CLAUDE.md rule 10).
//
function getEmailT(locale?: "vi") {
  return locale
    ? getTranslations({ locale, namespace: "libServices.email" })
    : getTranslations("libServices.email");
}

// In-app notification title/message copy — namespace "libServices.
// notifications". Same request-vs-cron locale split as getEmailT: the
// EXPIRED transition (system actor) and sendBookingReminders (daily cron)
// have no request context and pass { locale: "vi" }.
function getNotifyT(locale?: "vi") {
  return locale
    ? getTranslations({ locale, namespace: "libServices.notifications" })
    : getTranslations("libServices.notifications");
}

const PAGE_SIZE = 20;
// Prompt B7, VIỆC 2 — a PENDING request the provider never responds to
// auto-expires 48h after it was made (see BOOKING_EXPIRY_HOURS's use in
// createBooking and the hourly /api/cron/expire-bookings cron).
const BOOKING_EXPIRY_HOURS = 48;
// Prompt B7, VIỆC 4 — anti-spam: caps how many requests one customer can
// have simultaneously awaiting a response, checked in createBooking.
const MAX_PENDING_BOOKINGS_PER_USER = 5;

export type BookingTab =
  "ALL" | "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

const BOOKING_INCLUDE = {
  customer: {
    select: {
      id: true,
      name: true,
      firstName: true,
      avatar: true,
      email: true,
    },
  },
  provider: {
    select: {
      id: true,
      name: true,
      firstName: true,
      avatar: true,
      email: true,
      // The name the provider trades under: a booking card must call them
      // what their profile and the chat do (lib/party-name.ts), not by the
      // account holder's first name.
      profiles: { select: { displayName: true, role: true } },
    },
  },
  service: { select: { name: true, duration: true } },
  // The area of the shoot. Not contact information: the provider reads it
  // while the request is still PENDING (see redactContactInfo below, which
  // leaves it alone on purpose).
  locationProvince: { select: { name: true } },
  locationWard: { select: { name: true } },
} as const;

// The name used in notifications and emails. A provider goes by the name
// they trade under (lib/party-name.ts) — "Minh Anh Photo đã xác nhận…", the
// same name the customer saw on the profile they booked, not the account
// holder's first name. `profiles` is only selected for the provider side
// (BOOKING_INCLUDE), so a customer is still called by their own name.
function partyName(party: NamedParty) {
  return resolvePartyName({ ...party, username: null }, "there");
}

// Anti-spam/safety (Prompt B7, VIỆC 4) — same rule getBookingDetail applies:
// a provider only sees the customer's contactPhone/locationAddress once
// they've accepted the request. BOOKING_INCLUDE has no top-level `select`
// on Booking, so it returns those two columns unfiltered regardless of
// status — every list-shaped read (listBookings, listBookingsForRange)
// must run its rows through this before returning, the same way
// getBookingDetail already does for the single-booking read, or a provider
// can see a PENDING booking's contact info through the list/calendar view
// even though the detail page for that exact booking would redact it.
function redactContactInfo<
  T extends {
    providerId: string;
    status: BookingStatus;
    contactPhone: string | null;
    locationAddress: string | null;
    locationPlaceId: string | null;
  },
>(booking: T, viewerId: string): T {
  const viewerIsProvider = booking.providerId === viewerId;
  // A list does not load the status history, so a cancelled booking is
  // treated as never confirmed here; its own page knows better.
  const contactInfoVisible =
    !viewerIsProvider || providerMaySeeContact(booking.status);
  if (contactInfoVisible) return booking;
  // The spot is where the customer will be: it goes with the address.
  return {
    ...booking,
    contactPhone: null,
    locationAddress: null,
    locationPlaceId: null,
  };
}

function dateLabel(date: Date) {
  return formatDate(date);
}

function bookingUrlFor(bookingId: string) {
  return `${process.env.NEXTAUTH_URL ?? ""}/dashboard/bookings/${bookingId}`;
}

/**
 * `isProvider` picks the side of the booking the caller is on: true lists
 * the bookings made WITH them, false the ones they made. A provider account
 * can ask for either (see GET /api/bookings `side=sent`).
 */
export async function listBookings({
  userId,
  isProvider,
  tab,
  page,
}: {
  userId: string;
  isProvider: boolean;
  tab: BookingTab;
  page: number;
}) {
  const where = isProvider ? { providerId: userId } : { customerId: userId };
  const statusFilter =
    tab === "CANCELLED"
      ? {
          status: {
            in: ["CANCELLED", "DECLINED", "EXPIRED"] as BookingStatus[],
          },
        }
      : tab !== "ALL"
        ? { status: tab }
        : {};

  const [bookings, total, counts] = await Promise.all([
    db.booking.findMany({
      where: { ...where, ...statusFilter },
      orderBy: { date: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        ...BOOKING_INCLUDE,
        // "Viết đánh giá" on a completed shoot not yet reviewed.
        review: { select: { id: true } },
      },
    }),
    db.booking.count({ where: { ...where, ...statusFilter } }),
    countBookingTabs(where),
  ]);

  return {
    // The other party's email is in BOOKING_INCLUDE for notification
    // mail, never for this list: strip it before it reaches the browser.
    bookings: bookings.map((b) =>
      redactContactInfo(
        {
          ...b,
          customer: withoutEmail(b.customer),
          provider: withoutEmail(b.provider),
        },
        userId,
      ),
    ),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts,
  };
}

/**
 * A booking as its viewer may see it: no party emails (they are loaded for
 * notification mail only) and no customer contact details for a provider
 * who has not accepted yet. The mutation routes (transition, reschedule)
 * returned the raw row before 16/11/2026, leaking exactly what the list and
 * detail reads hide - every route that returns a booking must use this.
 */
export function bookingForViewer<
  T extends {
    providerId: string;
    status: BookingStatus;
    contactPhone: string | null;
    locationAddress: string | null;
    locationPlaceId: string | null;
    customer: { email?: unknown };
    provider: { email?: unknown };
  },
>(booking: T, viewerId: string) {
  return redactContactInfo(
    {
      ...booking,
      customer: withoutEmail(booking.customer),
      provider: withoutEmail(booking.provider),
    },
    viewerId,
  );
}

function withoutEmail<T extends { email?: unknown }>(
  party: T,
): Omit<T, "email"> {
  const { email, ...rest } = party;
  void email;
  return rest;
}

/**
 * Per-tab counts for "Lịch đặt của tôi" (redesign 09/2026), plus how many
 * confirmed shoots are still ahead. CANCELLED groups declined and expired
 * requests, the same way the tab itself does.
 */
async function countBookingTabs(
  where: { providerId: string } | { customerId: string },
) {
  const [byStatus, upcoming] = await Promise.all([
    db.booking.groupBy({ by: ["status"], where, _count: true }),
    // The same count the home screen shows (lib/booking-window.ts).
    db.booking.count({
      where: { ...where, ...upcomingBookingFilter(new Date()) },
    }),
  ]);
  const of = (status: BookingStatus) =>
    byStatus.find((row) => row.status === status)?._count ?? 0;
  return {
    ALL: byStatus.reduce((sum, row) => sum + row._count, 0),
    PENDING: of("PENDING"),
    CONFIRMED: of("CONFIRMED"),
    COMPLETED: of("COMPLETED"),
    CANCELLED: of("CANCELLED") + of("DECLINED") + of("EXPIRED"),
    upcoming,
  };
}

export type BookingTabCounts = Awaited<ReturnType<typeof countBookingTabs>>;

export async function listBookingsForRange({
  providerId,
  from,
  to,
}: {
  providerId: string;
  from: Date;
  to: Date;
}) {
  const bookings = await db.booking.findMany({
    where: {
      providerId,
      status: { in: ["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW"] },
      date: { gte: from, lt: to },
    },
    orderBy: { date: "asc" },
    include: BOOKING_INCLUDE,
  });
  // Only ever called with the viewing provider's own id (see the calendar
  // route), so that's the viewer for redaction purposes too. Emails are
  // for notification mail only and are stripped, as in listBookings.
  return bookings.map((b) =>
    redactContactInfo(
      {
        ...b,
        customer: withoutEmail(b.customer),
        provider: withoutEmail(b.provider),
      },
      providerId,
    ),
  );
}

const VERIFIED_ROLE_SELECT = {
  where: { verificationStatus: "VERIFIED" as const },
  select: { role: true },
  take: 1,
};

// The account-state columns read only to decide otherPartyInactive.
function withoutAccountState<
  T extends { deletedAt: Date | null; isSuspended: boolean },
>(party: T): Omit<T, "deletedAt" | "isSuspended"> {
  const copy: Partial<T> = { ...party };
  delete copy.deletedAt;
  delete copy.isSuspended;
  return copy as Omit<T, "deletedAt" | "isSuspended">;
}

export async function getBookingDetail(bookingId: string, userId: string) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          firstName: true,
          avatar: true,
          username: true,
          // Crew-hire (Prompt B7, VIỆC 1): the "customer" on a child
          // booking is itself a provider (e.g. a Photographer hiring a
          // Model) — show their verified badge too, not just the
          // provider's.
          roles: VERIFIED_ROLE_SELECT,
          // Read to tell the other side the account is gone; never sent
          // on (see otherPartyInactive below).
          deletedAt: true,
          isSuspended: true,
        },
      },
      provider: {
        select: {
          id: true,
          name: true,
          firstName: true,
          avatar: true,
          username: true,
          // Verified badge (Prompt B3, VIỆC 4) — a booking isn't tied to a
          // specific provider role (serviceId is optional), so this shows
          // "verified" if the provider holds ANY verified provider role,
          // rather than trying to resolve which one this booking is for.
          roles: VERIFIED_ROLE_SELECT,
          profiles: { select: { displayName: true, role: true } },
          deletedAt: true,
          isSuspended: true,
        },
      },
      service: { select: { name: true, description: true, duration: true } },
      locationProvince: { select: { name: true } },
      locationWard: { select: { name: true } },
      // The photo spot, for a link to its page. Withheld with the address.
      locationPlace: {
        select: {
          name: true,
          slug: true,
          deletedAt: true,
          reviewStatus: true,
          province: { select: { code: true } },
        },
      },
      review: { select: { id: true } },
      // A booking made by accepting an offer: which request it came from
      // and what was offered. Without it the provider saw only "Yêu cầu tùy
      // chỉnh" and had to guess which quote this was (25/11/2026).
      serviceRequest: {
        select: {
          id: true,
          code: true,
          title: true,
          fulfilledOffer: {
            select: { proposedPrice: true, currency: true, message: true },
          },
        },
      },
      // The detail page's timeline. It used to be rebuilt from the current
      // status alone, so a confirmed booking showed only "request created"
      // (23/11/2026 walk-through). `note` is left out: it is the actor's
      // own text and the page already shows cancelReason.
      // `fromStatus` and `note` are read only to recognise an agreed
      // reschedule (see parseRescheduleNote); neither leaves this function.
      statusHistory: {
        select: {
          fromStatus: true,
          toStatus: true,
          createdAt: true,
          note: true,
        },
        orderBy: { createdAt: "asc" },
      },
      // Crew-hire (Prompt B7, VIỆC 1) — shown on the detail page so
      // either side can see the relationship. parentBooking's own
      // customer (the end client) is deliberately not exposed here to
      // the child booking's provider — only what job it's for.
      parentBooking: {
        select: {
          id: true,
          status: true,
          date: true,
          service: { select: { name: true } },
        },
      },
      childBookings: {
        select: {
          id: true,
          status: true,
          date: true,
          providerId: true,
          recipientRole: true,
          provider: {
            select: {
              firstName: true,
              name: true,
              username: true,
              profiles: {
                where: { role: { in: PAID_ROLES } },
                select: { displayName: true, role: true },
              },
            },
          },
        },
      },
    },
  });

  if (
    !booking ||
    (booking.customerId !== userId && booking.providerId !== userId)
  ) {
    return null;
  }

  // Anti-spam/safety (Prompt B7, VIỆC 4) — the provider only sees the
  // customer's contactPhone/locationAddress once they've actually
  // accepted the request; the customer always sees their own info back
  // (they typed it). Deliberately not gated on depositPaid — there's no
  // payment flow behind bookings, so requireDepositBeforeContact never
  // had a real trigger; this replaces that with the booking's own status.
  const viewerIsProvider = booking.providerId === userId;
  // Accepted is the test, not "no longer pending": see booking-contact.ts.
  const wasConfirmed = booking.statusHistory.some(
    (entry) => entry.toStatus === "CONFIRMED",
  );
  const contactInfoVisible =
    !viewerIsProvider || providerMaySeeContact(booking.status, wasConfirmed);

  // First-time-pair safety notice (Prompt B7, VIỆC 4) — checked
  // regardless of who was customer/provider in the prior booking(s), so
  // two people who've worked together before (in either direction) don't
  // see the notice again.
  // Crew hire: the "customer" is a provider hiring for a client's job, and
  // is named by the page they hire under, not as a customer.
  const hiredAs =
    booking.requesterRole && booking.requesterRole !== "CUSTOMER"
      ? booking.requesterRole
      : null;
  const [
    priorBookingCount,
    providerContact,
    requesterPage,
    providerPage,
    otherPartyPage,
  ] = await Promise.all([
    db.booking.count({
      where: {
        id: { not: booking.id },
        OR: [
          { customerId: booking.customerId, providerId: booking.providerId },
          { customerId: booking.providerId, providerId: booking.customerId },
        ],
      },
    }),
    viewerIsProvider
      ? Promise.resolve(null)
      : db.profile.findFirst({
          where: {
            userId: booking.providerId,
            isPublished: true,
            ...(booking.recipientRole ? { role: booking.recipientRole } : {}),
            zaloUrl: { not: null },
          },
          select: { zaloUrl: true },
          orderBy: { createdAt: "asc" },
        }),
    hiredAs
      ? db.profile.findFirst({
          where: { userId: booking.customerId, role: hiredAs },
          select: { displayName: true },
        })
      : Promise.resolve(null),
    // The page this booking is with: its role picks the page's words, and
    // its terms are shown to a customer who is about to cancel. All of it
    // is already public on the provider's profile.
    db.profile.findFirst({
      where: {
        userId: booking.providerId,
        role: booking.recipientRole ?? { in: PROVIDER_ROLES },
      },
      select: {
        role: true,
        depositPercent: true,
        depositPolicy: true,
        cancellationPolicy: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    // Whether "Xem hồ sơ" has a page to open. To the provider the other
    // party is a customer, who has a username and no public page — the
    // button led to "Không tìm thấy trang" (lib/public-page.ts).
    db.profile.findFirst({
      where: {
        ...PUBLIC_PAGE_PROFILES,
        user: {
          id: viewerIsProvider ? booking.customerId : booking.providerId,
          username: { not: null },
          deletedAt: null,
          isSuspended: false,
        },
      },
      select: { id: true },
    }),
  ]);

  // A deleted or suspended account keeps its bookings, but the page must
  // not offer to message it or vouch for it: "Nhắn tin" led to a dead
  // conversation and "Đã xác minh" still showed on a closed account. The
  // flag is all the viewer gets — not which of the two it was, nor when.
  const otherParty = viewerIsProvider ? booking.customer : booking.provider;
  const otherPartyInactive =
    otherParty.deletedAt !== null || otherParty.isSuspended;
  const customer = withoutAccountState(booking.customer);
  const provider = withoutAccountState(booking.provider);

  return {
    ...booking,
    customer: {
      ...customer,
      roles: !viewerIsProvider || !otherPartyInactive ? customer.roles : [],
    },
    provider: {
      ...provider,
      roles: viewerIsProvider || !otherPartyInactive ? provider.roles : [],
    },
    otherPartyInactive,
    statusHistory: booking.statusHistory.map((entry) => ({
      toStatus: entry.toStatus,
      createdAt: entry.createdAt,
      reschedule:
        entry.fromStatus === entry.toStatus
          ? parseRescheduleNote(entry.note)
          : null,
    })),
    contactPhone: contactInfoVisible ? booking.contactPhone : null,
    locationAddress: contactInfoVisible ? booking.locationAddress : null,
    locationPlaceId: contactInfoVisible ? booking.locationPlaceId : null,
    // Name and link only, and only for a spot that is still public.
    locationPlace:
      contactInfoVisible &&
      booking.locationPlace &&
      !booking.locationPlace.deletedAt &&
      booking.locationPlace.reviewStatus === "APPROVED"
        ? {
            name: booking.locationPlace.name,
            href: placeHref(booking.locationPlace),
          }
        : null,
    isFirstBookingBetweenParties: priorBookingCount === 0,
    otherPartyHasPublicPage: otherPartyPage !== null,
    requester: hiredAs
      ? { role: hiredAs, pageName: requesterPage?.displayName ?? null }
      : null,
    providerRole: booking.recipientRole ?? providerPage?.role ?? null,
    providerTerms: providerPage
      ? {
          depositPercent: providerPage.depositPercent,
          depositPolicy: providerPage.depositPolicy,
          cancellationPolicy: providerPage.cancellationPolicy,
        }
      : null,
    // A booking cancelled after it was confirmed stopped at the shoot, not
    // at the confirmation.
    wasConfirmed,
    providerZaloUrl:
      providerContact?.zaloUrl && !otherPartyInactive
        ? normalizeZaloUrl(providerContact.zaloUrl)
        : null,
  };
}

export class BookingActionError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = "BookingActionError";
  }
}

/** The user-facing, translated text for a BookingActionError. */
export async function bookingErrorMessage(err: BookingActionError) {
  const t = await getTranslations("apiMessages.bookingErrors");
  const key = bookingErrorKey(err.message);
  // The two limits a message may quote; harmless for keys that use neither.
  return key
    ? t(key, {
        hours: MIN_NOTICE_HOURS,
        max: MAX_PENDING_BOOKINGS_PER_USER,
      })
    : t("unknown");
}

export async function createBooking(
  customerId: string,
  input: Omit<CreateBookingInput, "referenceImages"> & {
    referenceImages?: { url: string; publicId?: string }[];
    trustedRecipientRole?: Role;
    // Only acceptOffer may set this. Its media was already persisted in a
    // ServiceRequest after server-side verification.
    trustedReferenceMedia?: boolean;
  },
) {
  if (input.providerId === customerId) {
    throw new BookingActionError("You can't book yourself", 400);
  }

  const date = new Date(`${input.date}T00:00:00.000Z`);
  const slotInstant = Date.parse(`${input.date}T${input.startTime}:00.000Z`);
  // Real instants for the hold and for everything that comes after the
  // legacy date + "HH:mm" columns are retired. Vietnam is UTC+7 with no
  // daylight saving, so this is a fixed offset — see
  // scripts/backfill-provider-architecture.ts, which uses the same rule.
  const startAt = new Date(slotInstant - 7 * 3_600_000);
  // Measured from the real start. This compared `slotInstant`, the slot
  // read as if it were UTC — seven hours later than it really is — so the
  // "24 hours" was 17: at 9 pm a customer could still book 3 pm tomorrow.
  if (startAt.getTime() < Date.now() + MIN_NOTICE_HOURS * 60 * 60 * 1000) {
    throw new BookingActionError(
      `Bookings need at least ${MIN_NOTICE_HOURS} hours notice`,
      400,
    );
  }

  // Anti-spam (Prompt B7, VIỆC 4) — checked at the service layer, not
  // just the UI, same principle as every other server-side validation in
  // this app.
  const pendingCount = await db.booking.count({
    where: { customerId, status: "PENDING" },
  });
  if (pendingCount >= MAX_PENDING_BOOKINGS_PER_USER) {
    throw new BookingActionError(
      `You already have ${MAX_PENDING_BOOKINGS_PER_USER} pending requests — wait for a response before sending more`,
      400,
    );
  }

  const service = input.serviceId
    ? await db.service.findFirst({
        where: {
          id: input.serviceId,
          isActive: true,
          profile: {
            userId: input.providerId,
            isPublished: true,
          },
        },
        include: { profile: { select: { role: true } } },
      })
    : null;
  if (input.serviceId && !service) {
    throw new BookingActionError("Service not found", 404);
  }

  // Crew-hire (Prompt B7, VIỆC 1) — "Gắn vào đơn khách hàng": the
  // requester (a Photographer/Videographer) attaches this booking to one
  // of their own CONFIRMED bookings-as-provider (the end-client job this
  // crew hire is for). Deliberately NOT auto-derived — the requester
  // picks it explicitly, since they may be working multiple jobs at once.
  if (input.parentBookingId) {
    const parent = await db.booking.findUnique({
      where: { id: input.parentBookingId },
    });
    if (
      !parent ||
      parent.providerId !== customerId ||
      parent.status !== "CONFIRMED"
    ) {
      throw new BookingActionError(
        "Invalid parent booking — must be one of your own confirmed bookings",
        400,
      );
    }
  }

  let recipientRole = service?.profile.role ?? input.trustedRecipientRole;
  const provider = await db.user.findFirst({
    where: {
      id: input.providerId,
      deletedAt: null,
      isSuspended: false,
      acceptingBookings: true,
    },
    select: {
      location: true,
      ward: { select: { provinceId: true } },
      // Matching Profile row's provinceId (Prompt B4) is the more precise
      // source — a provider's business location can differ from their
      // personal account ward. Falls back to the account's own ward below
      // when the profile hasn't set one (Prompt B4 VIỆC 3 onboarding not
      // yet completed for that profile).
      profiles: {
        where: {
          isPublished: true,
          role: recipientRole ? recipientRole : { in: PROVIDER_ROLES },
        },
        select: { provinceId: true, zaloUrl: true, role: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });
  if (!provider || provider.profiles.length === 0) {
    throw new BookingActionError("Provider is not accepting bookings", 404);
  }
  const providerProfile = provider.profiles[0];
  recipientRole ??= providerProfile.role;

  if (!PROVIDER_ROLES.includes(recipientRole)) {
    throw new BookingActionError("This role does not accept bookings", 400);
  }

  const requesterRole = input.requesterRole ?? "CUSTOMER";
  if (requesterRole !== "CUSTOMER") {
    const ownsRequesterRole = await db.userRole.findFirst({
      where: { userId: customerId, role: requesterRole, active: true },
      select: { id: true },
    });
    if (!ownsRequesterRole) {
      throw new BookingActionError("You cannot book as this role", 403);
    }
    if (!input.parentBookingId) {
      throw new BookingActionError(
        "Provider-role bookings must be linked to a confirmed customer booking",
        400,
      );
    }
  } else if (input.parentBookingId) {
    throw new BookingActionError(
      "A crew booking must use your provider role",
      400,
    );
  }

  const allowedTargets = BOOKABLE_ROLES_BY_ROLE[requesterRole] ?? [];
  if (!allowedTargets.includes(recipientRole)) {
    throw new BookingActionError(
      "This role combination is not allowed for bookings",
      403,
    );
  }
  const providerProvinceId =
    providerProfile.provinceId ?? provider.ward?.provinceId ?? undefined;

  // Where the shoot is, as an area. Required whenever it is not at the
  // provider's own place: it is the one thing about the location a
  // provider is shown before accepting (the address is withheld until
  // then), and without it they were deciding on "Ngoài trời / khác" alone.
  let locationProvinceId: string | null = null;
  let locationWardId: string | null = null;
  // A photo spot picked for an outdoor shoot: it must be a public one, and
  // the area is the spot's own, whatever the form sent beside it.
  const place =
    input.locationType === "OUTDOOR" && input.locationPlaceId
      ? await db.place.findFirst({
          where: { id: input.locationPlaceId, ...PUBLIC_PLACE },
          select: { id: true, provinceId: true, wardId: true },
        })
      : null;
  if (input.locationType === "OUTDOOR" && input.locationPlaceId && !place) {
    throw new BookingActionError("That photo spot is no longer available", 400);
  }
  if (place) {
    locationProvinceId = place.provinceId;
    locationWardId = place.wardId;
  } else if (input.locationType !== "PROVIDER") {
    const province = input.locationProvinceId
      ? await db.province.findUnique({
          where: { id: input.locationProvinceId },
          select: { id: true },
        })
      : null;
    if (!province) {
      throw new BookingActionError("Choose the province of the shoot", 400);
    }
    locationProvinceId = province.id;
    if (input.locationWardId) {
      const ward = await db.ward.findFirst({
        where: { id: input.locationWardId, provinceId: province.id },
        select: { id: true },
      });
      if (!ward) {
        throw new BookingActionError(
          "That ward is not in the chosen province",
          400,
        );
      }
      locationWardId = ward.id;
    }
  }

  const duration = service?.duration ?? 60;
  const startMinutes =
    Number(input.startTime.slice(0, 2)) * 60 + Number(input.startTime.slice(3));
  const endMinutes = startMinutes + duration;
  // The shown end stays inside the day: a full-day package taken late in
  // the afternoon would otherwise print "25:00". `endAt` below is the real
  // instant and is what the calendar hold uses.
  const shownEnd = Math.min(endMinutes, 23 * 60 + 59);
  const endTime = `${String(Math.floor(shownEnd / 60)).padStart(2, "0")}:${String(shownEnd % 60).padStart(2, "0")}`;
  // Same fixed UTC+7 conversion as startAt above.
  const endInstant = new Date(startAt.getTime() + duration * 60_000);

  // Server-side gate (Prompt F3, VIỆC 4) — the booking widget already
  // disables blocked/unavailable slots client-side, but that's UI-only; a
  // direct API call must be stopped here too. Reuses the exact same
  // day-availability computation the widget reads, so the two surfaces
  // can never disagree about what's bookable.
  const bookable = await isSlotBookable(
    input.providerId,
    input.date,
    input.startTime,
    duration,
  );
  if (!bookable) {
    throw new BookingActionError(
      "That date or time isn't available for this provider",
      409,
    );
  }

  if (!input.trustedReferenceMedia) {
    for (const reference of input.referenceImages ?? []) {
      if (!reference.publicId) {
        throw new BookingActionError(
          "Uploaded media could not be verified",
          400,
        );
      }
      try {
        await verifyReferenceMediaUpload({
          publicId: reference.publicId,
          url: reference.url,
          userId: customerId,
          type: mediaKindFromUrl(reference.url),
          purpose: "booking",
        });
      } catch (error) {
        if (error instanceof UploadVerificationError) {
          throw new BookingActionError(
            "Uploaded media could not be verified",
            400,
          );
        }
        throw error;
      }
    }
  }

  const booking = await db.$transaction(async (tx) => {
    // The cap again, this time where it cannot be raced: the count above
    // runs before anything is written, so eight requests sent together all
    // read "none pending" and all eight went through (cap is five). One
    // customer's creations now queue behind each other here.
    await lockInTransaction(tx, `booking-cap:${customerId}`);
    const pendingNow = await tx.booking.count({
      where: { customerId, status: "PENDING" },
    });
    if (pendingNow >= MAX_PENDING_BOOKINGS_PER_USER) {
      throw new BookingActionError(
        `You already have ${MAX_PENDING_BOOKINGS_PER_USER} pending requests — wait for a response before sending more`,
        400,
      );
    }

    // Race-condition guard: re-check for an overlapping PENDING/CONFIRMED
    // booking for this provider inside the transaction, right before
    // insert, so two customers racing for the same slot can't both win.
    const existing = await tx.booking.findMany({
      where: {
        providerId: input.providerId,
        status: { in: ["PENDING", "CONFIRMED"] },
        date,
      },
      select: { startTime: true, service: { select: { duration: true } } },
    });

    const overlaps = existing.some((b) => {
      const bStart =
        Number(b.startTime.slice(0, 2)) * 60 + Number(b.startTime.slice(3));
      const bEnd = bStart + (b.service?.duration ?? 60);
      return startMinutes < bEnd && endMinutes > bStart;
    });
    if (overlaps) {
      throw new BookingActionError(
        "That time slot was just booked — pick another",
        409,
      );
    }

    // No BookingStatusHistory row here — that table records transitions
    // (see transitionBooking below), and creation isn't one; the row's
    // own createdAt is the "requested" timestamp.
    const created = await tx.booking.create({
      data: {
        customerId,
        providerId: input.providerId,
        serviceId: input.serviceId,
        date,
        startTime: input.startTime,
        endTime,
        locationType: input.locationType,
        locationAddress: input.locationAddress,
        locationProvinceId,
        locationWardId,
        locationPlaceId: place?.id ?? null,
        numberOfPeople: input.numberOfPeople,
        notes: input.notes,
        contactPhone: input.contactPhone,
        referenceImages: input.referenceImages?.map((item) => item.url) ?? [],
        totalPrice: service?.price,
        currency: service?.currency ?? "VND",
        expiresAt: new Date(Date.now() + BOOKING_EXPIRY_HOURS * 60 * 60 * 1000),
        provinceId: providerProvinceId,
        parentBookingId: input.parentBookingId,
        requesterRole,
        recipientRole,
        startAt,
        endAt: endInstant,
      },
      include: BOOKING_INCLUDE,
    });

    // The hold goes in the SAME transaction as the booking: a booking that
    // exists without its hold is a booking the database is not protecting.
    // The check above can still be raced — two requests can both read an
    // empty slot — and this is what actually decides the winner.
    try {
      await holdSlot(tx, {
        bookingId: created.id,
        providerId: input.providerId,
        startAt,
        endAt: endInstant,
      });
    } catch (error) {
      if (isOverlapViolation(error)) {
        throw new BookingActionError(
          "That time slot was just booked — pick another",
          409,
        );
      }
      throw error;
    }

    return created;
  }, LOCKED_TRANSACTION);

  const createEmailT = await getEmailT();
  const createNotifyT = await getNotifyT();
  const requestServiceName =
    booking.service?.name ?? createNotifyT("fallback.service");
  await notify({
    userId: booking.providerId,
    type: "BOOKING_REQUEST",
    title: createNotifyT("booking.request.title"),
    message: createNotifyT("booking.request.message", {
      otherPartyName: partyName(booking.customer),
      serviceName: requestServiceName,
      dateLabel: dateLabel(booking.date),
      timeLabel: booking.startTime,
    }),
    data: { bookingId: booking.id },
    email: {
      subject: createEmailT("bookingRequest.subject"),
      html: bookingRequestEmailHtml({
        t: createEmailT,
        otherPartyName: partyName(booking.customer),
        serviceName: requestServiceName,
        dateLabel: dateLabel(booking.date),
        timeLabel: booking.startTime,
        bookingUrl: bookingUrlFor(booking.id),
      }),
      dedupe: [booking.id, "REQUEST"],
    },
  });

  const conversationId = await getOrCreateConversation(
    booking.customerId,
    booking.providerId,
  );
  await sendMessage({
    conversationId,
    senderId: booking.customerId,
    // Shown as text in the provider's "new message" notification and in
    // the conversation list, so it is written in the app's language (it
    // used to be a hardcoded English sentence).
    content: createNotifyT("booking.request.chatMessage", {
      serviceName: requestServiceName,
      dateLabel: dateLabel(booking.date),
      timeLabel: booking.startTime,
    }),
    type: "booking_link",
    bookingId: booking.id,
  });

  // The provider explicitly opts in on the published role profile involved
  // in this booking. This value leaves the service only after the booking row
  // exists, so pre-booking and anonymous reads cannot obtain it.
  return {
    ...booking,
    providerZaloUrl: providerProfile.zaloUrl
      ? normalizeZaloUrl(providerProfile.zaloUrl)
      : null,
  };
}

// Prompt B7, VIỆC 3 — the single source of truth for which status moves
// are legal. Every other terminal status (DECLINED/CANCELLED/COMPLETED/
// NO_SHOW/EXPIRED) has no outgoing transitions.
const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: ["CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
  DECLINED: [],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
  EXPIRED: [],
};

// Prompt B7, VIỆC 3 — the ONLY function that ever writes Booking.status.
// createBooking's initial PENDING insert is the one exception (that's a
// creation, not a transition). actorId is null exclusively for the
// system/cron-triggered EXPIRED transition (see expireBookings below) —
// every human-triggered call must pass a real userId.
export async function transitionBooking({
  bookingId,
  toStatus,
  actorId,
  note,
}: {
  bookingId: string;
  toStatus: BookingStatus;
  actorId: string | null;
  note?: string;
}) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      ...BOOKING_INCLUDE,
      childBookings: { select: { id: true, providerId: true } },
    },
  });
  if (!booking) {
    throw new BookingActionError("Booking not found", 404);
  }

  const allowed = VALID_TRANSITIONS[booking.status] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new BookingActionError(
      `A ${booking.status} booking can't move to ${toStatus}`,
      400,
    );
  }

  const isProvider = booking.providerId === actorId;
  const isCustomer = booking.customerId === actorId;

  if (actorId === null) {
    if (toStatus !== "EXPIRED") {
      throw new BookingActionError(
        "The system actor can only expire bookings",
        403,
      );
    }
  } else {
    if (toStatus === "EXPIRED") {
      throw new BookingActionError(
        "This transition can only be made automatically",
        403,
      );
    }
    if (!isProvider && !isCustomer) {
      throw new BookingActionError(
        "You are not a participant in this booking",
        403,
      );
    }
    if ((toStatus === "CONFIRMED" || toStatus === "DECLINED") && !isProvider) {
      throw new BookingActionError(
        "Only the provider can accept or decline a booking",
        403,
      );
    }
    if ((toStatus === "COMPLETED" || toStatus === "NO_SHOW") && !isProvider) {
      throw new BookingActionError(
        "Only the provider can report this outcome",
        403,
      );
    }
    const isPastBookingDate = new Date(booking.date).getTime() < Date.now();
    if (
      (toStatus === "COMPLETED" || toStatus === "NO_SHOW") &&
      !isPastBookingDate
    ) {
      throw new BookingActionError(
        "Can't report an outcome before the booking date",
        400,
      );
    }
  }

  const fromStatus = booking.status;
  // Every status this can move to except CONFIRMED releases the slot, and
  // CONFIRMED keeps the hold it already has. Done in the same transaction as
  // the status change, so the hold and the status can never disagree.
  const releasesHold = toStatus !== "CONFIRMED";
  const updated = await db.$transaction(async (tx) => {
    // Conditional on the status read above. Everything so far was decided
    // from that read, and an unconditional update let two people both be
    // right: the provider confirming and the customer cancelling in the
    // same moment each got "OK", the history recorded PENDING→CANCELLED and
    // PENDING→CONFIRMED, and the booking ended up confirmed with its slot
    // released; three presses on "Xác nhận" told the customer three times.
    // Whoever writes first wins; the other is refused like any other move
    // the current status does not allow.
    const claimed = await tx.booking.updateMany({
      where: { id: bookingId, status: fromStatus },
      data: {
        status: toStatus,
        ...(toStatus === "CANCELLED"
          ? { cancelledBy: actorId, cancelReason: note }
          : {}),
        ...(toStatus === "DECLINED" ? { cancelReason: note } : {}),
        ...(toStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
      },
    });
    if (claimed.count === 0) {
      const now = await tx.booking.findUnique({
        where: { id: bookingId },
        select: { status: true },
      });
      throw new BookingActionError(
        `A ${now?.status ?? fromStatus} booking can't move to ${toStatus}`,
        409,
      );
    }
    const row = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: BOOKING_INCLUDE,
    });
    await tx.bookingStatusHistory.create({
      data: { bookingId, fromStatus, toStatus, actorId, note },
    });
    if (releasesHold) await releaseSlot(bookingId, tx);
    return row;
  });

  if (actorId !== null) {
    const recipient = isProvider ? updated.customer : updated.provider;
    const actor = isProvider ? updated.provider : updated.customer;
    const emailT = await getEmailT();
    const nt = await getNotifyT();
    const serviceName = updated.service?.name ?? nt("fallback.service");
    const emailArgs = {
      t: emailT,
      otherPartyName: partyName(actor),
      serviceName,
      dateLabel: dateLabel(updated.date),
      timeLabel: updated.startTime,
      bookingUrl: bookingUrlFor(updated.id),
    };
    const notifyValues = {
      otherPartyName: partyName(actor),
      serviceName,
      dateLabel: dateLabel(updated.date),
      timeLabel: updated.startTime,
    };

    if (toStatus === "CONFIRMED") {
      await notify({
        userId: recipient.id,
        type: "BOOKING_CONFIRMED",
        title: nt("booking.confirmed.title"),
        message: nt("booking.confirmed.message", notifyValues),
        data: { bookingId: updated.id },
        email: {
          subject: emailT("bookingConfirmed.subject"),
          html: bookingConfirmedEmailHtml(emailArgs),
          dedupe: [updated.id, "CONFIRMED"],
        },
      });
    } else if (toStatus === "DECLINED") {
      await notify({
        userId: recipient.id,
        type: "BOOKING_DECLINED",
        title: nt("booking.declined.title"),
        message: nt("booking.declined.message", notifyValues),
        data: { bookingId: updated.id },
        email: {
          subject: emailT("bookingDeclined.subject"),
          html: bookingDeclinedEmailHtml(emailArgs),
          dedupe: [updated.id, "DECLINED"],
        },
      });
    } else if (toStatus === "CANCELLED") {
      await notify({
        userId: recipient.id,
        type: "BOOKING_CANCELLED",
        title: nt("booking.cancelled.title"),
        // The reason travels with the notice: the other side should not
        // have to open the booking to learn why.
        message: nt("booking.cancelled.message", {
          ...notifyValues,
          hasReason: note?.trim() ? "yes" : "no",
          reason: (note ?? "").trim().slice(0, 200),
        }),
        data: { bookingId: updated.id },
        email: {
          subject: emailT("bookingCancelled.subject"),
          html: bookingCancelledEmailHtml({
            ...emailArgs,
            reason: (note ?? "").trim().slice(0, 200),
          }),
          dedupe: [updated.id, "CANCELLED"],
        },
      });

      // Crew-hire (Prompt B7, VIỆC 1) — cancelling a parent booking does
      // NOT cascade to its children. The MUA/Model/Studio already held
      // that slot; auto-cancelling would cost them the job through no
      // fault of their own. Only the child's provider is notified, so
      // they can decide for themselves whether to also cancel.
      for (const child of booking.childBookings) {
        await notify({
          userId: child.providerId,
          type: "BOOKING_CANCELLED",
          title: nt("booking.relatedCancelled.title"),
          message: nt("booking.relatedCancelled.message"),
          data: { bookingId: child.id, relatedBookingId: updated.id },
          email: {
            subject: emailT("bookingRelatedCancelled.subject"),
            html: bookingRelatedCancelledEmailHtml({
              t: emailT,
              serviceName,
              bookingUrl: bookingUrlFor(child.id),
            }),
            dedupe: [child.id, "RELATED_CANCELLED", updated.id],
          },
        });
      }
    } else if (toStatus === "COMPLETED") {
      await notify({
        userId: recipient.id,
        type: "BOOKING_COMPLETED",
        title: nt("booking.completed.title"),
        message: nt("booking.completed.message", notifyValues),
        data: { bookingId: updated.id },
        email: {
          subject: emailT("bookingCompleted.subject"),
          html: bookingCompletedEmailHtml(emailArgs),
          dedupe: [updated.id, "COMPLETED"],
        },
      });
    } else if (toStatus === "NO_SHOW") {
      // Reputational/informational — in-app only, no email.
      await notify({
        userId: recipient.id,
        type: "BOOKING_CANCELLED",
        title: nt("booking.noShow.title"),
        message: nt("booking.noShow.message", notifyValues),
        data: { bookingId: updated.id },
      });
    }
  } else if (toStatus === "EXPIRED") {
    // System-triggered (cron) — no request context, explicit "vi" locale.
    const emailT = await getEmailT("vi");
    const nt = await getNotifyT("vi");
    const serviceName = updated.service?.name ?? nt("fallback.service");
    await notify({
      userId: updated.customerId,
      type: "BOOKING_CANCELLED",
      title: nt("booking.expiredCustomer.title"),
      message: nt("booking.expiredCustomer.message", {
        otherPartyName: partyName(updated.provider),
        serviceName,
      }),
      data: { bookingId: updated.id },
      email: {
        subject: emailT("bookingExpired.subject"),
        html: bookingExpiredEmailHtml({
          t: emailT,
          recipientRole: "customer",
          otherPartyName: partyName(updated.provider),
          serviceName,
          dateLabel: dateLabel(updated.date),
          timeLabel: updated.startTime,
          bookingUrl: bookingUrlFor(updated.id),
        }),
        dedupe: [updated.id, "EXPIRED"],
      },
    });
    await notify({
      userId: updated.providerId,
      type: "BOOKING_CANCELLED",
      title: nt("booking.expiredProvider.title"),
      message: nt("booking.expiredProvider.message", {
        otherPartyName: partyName(updated.customer),
        serviceName,
      }),
      data: { bookingId: updated.id },
    });
  }

  return updated;
}

export async function proposeReschedule({
  bookingId,
  userId,
  date,
  startTime,
  endTime,
}: {
  bookingId: string;
  userId: string;
  date: string;
  startTime: string;
  endTime?: string;
}) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: BOOKING_INCLUDE,
  });
  if (!booking) throw new BookingActionError("Booking not found", 404);

  const isProvider = booking.providerId === userId;
  const isCustomer = booking.customerId === userId;
  if (!isProvider && !isCustomer) {
    throw new BookingActionError(
      "You are not a participant in this booking",
      403,
    );
  }
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    throw new BookingActionError(
      "This booking can no longer be rescheduled",
      400,
    );
  }
  // Nothing checked the proposal itself: a date last week was stored and
  // sent to the other party as a real offer, and accepting it moved the
  // booking into the past. (No 24-hour rule here — two people rearranging
  // an existing booking may agree on tomorrow morning.)
  if (vietnamInstant(date, startTime) <= Date.now()) {
    throw new BookingActionError("The proposed time has already passed", 400);
  }
  if (endTime && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw new BookingActionError(
      "The proposed end time must be after the start",
      400,
    );
  }

  const updated = await db.booking.update({
    where: { id: bookingId },
    data: {
      rescheduleProposedDate: new Date(`${date}T00:00:00.000Z`),
      rescheduleProposedStartTime: startTime,
      rescheduleProposedEndTime: endTime,
      rescheduleProposedBy: userId,
    },
    include: BOOKING_INCLUDE,
  });

  const recipient = isProvider ? updated.customer : updated.provider;
  const actor = isProvider ? updated.provider : updated.customer;
  const emailT = await getEmailT();
  const nt = await getNotifyT();
  const serviceName = updated.service?.name ?? nt("fallback.service");
  const proposedDateLabel = dateLabel(updated.rescheduleProposedDate!);
  await notify({
    userId: recipient.id,
    type: "BOOKING_RESCHEDULE_PROPOSED",
    title: nt("booking.rescheduleProposed.title"),
    message: nt("booking.rescheduleProposed.message", {
      otherPartyName: partyName(actor),
      serviceName,
      dateLabel: proposedDateLabel,
      timeLabel: startTime,
    }),
    data: { bookingId: updated.id },
    email: {
      subject: emailT("bookingRescheduleProposed.subject"),
      html: bookingRescheduleProposedEmailHtml({
        t: emailT,
        otherPartyName: partyName(actor),
        serviceName,
        dateLabel: proposedDateLabel,
        timeLabel: startTime,
        bookingUrl: bookingUrlFor(updated.id),
      }),
      // The proposed slot is part of the event identity — re-proposing a
      // different time is a new notification, not a suppressed duplicate.
      dedupe: [updated.id, "RESCHEDULE_PROPOSED", date, startTime],
    },
  });

  return updated;
}

// Called once a day by /api/cron/booking-reminders. Reminds the customer of
// any CONFIRMED booking scheduled for tomorrow (UTC-anchored date match,
// consistent with the rest of the app) that hasn't been reminded yet —
// `reminderSentAt` makes re-running the cron for the same day a no-op.
export async function sendBookingReminders() {
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const from = new Date(
    Date.UTC(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth(),
      tomorrow.getUTCDate(),
    ),
  );
  const to = new Date(from);
  to.setUTCDate(to.getUTCDate() + 1);

  const bookings = await db.booking.findMany({
    where: {
      status: "CONFIRMED",
      date: { gte: from, lt: to },
      reminderSentAt: null,
    },
    include: BOOKING_INCLUDE,
  });

  // Cron-triggered, no request/cookie context to resolve a locale from —
  // explicit "vi" default (CLAUDE.md rule 10), same as transitionBooking's
  // system-actor (EXPIRED) branch.
  const reminderEmailT = await getEmailT("vi");
  const nt = await getNotifyT("vi");

  for (const booking of bookings) {
    const serviceName = booking.service?.name ?? nt("fallback.service");
    const args = (recipientIsProvider: boolean) => ({
      t: reminderEmailT,
      otherPartyName: partyName(
        recipientIsProvider ? booking.customer : booking.provider,
      ),
      serviceName,
      dateLabel: dateLabel(booking.date),
      timeLabel: booking.startTime,
      bookingUrl: bookingUrlFor(booking.id),
    });
    const message = (recipientIsProvider: boolean) =>
      nt("booking.reminder.message", {
        otherPartyName: partyName(
          recipientIsProvider ? booking.customer : booking.provider,
        ),
        serviceName,
        dateLabel: dateLabel(booking.date),
        timeLabel: booking.startTime,
      });

    await notify({
      userId: booking.customerId,
      type: "BOOKING_REMINDER",
      title: nt("booking.reminder.title"),
      message: message(false),
      data: { bookingId: booking.id },
      email: {
        subject: reminderEmailT("bookingReminder.subject"),
        html: bookingReminderEmailHtml(args(false)),
        // The day is part of the event: a booking moved to another day is
        // owed a reminder for that day too.
        dedupe: [
          booking.id,
          "REMINDER",
          booking.date.toISOString().slice(0, 10),
        ],
      },
    });
    // The provider is not told here any more: their whole day — this booking
    // and anything else on it — arrives as one evening summary and one
    // morning summary (sendScheduleDigests in services/work-calendar.ts).
    // Sending this as well put the same booking in their inbox twice.

    await db.booking.update({
      where: { id: booking.id },
      data: { reminderSentAt: new Date() },
    });
  }

  return bookings.length;
}

// Prompt B7, VIỆC 2 — called hourly by /api/cron/expire-bookings. Moves
// every PENDING booking past its expiresAt to EXPIRED through
// transitionBooking (system actor), so the transition still gets state-
// machine validation, a BookingStatusHistory row, and notifications to
// both parties, same as any other status change.
export async function expireBookings() {
  const due = await db.booking.findMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    select: { id: true },
  });

  for (const booking of due) {
    await transitionBooking({
      bookingId: booking.id,
      toStatus: "EXPIRED",
      actorId: null,
    });
  }

  return due.length;
}

export async function respondToReschedule({
  bookingId,
  userId,
  accept,
}: {
  bookingId: string;
  userId: string;
  accept: boolean;
}) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: BOOKING_INCLUDE,
  });
  if (!booking) throw new BookingActionError("Booking not found", 404);
  if (!booking.rescheduleProposedBy) {
    throw new BookingActionError("No pending reschedule proposal", 400);
  }
  if (booking.rescheduleProposedBy === userId) {
    throw new BookingActionError("Wait for the other party to respond", 400);
  }

  const isProvider = booking.providerId === userId;
  const isCustomer = booking.customerId === userId;
  if (!isProvider && !isCustomer) {
    throw new BookingActionError(
      "You are not a participant in this booking",
      403,
    );
  }

  // Accepting a reschedule moves the slot, so the hold has to move with it —
  // otherwise the database would still be protecting the old window and
  // leaving the new one open to a second booking.
  // The proposal carries a start and, rarely, an end. With no end the
  // session keeps the length it had: the booking's own start-to-end, which
  // is right for a package and for a negotiated F Booking offer alike. This
  // used to keep the OLD end time as it was, so a 09:00–11:00 booking moved
  // to 14:00 read "14:00 – 11:00" on both parties' pages.
  const moved = accept
    ? movedWindow({
        date: booking.rescheduleProposedDate!.toISOString().slice(0, 10),
        startTime: booking.rescheduleProposedStartTime!,
        endTime: booking.rescheduleProposedEndTime,
        previousStart: booking.startTime,
        previousEnd: booking.endTime,
        fallbackMinutes: booking.service?.duration ?? 60,
      })
    : null;
  // Checked again at the moment of saying yes: a proposal can sit unanswered
  // until its time has gone by.
  if (moved && moved.startAt.getTime() <= Date.now()) {
    throw new BookingActionError("The proposed time has already passed", 400);
  }

  const clearedProposal = {
    rescheduleProposedDate: null,
    rescheduleProposedStartTime: null,
    rescheduleProposedEndTime: null,
    rescheduleProposedBy: null,
  };
  let updated;
  try {
    // One transaction: the booking row and its hold move together or not at
    // all. They were two separate writes, booking first — when the new
    // window clashed, the hold stayed put, the caller got "just taken", and
    // the booking had already been rewritten to the time it could not have.
    updated = await db.$transaction(async (tx) => {
      // Answers the proposal that was read above, and only if it is still
      // the one on the table. Unconditional, three presses on "Đồng ý" told
      // the proposer three times; "Đồng ý" and "Từ chối" together moved the
      // booking and reported it declined; and an answer to a proposal the
      // other side had just replaced moved the booking to the old time.
      const answered = await tx.booking.updateMany({
        where: {
          id: bookingId,
          status: booking.status,
          rescheduleProposedBy: booking.rescheduleProposedBy,
          rescheduleProposedDate: booking.rescheduleProposedDate,
          rescheduleProposedStartTime: booking.rescheduleProposedStartTime,
        },
        data: moved
          ? {
              date: booking.rescheduleProposedDate!,
              startTime: booking.rescheduleProposedStartTime!,
              endTime: moved.endTime,
              startAt: moved.startAt,
              endAt: moved.endAt,
              // A day-before reminder already sent was for the old day.
              reminderSentAt: null,
              ...clearedProposal,
            }
          : clearedProposal,
      });
      if (answered.count === 0) {
        throw new BookingActionError("No pending reschedule proposal", 400);
      }
      const row = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: BOOKING_INCLUDE,
      });
      if (moved) {
        await tx.bookingAllocation.updateMany({
          where: { bookingId },
          data: { startAt: moved.startAt, endAt: moved.endAt },
        });
        // The move itself, for the timeline. Not a status change: the
        // status on both sides of the row is the one the booking has.
        await tx.bookingStatusHistory.create({
          data: {
            bookingId,
            fromStatus: booking.status,
            toStatus: booking.status,
            actorId: userId,
            note: rescheduleNote(
              {
                date: booking.date.toISOString().slice(0, 10),
                startTime: booking.startTime,
              },
              {
                date: booking
                  .rescheduleProposedDate!.toISOString()
                  .slice(0, 10),
                startTime: booking.rescheduleProposedStartTime!,
              },
            ),
          },
        });
      }
      return row;
    });
  } catch (error) {
    if (isOverlapViolation(error)) {
      throw new BookingActionError(
        "That new time was just taken — propose another",
        409,
      );
    }
    throw error;
  }

  const proposer =
    booking.rescheduleProposedBy === booking.providerId
      ? updated.provider
      : updated.customer;
  const responder =
    booking.rescheduleProposedBy === booking.providerId
      ? updated.customer
      : updated.provider;
  const emailT = await getEmailT();
  const nt = await getNotifyT();
  const serviceName = updated.service?.name ?? nt("fallback.service");
  const rescheduleArgs = {
    t: emailT,
    otherPartyName: partyName(responder),
    serviceName,
    dateLabel: dateLabel(updated.date),
    timeLabel: updated.startTime,
    bookingUrl: bookingUrlFor(updated.id),
  };
  await notify({
    userId: proposer.id,
    type: accept ? "BOOKING_CONFIRMED" : "BOOKING_DECLINED",
    title: accept
      ? nt("booking.rescheduleAccepted.title")
      : nt("booking.rescheduleDeclined.title"),
    message: accept
      ? nt("booking.rescheduleAccepted.message", { serviceName })
      : nt("booking.rescheduleDeclined.message", { serviceName }),
    data: { bookingId: updated.id },
    email: {
      subject: accept
        ? emailT("bookingRescheduleAccepted.subject")
        : emailT("bookingRescheduleDeclined.subject"),
      html: accept
        ? bookingRescheduleAcceptedEmailHtml(rescheduleArgs)
        : bookingRescheduleDeclinedEmailHtml(rescheduleArgs),
      // The answered proposal is part of the event: a booking can be
      // rescheduled more than once, and the second answer was swallowed
      // as a duplicate of the first.
      dedupe: [
        updated.id,
        accept ? "RESCHEDULE_ACCEPTED" : "RESCHEDULE_DECLINED",
        booking.rescheduleProposedDate!.toISOString().slice(0, 10),
        booking.rescheduleProposedStartTime!,
      ],
    },
  });

  // The provider named this time and the customer has now said yes: there
  // is nothing left for the provider to decide. The booking used to stay
  // PENDING all the same, waiting for the provider to press "Chấp nhận" on
  // a time they had proposed themselves, and it expired after 48 hours if
  // they did not (found 25/11/2026). Recorded as the provider's own
  // confirmation, which is what proposing the time was.
  if (
    accept &&
    booking.status === "PENDING" &&
    booking.rescheduleProposedBy === booking.providerId
  ) {
    try {
      return await transitionBooking({
        bookingId,
        toStatus: "CONFIRMED",
        actorId: booking.providerId,
        note: "Confirmed when the customer agreed to the time the provider proposed",
      });
    } catch (error) {
      // Lost a race with a cancel or an expiry: the move above stands and
      // the status is whatever won. Anything else is a real failure.
      if (!(error instanceof BookingActionError)) throw error;
    }
  }

  return updated;
}
