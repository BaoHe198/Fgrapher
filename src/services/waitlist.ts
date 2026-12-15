import { getTranslations } from "next-intl/server";
import { createHash, randomBytes } from "node:crypto";

import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { LOCKED_TRANSACTION, lockInTransaction } from "@/lib/db-lock";
import { sendEmail, bookingEmailShell } from "@/lib/email";
import {
  createWaitlistEntrySchema,
  type CreateWaitlistEntryInput,
} from "@/lib/validations/waitlist";

const PREFIX = "waitlist:";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function storedToken(token: string) {
  return PREFIX + createHash("sha256").update(token).digest("hex");
}

function entryWhere({ email, provinceId, role }: CreateWaitlistEntryInput) {
  return {
    email: { equals: email, mode: "insensitive" as const },
    provinceId,
    role,
  };
}

export async function requestWaitlistConfirmation(
  input: CreateWaitlistEntryInput,
) {
  const token = randomBytes(32).toString("hex");
  const identifier = `${PREFIX}${input.email}\n${JSON.stringify(input)}`;
  const issued = await db.$transaction(async (tx) => {
    await lockInTransaction(tx, identifier);
    if (
      await tx.waitlistEntry.findFirst({
        where: { ...entryWhere(input), confirmedAt: { not: null } },
        select: { id: true },
      })
    )
      return false;

    const now = new Date();
    await tx.verificationToken.deleteMany({
      where: { identifier, expires: { lte: now } },
    });
    // Keep delivered links usable until they expire, including if a resend fails.
    await tx.verificationToken.create({
      data: {
        identifier,
        token: storedToken(token),
        expires: new Date(now.getTime() + TOKEN_TTL_MS),
      },
    });
    return true;
  }, LOCKED_TRANSACTION);

  if (issued) {
    const t = await getTranslations({
      locale: "vi",
      namespace: "libServices.email",
    });
    await sendEmail({
      to: input.email,
      subject: "Xác nhận đăng ký nhận thông báo từ Fgrapher",
      html: bookingEmailShell({
        t,
        ctaUrl: appUrl(`/waitlist/confirm?token=${token}`),
        heading: "Xác nhận đăng ký nhận thông báo",
        body: "Xác nhận để nhận thông báo khi có nhà cung cấp phù hợp tại khu vực bạn chọn. Liên kết có hiệu lực 24 giờ.",
        ctaLabel: "Xác nhận đăng ký",
      }),
      sensitive: true,
      idempotencyKey: storedToken(token),
    });
  }
}

export async function confirmWaitlistEntry(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  const key = storedToken(token);
  return db.$transaction(async (tx) => {
    const record = await tx.verificationToken.findUnique({
      where: { token: key },
    });
    if (!record || !record.identifier.startsWith(PREFIX)) return false;

    await lockInTransaction(tx, record.identifier);
    const consumed = await tx.verificationToken.deleteMany({
      where: { token: key, expires: { gt: new Date() } },
    });
    if (consumed.count !== 1) return false;

    const input = createWaitlistEntrySchema.safeParse(
      JSON.parse(record.identifier.slice(record.identifier.indexOf("\n") + 1)),
    );
    if (!input.success) return false;
    const province = await tx.province.findUnique({
      where: { id: input.data.provinceId },
      select: { id: true },
    });
    if (!province) return false;
    const confirmedAt = new Date();
    const existing = await tx.waitlistEntry.findFirst({
      where: entryWhere(input.data),
      orderBy: [
        { confirmedAt: { sort: "desc", nulls: "last" } },
        { id: "asc" },
      ],
      select: { id: true, confirmedAt: true },
    });
    if (!existing) {
      await tx.waitlistEntry.create({ data: { ...input.data, confirmedAt } });
    } else if (!existing.confirmedAt) {
      await tx.waitlistEntry.update({
        where: { id: existing.id },
        data: { confirmedAt },
      });
    }
    await tx.verificationToken.deleteMany({
      where: { identifier: record.identifier },
    });
    return true;
  }, LOCKED_TRANSACTION);
}
