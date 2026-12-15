import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";

import { SuspendedAccountNotice } from "@/components/auth/suspended-account-notice";
import { ScopedMessages } from "@/components/providers/scoped-messages";
import { requireAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { AuthError, loadAccountStatus } from "@/lib/auth-helpers";
import { getAdminQueueCounts } from "@/services/admin";
import { tabTitle } from "@/lib/page-title";

import { AdminSidebar, MobileAdminSidebar } from "./admin-sidebar";

// The area's own fallback title. Without it a page here that names no title
// took the home page's ("Fgrapher — Tìm nghệ sĩ nhiếp ảnh của bạn").
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sharedComponents.dashboardNav.items");
  return { title: tabTitle(t("admin")) };
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Same live isSuspended/deletedAt check and same reasoning as
  // (dashboard)/layout.tsx — checked explicitly here, BEFORE
  // requireAdmin() (which calls requireAuth(), which now throws the same
  // generic 401 for this case too), specifically so this can render
  // SuspendedAccountNotice instead of redirect("/login?callbackUrl=/admin").
  // That redirect used to be fine because it only ever fired for "no
  // session at all" — but it shares src/proxy.ts's edge middleware with
  // every other route, which bounces a request to /login right back out
  // whenever it still finds a valid (if now-suspended) JWT, an infinite
  // loop for a suspended admin visiting /admin (confirmed for the
  // dashboard's identical case; same root cause here).
  const session = await auth();
  if (session?.user) {
    // loadAccountStatus is the lookup requireAdmin() below would make
    // anyway; asking through it means the question goes to the database once.
    const user = await loadAccountStatus(session.user.id);
    if (!user || user.isSuspended || user.deletedAt) {
      return (
        <ScopedMessages scope="admin">
          <SuspendedAccountNotice />
        </ScopedMessages>
      );
    }
  }

  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login?callbackUrl=/admin");
    }
    // Authenticated but not an admin — 404, not a redirect, so this
    // doesn't confirm to a logged-in non-admin that /admin/* is even a
    // real section of the app.
    notFound();
  }

  const [t, queueCounts] = await Promise.all([
    getTranslations("accountFlows.admin.layout"),
    getAdminQueueCounts(),
  ]);

  return (
    <ScopedMessages scope="admin">
      <div className="flex min-h-dvh flex-col bg-bg-sunken">
        {/* bg-inverse, not neutral-900: the neutral scale flips in dark mode,
          which turned this bar light grey under white text. */}
        <div className="flex h-11 items-center gap-2 border-b border-white/5 bg-bg-inverse px-4 text-body-sm font-semibold! text-gold-50">
          <span className="rounded-[4px] bg-[hsl(6_70%_46%)] px-1.5 py-0.5 text-meta font-bold! tracking-[0.12em] text-white uppercase">
            {t("badge")}
          </span>
          <span className="hidden truncate text-green-200 sm:inline">
            {t("subtitle")}
          </span>
          <Link
            href="/dashboard"
            className="ml-auto inline-flex h-full items-center whitespace-nowrap text-green-200 hover:text-gold-50"
          >
            {t("exitAdmin")}
          </Link>
        </div>

        <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8">
          <div className="mb-4 lg:hidden">
            <MobileAdminSidebar counts={queueCounts} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_1fr]">
            <aside className="hidden lg:block">
              <AdminSidebar counts={queueCounts} />
            </aside>
            {/* The one main landmark of the admin pages — there was none, so
              screen readers had no "skip to content" target here. */}
            <main id="main-content" className="min-w-0">
              {children}
            </main>
          </div>
        </div>
      </div>
    </ScopedMessages>
  );
}
