import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const PREFIX = "encrypted:";
const validToken = /^[A-Za-z0-9_-]{43}$/;
export const isCalendarFeedToken = (token: string) => validToken.test(token);

function key() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret)
    throw new Error("NEXTAUTH_SECRET is required for calendar feeds");
  return Buffer.from(
    hkdfSync("sha256", secret, "", "fgrapher/calendar-feed/v1", 32),
  );
}

export function calendarFeedTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function encryptCalendarFeedToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return (
    PREFIX +
    Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url")
  );
}

export function decryptCalendarFeedToken(value: string) {
  if (!value.startsWith(PREFIX))
    throw new Error("Calendar feed record is not encrypted");
  const bytes = Buffer.from(value.slice(PREFIX.length), "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    bytes.subarray(0, 12),
  );
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([
    decipher.update(bytes.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}
