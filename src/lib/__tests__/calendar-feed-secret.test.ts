import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";

import {
  calendarFeedTokenHash,
  decryptCalendarFeedToken,
  encryptCalendarFeedToken,
} from "@/lib/account/calendar-feed-secret";

it("encrypts calendar credentials with unique ciphertext and authenticates them", () => {
  const token = randomBytes(32).toString("base64url");
  const stored = encryptCalendarFeedToken(token);
  assert.ok(!stored.includes(token));
  assert.notEqual(stored, encryptCalendarFeedToken(token));
  assert.equal(decryptCalendarFeedToken(stored), token);
  assert.notEqual(calendarFeedTokenHash(token), token);

  const damaged = Buffer.from(stored.slice("encrypted:".length), "base64url");
  damaged[damaged.length - 1] ^= 1;
  assert.throws(() =>
    decryptCalendarFeedToken("encrypted:" + damaged.toString("base64url")),
  );
});
