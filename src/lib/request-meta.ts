import { isIP } from "node:net";

/**
 * Who sent a request, as far as the proxy headers say — for rate-limit
 * buckets and for the IP / user agent stored with consent and audit
 * records. Best-effort only: never use it to authorize anything.
 */

// A self-hosted ingress must overwrite its dedicated client-IP header.
export function getRequestIp(request: Request): string | undefined {
  const header =
    process.env.VERCEL === "1"
      ? "x-vercel-forwarded-for"
      : process.env.TRUSTED_CLIENT_IP_HEADER?.trim() ||
        (process.env.NODE_ENV === "production" ? undefined : "x-forwarded-for");
  if (!header || !/^[a-z0-9-]+$/i.test(header)) return undefined;

  const value = request.headers.get(header)?.split(",")[0]?.trim();
  return value && isIP(value) ? value : undefined;
}

export function getRequestMeta(request: Request): {
  ipAddress: string | undefined;
  userAgent: string | undefined;
} {
  return {
    ipAddress: getRequestIp(request),
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}
