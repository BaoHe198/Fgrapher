import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { Role } from "@prisma/client";

import { shouldMarkRead } from "@/hooks/polling-policy";
import {
  addMemberRefusal,
  autoGroupMemberIds,
  bookingHasGroupChat,
  canSeeMessage,
  decodeGroupSystemMessage,
  directMessageRefusal,
  encodeGroupSystemMessage,
  GROUP_CHAT_MAX_MEMBERS,
  groupMemberRole,
  groupUnreadSince,
  isCustomerOnly,
  removeMemberRefusal,
} from "@/lib/messaging/rules";

// Owner decisions, task 54 (18/12/2026): who may message whom one to one,
// and who may be in, join and leave a booking's "Nhóm trao đổi".

const active = (roles: Role[]) => ({
  roles,
  isSuspended: false,
  deletedAt: null,
});
const customer = active(["CUSTOMER"]);
const photographer = active(["CUSTOMER", "PHOTOGRAPHER"]);
const costumeShop = active(["CUSTOMER", "COSTUME_SHOP"]);
const admin = active(["CUSTOMER", "ADMIN"]);
const suspended = { ...photographer, isSuspended: true };
const deleted = { ...photographer, deletedAt: new Date("2026-12-01") };

describe("one-to-one messaging", () => {
  it("a customer-only account is one with no provider, shop or admin role", () => {
    assert.equal(isCustomerOnly(["CUSTOMER"]), true);
    assert.equal(isCustomerOnly([]), true);
    assert.equal(isCustomerOnly(["CUSTOMER", "MODEL"]), false);
    assert.equal(isCustomerOnly(["CUSTOMER", "COSTUME_SHOP"]), false);
    assert.equal(isCustomerOnly(["CUSTOMER", "CAMERA_SHOP"]), false);
    assert.equal(isCustomerOnly(["CUSTOMER", "ADMIN"]), false);
  });

  it("refuses customer to customer", () => {
    assert.equal(
      directMessageRefusal(customer, customer),
      "customer_to_customer",
    );
  });

  it("allows providers and shops with anyone", () => {
    assert.equal(directMessageRefusal(customer, photographer), null);
    assert.equal(directMessageRefusal(photographer, customer), null);
    assert.equal(directMessageRefusal(customer, costumeShop), null);
    assert.equal(directMessageRefusal(photographer, photographer), null);
  });

  it("refuses a suspended or deleted recipient", () => {
    assert.equal(
      directMessageRefusal(customer, suspended),
      "recipient_unavailable",
    );
    assert.equal(
      directMessageRefusal(photographer, deleted),
      "recipient_unavailable",
    );
  });

  it("lets an admin write to anyone, suspended accounts included", () => {
    assert.equal(directMessageRefusal(admin, suspended), null);
    assert.equal(directMessageRefusal(admin, customer), null);
    assert.equal(directMessageRefusal(customer, admin), null);
  });
});

describe("which bookings have a group chat", () => {
  it("accepted or past acceptance only", () => {
    assert.equal(bookingHasGroupChat("CONFIRMED", true), true);
    assert.equal(bookingHasGroupChat("COMPLETED", true), true);
    assert.equal(bookingHasGroupChat("NO_SHOW", true), true);
    assert.equal(bookingHasGroupChat("CANCELLED", true), true);
    assert.equal(bookingHasGroupChat("CANCELLED", false), false);
    assert.equal(bookingHasGroupChat("PENDING", false), false);
    assert.equal(bookingHasGroupChat("DECLINED", false), false);
    assert.equal(bookingHasGroupChat("EXPIRED", false), false);
  });
});

describe("automatic group members", () => {
  const person = (id: string, extra = {}) => ({
    id,
    isSuspended: false,
    deletedAt: null,
    ...extra,
  });

  it("customer, provider, then accepted crew — no one twice", () => {
    const ids = autoGroupMemberIds({
      customer: person("c"),
      provider: person("p"),
      crew: [
        { status: "CONFIRMED", provider: person("mua") },
        { status: "COMPLETED", provider: person("model") },
        { status: "PENDING", provider: person("pending") },
        { status: "DECLINED", provider: person("declined") },
        { status: "CANCELLED", provider: person("cancelled") },
        { status: "CONFIRMED", provider: person("mua") },
      ],
    });
    assert.deepEqual(ids, ["c", "p", "mua", "model"]);
  });

  it("leaves out suspended and deleted accounts", () => {
    const ids = autoGroupMemberIds({
      customer: person("c", { deletedAt: new Date() }),
      provider: person("p"),
      crew: [
        { status: "CONFIRMED", provider: person("x", { isSuspended: true }) },
      ],
    });
    assert.deepEqual(ids, ["p"]);
  });

  it("knows each member's place in the group", () => {
    const booking = { customerId: "c", providerId: "p" };
    assert.equal(groupMemberRole("c", booking, ["k"]), "customer");
    assert.equal(groupMemberRole("p", booking, ["k"]), "provider");
    assert.equal(groupMemberRole("k", booking, ["k"]), "crew");
    assert.equal(groupMemberRole("f", booking, ["k"]), "added");
    assert.equal(groupMemberRole("c", null, []), "added");
  });
});

