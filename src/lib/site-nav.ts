import { ROLE_SLUGS } from "@/lib/constants";

/**
 * Which of the site header's links a page belongs to.
 *
 * The header used to mark a link only on its exact address. One level down
 * (a province's photo spots, a product in Chợ F, a new request) no section
 * was marked at all, and the one link in the row that was always drawn dark,
 * "Bảng điều khiển", read as the selected one (owner's screenshots,
 * 02/12/2026). A section now owns every page under its address, and a few
 * that live elsewhere but belong to it.
 *
 * Pure: no React, so the rule is unit-tested on its own, and the desktop row
 * and the phone menu ask the same question.
 */

/** Pages outside a link's own address that are still part of its section. */
const ALSO_IN_SECTION: Record<string, string[]> = {
  // "Nhiếp ảnh gia tại <tỉnh>": the same list as Tìm kiếm F, as a page.
  "/browse": Object.values(ROLE_SLUGS).map((slug) => `/${slug}`),
  // The basket and paying for it are steps of shopping in Chợ F.
  "/shop": ["/cart", "/checkout"],
  // Two dashboard pages that sit at the top level (they have the dashboard's
  // menu beside them, see lib/dashboard-nav.ts).
  "/dashboard": ["/saved", "/moodboard"],
};

const inPath = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * Is `pathname` the page `href` leads to, or a page inside its section?
 *
 * Matches on whole path segments: "/shop" owns "/shop/abc", not
 * "/shopping". The home page owns only itself.
 */
export function isSiteLinkActive(href: string, pathname: string): boolean {
  const path = href.split(/[?#]/)[0] || "/";
  if (path === "/") return pathname === "/";
  return [path, ...(ALSO_IN_SECTION[path] ?? [])].some((prefix) =>
    inPath(pathname, prefix),
  );
}
