import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { NOTIFICATION_POLICY } from "@/lib/notifications";
import { newFollowerNotificationId } from "@/services/follows";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

describe("new follower notification", () => {
  it("is one row per follower, per person followed, per Vietnam day", () => {
    const morning = new Date("2026-12-15T01:00:00Z"); // 08:00 in Vietnam
    const evening = new Date("2026-12-15T15:00:00Z"); // 22:00 in Vietnam
    const nextDay = new Date("2026-12-15T18:00:00Z"); // 01:00 the 16th
    assert.equal(
      newFollowerNotificationId("a", "b", morning),
      newFollowerNotificationId("a", "b", evening),
    );
    assert.notEqual(
      newFollowerNotificationId("a", "b", evening),
      newFollowerNotificationId("a", "b", nextDay),
    );
    assert.notEqual(
      newFollowerNotificationId("a", "b", morning),
      newFollowerNotificationId("c", "b", morning),
    );
  });

  it("is in-app only and governed by the newFollower toggle", () => {
    assert.equal(NOTIFICATION_POLICY.NEW_FOLLOWER.email, "none");
    assert.equal(NOTIFICATION_POLICY.NEW_FOLLOWER.inApp, true);
    assert.equal(NOTIFICATION_POLICY.NEW_FOLLOWER.preferenceKey, "newFollower");
  });

  it("is sent through notify(), only for a follow that was just created", () => {
    const service = read("src/services/follows.ts");
    assert.match(service, /db\.follow\.create\(/);
    assert.match(
      service,
      /isUniqueViolation\(error\)\) return \{ created: false \}/,
    );
    assert.match(service, /await notify\(\{[\s\S]*type: "NEW_FOLLOWER"/);
    assert.doesNotMatch(service, /email:/);
  });

  it("the follow route goes through the service", () => {
    const route = read("src/app/api/follows/route.ts");
    assert.match(
      route,
      /followUser\(session\.user\.id, parsed\.data\.userId\)/,
    );
    assert.doesNotMatch(route, /db\.follow\.(upsert|create)\(/);
  });
});