describe("adding to a group", () => {
  const base = {
    via: "email" as const,
    target: { isSuspended: false, deletedAt: null, isActiveMember: false },
    blockedEitherWay: false,
    activeMemberCount: 3,
    hasAcceptedBookingWithTarget: false,
  };

  it("the customer and the main provider add by email; nobody else", () => {
    assert.equal(addMemberRefusal({ ...base, adderRole: "customer" }), null);
    assert.equal(addMemberRefusal({ ...base, adderRole: "provider" }), null);
    assert.equal(
      addMemberRefusal({ ...base, adderRole: "crew" }),
      "not_allowed",
    );
    assert.equal(
      addMemberRefusal({ ...base, adderRole: "added" }),
      "not_allowed",
    );
  });

  it("only the customer brings in a provider they booked, and only one who accepted", () => {
    const booked = { ...base, via: "booked_provider" as const };
    assert.equal(
      addMemberRefusal({ ...booked, adderRole: "customer" }),
      "not_booked",
    );
    assert.equal(
      addMemberRefusal({
        ...booked,
        adderRole: "customer",
        hasAcceptedBookingWithTarget: true,
      }),
      null,
    );
    assert.equal(
      addMemberRefusal({
        ...booked,
        adderRole: "provider",
        hasAcceptedBookingWithTarget: true,
      }),
      "not_allowed",
    );
  });

  it("refuses unknown, suspended and deleted accounts alike", () => {
    for (const target of [
      null,
      { ...base.target, isSuspended: true },
      { ...base.target, deletedAt: new Date() },
    ]) {
      assert.equal(
        addMemberRefusal({ ...base, adderRole: "customer", target }),
        "not_found",
      );
    }
  });

  it("refuses a block either way, a member already in, and a full group", () => {
    assert.equal(
      addMemberRefusal({
        ...base,
        adderRole: "customer",
        blockedEitherWay: true,
      }),
      "blocked",
    );
    assert.equal(
      addMemberRefusal({
        ...base,
        adderRole: "customer",
        target: { ...base.target, isActiveMember: true },
      }),
      "already_member",
    );
    assert.equal(
      addMemberRefusal({
        ...base,
        adderRole: "provider",
        activeMemberCount: GROUP_CHAT_MAX_MEMBERS,
      }),
      "group_full",
    );
    assert.equal(
      addMemberRefusal({
        ...base,
        adderRole: "provider",
        activeMemberCount: GROUP_CHAT_MAX_MEMBERS - 1,
      }),
      null,
    );
  });
});

describe("removing and leaving", () => {
  const remove = (
    actorRole: Parameters<typeof removeMemberRefusal>[0]["actorRole"],
    targetRole: Parameters<typeof removeMemberRefusal>[0]["targetRole"],
    targetCrewActive = false,
    same = false,
  ) =>
    removeMemberRefusal({
      actorId: "a",
      actorRole,
      targetId: same ? "a" : "b",
      targetRole,
      targetCrewActive,
    });

  it("the customer and the main provider remove added members", () => {
    assert.equal(remove("customer", "added"), null);
    assert.equal(remove("provider", "added"), null);
  });

  it("but not each other", () => {
    assert.equal(remove("customer", "provider"), "not_allowed");
    assert.equal(remove("provider", "customer"), "not_allowed");
  });

  it("nor crew while their hire is active", () => {
    assert.equal(remove("provider", "crew", true), "crew_active");
    assert.equal(remove("provider", "crew", false), null);
  });

  it("other members remove nobody", () => {
    assert.equal(remove("crew", "added"), "not_allowed");
    assert.equal(remove("added", "added"), "not_allowed");
  });

  it("anyone but the two who run the group may leave", () => {
    assert.equal(remove("added", "added", false, true), null);
    assert.equal(remove("crew", "crew", true, true), null);
    assert.equal(remove("customer", "customer", false, true), "cannot_leave");
    assert.equal(remove("provider", "provider", false, true), "cannot_leave");
  });
});

