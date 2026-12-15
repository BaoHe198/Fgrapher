export const CSP_NONCE_HEADER = "x-fgrapher-csp-nonce";

export function contentSecurityPolicy(nonce?: string) {
  const isDev = process.env.NODE_ENV === "development";
  const isLocalHttp = process.env.NEXTAUTH_URL?.startsWith("http://localhost");
  return `
  default-src 'self';
  script-src 'self' ${nonce ? `'nonce-${nonce}'` : ""}${isDev ? " 'unsafe-eval'" : ""};
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https://res.cloudinary.com https://api.cloudinary.com https://lh3.googleusercontent.com https://images.unsplash.com https://i.ytimg.com https://i.vimeocdn.com https://api.maptiler.com https://tiles.openfreemap.org;
  media-src 'self' blob: https://res.cloudinary.com;
  frame-src https://www.youtube-nocookie.com https://player.vimeo.com;
  font-src 'self' data:;
  connect-src 'self' https://api.cloudinary.com https://api.maptiler.com https://tiles.openfreemap.org https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io;
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
  ${isLocalHttp ? "" : "upgrade-insecure-requests;"}
`
    .replace(/\s{2,}/g, " ")
    .trim();
}
