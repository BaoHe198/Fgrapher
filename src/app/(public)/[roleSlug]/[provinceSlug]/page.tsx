import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

import { WaitlistForm } from "@/components/browse/waitlist-form";
import { ArtistCard } from "@/components/cards/artist-card";
import { db } from "@/lib/db";
import { DISCOVERABLE_ROLES, SLUG_TO_ROLE } from "@/lib/constants";
import { formatRating } from "@/lib/format";
import { formatCurrency, jsonLdScriptProps } from "@/lib/utils";
import { searchProfiles } from "@/services/search";

interface PageProps {
  params: Promise<{ roleSlug: string; provinceSlug: string }>;
}

// Prompt B4, VIỆC 5 — "kênh khách tự nhiên quan trọng nhất": SEO landing
// pages for every (role, province) combination, e.g. /photographer/tp-ho-chi-minh.
//
// Deliberately NOT using generateStaticParams() here: every other page in
// this app reads the locale cookie via next-intl (cookie-based i18n, no
// [locale] URL segment — see CLAUDE.md), which forces per-request dynamic
// rendering. This route was the one exception marked for build-time static
// generation, and that conflicted with the shared layout's cookie read —
// it 500'd in production with a DYNAMIC_SERVER_USAGE digest even though
// the exact same page rendered fine in every other route in the app.
// Rendering dynamically like everything else still gets fully-rendered
// HTML per request (Server Components render server-side either way), so
// SEO crawlers aren't worse off — only the build-time-only CDN pre-render
// is lost.
async function resolveParams(roleSlug: string, provinceSlug: string) {
  const role = SLUG_TO_ROLE[roleSlug];
  // Every role /browse can find, the costume shop included: the sitemap
  // lists /costume-rental/<province> for each province, and all 34 were 404.
  if (!role || !DISCOVERABLE_ROLES.includes(role)) return null;

  const province = await db.province.findUnique({
    where: { code: provinceSlug },
    select: { id: true, code: true, name: true },
  });
  if (!province) return null;

  return { role, province };
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { roleSlug, provinceSlug } = await params;
  const resolved = await resolveParams(roleSlug, provinceSlug);
  if (!resolved) return {};

  const [t, roleT] = await Promise.all([
    getTranslations("publicPages.roleProvinceLanding"),
    getTranslations("role"),
  ]);
  const values = {
    role: roleT(resolved.role),
    province: resolved.province.name,
  };
  const title = t("metaTitle", values);
  // A costume shop takes no bookings and shows no portfolio: it is found,
  // then rented through a chat — its copy says so.
  const description =
    resolved.role === "COSTUME_SHOP"
      ? t("costumeMetaDescription", values)
      : t("metaDescription", values);
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const url = `${baseUrl}/${roleSlug}/${provinceSlug}`;

  return {
    title,
    description,
    alternates: { canonical: `/${roleSlug}/${provinceSlug}` },
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function RoleProvinceLandingPage({ params }: PageProps) {
  const { roleSlug, provinceSlug } = await params;
  const resolved = await resolveParams(roleSlug, provinceSlug);
  if (!resolved) {
    notFound();
  }

  const [t, tBrowse, roleT, result] = await Promise.all([
    getTranslations("publicPages.roleProvinceLanding"),
    getTranslations("publicPages.browse"),
    getTranslations("role"),
    searchProfiles({
      roles: [resolved.role],
      city: resolved.province.code,
      limit: 24,
    }),
  ]);

  const values = {
    role: roleT(resolved.role),
    province: resolved.province.name,
  };
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: t("heading", values),
    description:
      resolved.role === "COSTUME_SHOP"
        ? t("costumeMetaDescription", values)
        : t("metaDescription", values),
    mainEntity: {
      "@type": "ItemList",
      itemListElement: result.data.map((profile, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${baseUrl}/profile/${profile.user.username}`,
        name: profile.displayName ?? profile.user.name ?? undefined,
      })),
    },
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 pb-[72px] sm:px-8 xl:px-12">
      <script {...jsonLdScriptProps(jsonLd)} />

      <h1 className="text-display-md text-text-primary">
        {t("heading", values)}
      </h1>
      <p className="mt-2 max-w-2xl text-body-md text-text-secondary">
        {resolved.role === "COSTUME_SHOP"
          ? t("costumeIntro", values)
          : t("intro", values)}
      </p>

      {result.data.length === 0 ? (
        <div className="mt-12 flex flex-col items-center gap-3 text-center">
          <p className="text-body-lg font-semibold! text-text-primary">
            {t("empty.heading", values)}
          </p>
          <p className="text-body-md text-text-secondary">{t("empty.body")}</p>
          {/* The sentence above invites the visitor to sign up for news of
              this area. The form it refers to was only ever on /browse, so
              here the invitation led nowhere. */}
          <WaitlistForm
            provinceId={resolved.province.id}
            role={resolved.role}
          />
          <Link href="/browse" className="text-text-link hover:underline">
            {t("empty.browseAll")}
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {result.data.map((profile, index) => (
            <ArtistCard
              key={profile.userId}
              // The first card's photo is the largest thing on this page's
              // first screen (two cards across from the sm breakpoint).
              priority={index < 2}
              save={{ profileId: profile.profileId, ownerId: profile.userId }}
              artist={{
                id: profile.userId,
                name:
                  profile.displayName ??
                  profile.user.name ??
                  tBrowse("unnamed"),
                username: profile.user.username ?? "",
                roles: profile.roles.map((role) => roleT(role)),
                city: profile.location,
                rating:
                  profile.avgRating > 0
                    ? formatRating(profile.avgRating)
                    : tBrowse("newBadge"),
                reviews: profile.reviewCount,
                price: profile.priceMin
                  ? tBrowse("priceFrom", {
                      price: formatCurrency(profile.priceMin),
                    })
                  : tBrowse("contactForPricing"),
                avatar: profile.user.avatar ?? undefined,
                media: profile.media,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