describe("history visibility", () => {
  const added = new Date("2026-12-18T10:00:00Z");

  it("a member added 'from now on' sees nothing older", () => {
    assert.equal(canSeeMessage(new Date("2026-12-18T09:59:59Z"), added), false);
    assert.equal(canSeeMessage(added, added), true);
    assert.equal(canSeeMessage(new Date("2026-12-18T11:00:00Z"), added), true);
  });

  it("a member with the full history sees everything", () => {
    assert.equal(canSeeMessage(new Date("2020-01-01"), null), true);
  });

  it("unread counts start at what was read, joined, or may be seen", () => {
    const joinedAt = new Date("2026-12-18T10:00:00Z");
    const readAt = new Date("2026-12-18T12:00:00Z");
    assert.equal(
      groupUnreadSince({
        lastReadAt: null,
        joinedAt,
        historyVisibleFrom: null,
      }),
      joinedAt,
    );
    assert.equal(
      groupUnreadSince({
        lastReadAt: readAt,
        joinedAt,
        historyVisibleFrom: joinedAt,
      }),
      readAt,
    );
    const later = new Date("2026-12-18T13:00:00Z");
    assert.equal(
      groupUnreadSince({
        lastReadAt: readAt,
        joinedAt,
        historyVisibleFrom: later,
      }),
      later,
    );
  });

  it("system lines round-trip and reject anything else", () => {
    const content = encodeGroupSystemMessage({ event: "added", targetId: "u" });
    assert.deepEqual(decodeGroupSystemMessage(content), {
      event: "added",
      targetId: "u",
    });
    assert.equal(decodeGroupSystemMessage("Xin chào"), null);
    assert.equal(decodeGroupSystemMessage('{"event":"hack"}'), null);
  });
});

describe("a group's read-marking", () => {
  const me = "me";
  const thread = [
    { id: "1", senderId: "a", readAt: null },
    { id: "2", senderId: me, readAt: null },
    { id: "3", senderId: "b", readAt: null },
  ];

  it("marks once per newer message from someone else, not every poll", () => {
    // Group messages never get readAt, so the direct-chat test alone would
    // send a PATCH every two seconds.
    assert.equal(shouldMarkRead(thread, me, null), true);
    assert.equal(shouldMarkRead(thread, me, "3"), false);
    assert.equal(shouldMarkRead(thread, me, "1"), true);
    assert.equal(shouldMarkRead([thread[1]], me, null), false);
  });
});

describe("every read path honours a member's history limit", () => {
  const messaging = readFileSync("src/services/messaging.ts", "utf8");

  it("message list, preview and unread counts", () => {
    assert.match(
      messaging,
      /createdAt: \{ gte: membership\.historyVisibleFrom \}/,
    );
    assert.match(
      messaging,
      /canSeeMessage\(newest\.createdAt, row\.historyVisibleFrom\)/,
    );
    assert.match(messaging, /createdAt: \{ gt: groupUnreadSince\(member\) \}/);
  });

  it("a member who left reads nothing", () => {
    assert.match(messaging, /if \(!participant \|\| participant\.leftAt\)/);
  });

  it("a booking group is never mistaken for a pair's direct thread", () => {
    const fn = messaging.slice(
      messaging.indexOf("export async function getOrCreateConversation"),
    );
    assert.equal(
      (
        fn.match(
          /kind: "DIRECT",\s*participants: \{ some: \{ userId: otherUserId \} \}/g,
        ) ?? []
      ).length,
      2,
    );
  });
});

describe("group chats in the data-subject paths", () => {
  const compliance = readFileSync("src/services/compliance.ts", "utf8");
  const exportBody = compliance.slice(
    compliance.indexOf("export async function exportUserData("),
    compliance.indexOf("export async function requestDataExport("),
  );
  const deletionBody = compliance.slice(
    compliance.indexOf("export async function processDeletion("),
  );

  it("the export carries group memberships and the messages sent there", () => {
    assert.match(exportBody, /kind: "BOOKING_GROUP"/);
    assert.match(exportBody, /groupChats:/);
  });

  it("the export carries the one-to-one messages they wrote", () => {
    assert.match(exportBody, /kind: "DIRECT"/);
    assert.match(exportBody, /directMessagesSent,/);
  });

  it("deletion takes their group messages and memberships", () => {
    assert.match(
      deletionBody,
      /OR: \[\{ senderId: userId \}, \{ receiverId: userId \}\]/,
    );
    assert.match(
      deletionBody,
      /db\.conversationParticipant\.deleteMany\(\{ where: \{ userId \} \}\)/,
    );
    assert.match(deletionBody, /where: \{ addedById: userId \}/);
  });
});
