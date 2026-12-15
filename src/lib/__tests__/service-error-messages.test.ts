import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  SERVICE_ERROR_KEYS,
  serviceErrorKey,
} from "@/lib/errors/service-messages";
import vi from "@/messages/vi.json";
import en from "@/messages/en.json";

const ERROR_CLASSES =
  "ReviewError|MessagingError|PostError|ProductReviewError|StockAlertError|VerificationError";

describe("service error messages", () => {
  it("every message those services throw has a translation", () => {
    const thrown = new Set<string>();
    const dir = "src/services";
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".ts")) continue;
      const text = readFileSync(join(dir, name), "utf8");
      // The whole argument list, so a message picked by a ternary
      // (reviews.ts, posts.ts, product-reviews.ts) is seen too. A literal
      // with no space is a code ("blocked"), not a message.
      for (const call of text.matchAll(
        new RegExp(`new (?:${ERROR_CLASSES})\\(([\\s\\S]*?)\\);`, "g"),
      )) {
        for (const literal of call[1].matchAll(/"([^"]+)"|`([^`]+)`/g)) {
          const message = literal[1] ?? literal[2];
          if (message.includes(" ")) thrown.add(message);
        }
      }
    }
    assert.ok(thrown.size > 20, "found the thrown messages");
    for (const message of thrown) {
      assert.ok(
        serviceErrorKey(message),
        `no translation key for "${message}"`,
      );
    }
  });

  it("every key exists in both languages", () => {
    const viKeys = vi.apiMessages.serviceErrors as Record<string, string>;
    const enKeys = en.apiMessages.serviceErrors as Record<string, string>;
    for (const key of [...Object.values(SERVICE_ERROR_KEYS), "unknown"]) {
      assert.ok(viKeys[key], `vi missing ${key}`);
      assert.ok(enKeys[key], `en missing ${key}`);
    }
  });
});
