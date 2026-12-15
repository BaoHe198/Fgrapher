import assert from "node:assert/strict";
import { it } from "node:test";

import { getNewPasswordSchema } from "@/lib/validations/auth";

it("applies the 72-byte bcrypt boundary to UTF-8 passwords", () => {
  const schema = getNewPasswordSchema();
  const multibyte = String.fromCodePoint(0x1f600);
  assert.equal(schema.safeParse("Aa12" + multibyte.repeat(17)).success, true);
  assert.equal(schema.safeParse("Aa12" + multibyte.repeat(18)).success, false);
  assert.equal(schema.safeParse("password").success, false);
});
