import { contentSecurityPolicy } from "./src/lib/content-security-policy";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Validates process.env against src/lib/env.ts's schema at config-load
// time (before the app boots), so a missing required variable fails the
// build/dev-server startup immediately with a clear message instead of
// surfacing as a confusing runtime error the first time something reads
// process.env directly.
import "./src/lib/env";

const cloudinaryCloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=()",
  },
  // No `preload` — that's a long-lived commitment to a public browser list
  // that's slow to reverse. Plain HSTS is still enforced by every browser
  // that's ever seen this header from this origin over HTTPS.
  {
    key: "Strict-Transport-Security",
    value: "max-age=15552000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  // No "X-Powered-By: Next.js" on every response: it tells a scanner which
  // framework (and so which advisories) to try, and nobody else anything.
  poweredByHeader: false,
  images: {
    // next/image refuses to optimize an external URL unless its host is
    // explicitly allow-listed here — without this, every Cloudinary-hosted
    // avatar/portfolio/product image would 400 the moment real Cloudinary
    // credentials are configured (this environment has none yet, so the
    // gap has stayed silent so far; see CLAUDE.md's Cloudinary note).
    remotePatterns: [
      ...(cloudinaryCloud && /^[a-z0-9_-]+$/i.test(cloudinaryCloud)
        ? [
            {
              protocol: "https" as const,
              hostname: "res.cloudinary.com",
              pathname: `/${cloudinaryCloud}/image/upload/**`,
            },
          ]
        : []),
      { protocol: "https", hostname: "lh3.googleusercontent.com" }, // Google OAuth avatars
      { protocol: "https", hostname: "images.unsplash.com" }, // landing-page hero + seeded portfolio photos
      { protocol: "https", hostname: "i.ytimg.com" }, // poster frame of a linked YouTube video
    ],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
