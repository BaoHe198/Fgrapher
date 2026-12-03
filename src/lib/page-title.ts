/**
 * The name a page shows in the browser tab: "<page> — Fgrapher", or
 * "<page> — <section> — Fgrapher" for a tab inside a section (Cài đặt).
 *
 * There is no `title.template` in the root layout (pages append the brand
 * themselves, see app/layout.tsx), so a page that set no title fell back to
 * the home page's. Most of the dashboard and the admin area did: every tab
 * read "Fgrapher — Tìm nghệ sĩ nhiếp ảnh của bạn", and two of them open
 * side by side could not be told apart (sweep of 03/12/2026). Those areas'
 * layouts now carry a fallback of their own, and their pages name
 * themselves through this.
 *
 * A name that already carries the brand is returned as it is, so a
 * catalogue entry written as "Trang của tôi — Fgrapher" is not doubled.
 */
export function tabTitle(name: string, section?: string): string {
  if (name.includes("Fgrapher")) return name;
  return [name, section, "Fgrapher"].filter(Boolean).join(" — ");
}
