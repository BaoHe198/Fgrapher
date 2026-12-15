#!/usr/bin/env node
// Guards destructive Prisma commands (db:reset, db:push) from ever running
// against a database that isn't explicitly known to be safe.
//
// Supabase's pooled connection string hostname (aws-0-<region>.pooler.
// supabase.com) is SHARED infrastructure across every project in a region —
// the dev and production databases resolve to the identical host. The only
// thing that actually distinguishes one project from another is the
// username, which embeds the project ref: postgres.<project-ref>. So this
// checks the ref, not the host.
//
// This is an allow-list, not a block-list: anything not explicitly listed
// below is refused, including the production database — no further edit is
// needed here to protect prod, since its ref simply isn't on the list.
//
// The production project now exists (Supabase ref `mplyshxbtzovpexjhkoh`,
// wired into Vercel Production + the local-only `.env.production`). It is
// deliberately NOT added below: db:reset / db:push must never run against
// it. Migrations reach prod only via `prisma migrate deploy` in CI on
// merge to master — see docs/MIGRATIONS.md.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const SAFE_DB_REFS = new Set(["oikhakndcpezqaxpakzv"]);

export function requireSafeDatabase() {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  if (
    process.env.APP_ENV === "production" ||
    process.env.VERCEL_ENV === "production"
  ) {
    throw new Error("This database command is disabled in production.");
  }
  const urls = [process.env.DATABASE_URL, process.env.DIRECT_URL].filter(
    Boolean,
  );
  if (
    !process.env.DATABASE_URL ||
    !urls.every((url) => {
      try {
        const parsed = new URL(url);
        if (
          parsed.protocol !== "postgresql:" &&
          parsed.protocol !== "postgres:"
        )
          return false;
        const ref = parsed.hostname.endsWith(".pooler.supabase.com")
          ? /^postgres\.([a-z0-9]+)$/.exec(parsed.username)?.[1]
          : /^db\.([a-z0-9]+)\.supabase\.co$/.exec(parsed.hostname)?.[1];
        return SAFE_DB_REFS.has(ref);
      } catch {
        return false;
      }
    })
  ) {
    throw new Error(
      "Both database connections must point to the allow-listed development database.",
    );
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  requireSafeDatabase();
}
