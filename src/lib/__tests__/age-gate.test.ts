import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MAX_PLAUSIBLE_AGE,
  isAtLeast18,
  isPlausibleBirthDate,
} from "@/lib/account/age-gate";
import {
  getCompleteProfileSchema,
  getRegisterSchema,
} from "@/lib/validations/auth";

const t = (key: string) => key;

function yearsAgo(years: number): Date {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date;
}

describe("birth date bounds", () => {
  it("refuses a birth year no living person has", () => {
    assert.equal(isPlausibleBirthDate(new Date("1850-01-01")), false);
    assert.equal(isPlausibleBirthDate(yearsAgo(MAX_PLAUSIBLE_AGE + 1)), false);
  });

  it("accepts an ordinary adult and the oldest plausible age", () => {
    assert.equal(isPlausibleBirthDate(new Date("1990-05-20")), true);
    assert.equal(isPlausibleBirthDate(yearsAgo(MAX_PLAUSIBLE_AGE)), true);
    assert.equal(isAtLeast18(new Date("1990-05-20")), true);
  });

  it("refuses an unparseable date", () => {
    assert.equal(isPlausibleBirthDate(new Date("not a date")), false);
  });
});

describe("register and complete-profile schemas", () => {
  const registration = {
    name: "Nguyễn Văn A",
    email: "a@example.com",
    password: "Matkhau123",
    accountType: "customer" as const,
    roles: [],
    consentService: true,
    consentMarketing: false,
    consentAnalytics: false,
  };

  it("flags an absurd birth year on the date-of-birth field", () => {
    const parsed = getRegisterSchema(t).safeParse({
      ...registration,
      dateOfBirth: "1850-01-01",
    });
    assert.equal(parsed.success, false);
    const issue = parsed.error?.issues.find(
      (entry) => entry.message === "dateOfBirthImplausible",
    );
    assert.deepEqual(issue?.path, ["dateOfBirth"]);
  });

  it("still accepts a normal adult", () => {
    const parsed = getRegisterSchema(t).safeParse({
      ...registration,
      dateOfBirth: "1990-05-20",
    });
    assert.equal(parsed.success, true);
  });

  it("applies the same bound when an OAuth account completes its profile", () => {
    const parsed = getCompleteProfileSchema(t).safeParse({
      dateOfBirth: "1850-01-01",
      consentService: true,
      consentMarketing: false,
      consentAnalytics: false,
    });
    assert.equal(parsed.success, false);
    assert.ok(
      parsed.error?.issues.some(
        (entry) => entry.message === "dateOfBirthImplausible",
      ),
    );
  });
});
