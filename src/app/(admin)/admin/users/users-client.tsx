"use client";

import { ListSkeleton } from "@/components/ui/skeleton";
import type { Role, User, UserRole } from "@prisma/client";
import { MoveHorizontal, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { formatDate } from "@/lib/format";
import { LoadFailed } from "@/components/ui/load-failed";
import { apiGet } from "@/lib/api-get";

export type AdminUserRow = User & { roles: Pick<UserRole, "role">[] };

export function AdminUsersClient({
  initialUsers,
}: {
  /** The unfiltered first page, as GET /api/admin/users returns it. */
  initialUsers: AdminUserRow[];
}) {
  const t = useTranslations("accountFlows.admin.users");
  const locale = useLocale();
  const roleT = useTranslations("role");
  const ROLE_OPTIONS = [
    { value: "", label: t("allRoles") },
    ...(
      [
        "PHOTOGRAPHER",
        "VIDEOGRAPHER",
        "MAKEUP_ARTIST",
        "STUDIO",
        "CAMERA_SHOP",
        "COSTUME_SHOP",
        "MODEL",
        "CUSTOMER",
        "ADMIN",
      ] as Role[]
    ).map((r) => ({ value: r, label: roleT(r) })),
  ];
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  // "closed" lists deactivated accounts, the ones that can still be
  // restored from their detail page.
  const [status, setStatus] = useState("");
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Bumped by "Thử lại" to run the load again.
  const [attempt, setAttempt] = useState(0);
  const isFirstRun = useRef(true);

  useEffect(() => {
    // The first view came with the page (page.tsx read it on the server);
    // only a filter the admin has touched since needs a request.
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    startTransition(() => setIsLoading(true));
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    const timeout = setTimeout(() => {
      apiGet<AdminUserRow[]>(`/api/admin/users?${params.toString()}`).then(
        (body) => {
          startTransition(() => {
            if (body) setUsers(body.data ?? []);
            setLoadFailed(body === null);
            setIsLoading(false);
          });
        },
      );
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, role, status, attempt]);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-display-md text-text-primary">{t("title")}</h1>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-tertiary" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="pl-9"
          />
        </div>
        <NativeSelect
          value={role}
          onChange={setRole}
          options={ROLE_OPTIONS}
          aria-label={t("roleFilterLabel")}
          className="w-48"
        />
        <NativeSelect
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: t("statusFilterLive") },
            { value: "closed", label: t("statusFilterClosed") },
          ]}
          aria-label={t("statusFilterLabel")}
          className="w-48"
        />
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : loadFailed ? (
        <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <>
          {/* Card below already scrolls its own overflow (no document-
              width leak) — this is purely the missing visual cue QA
              flagged: at 320px only ~1-2 of 5 columns are visible with
              nothing indicating the rest scrolls into view. */}
          <div className="flex items-center gap-1.5 text-body-sm text-text-tertiary sm:hidden">
            <MoveHorizontal className="size-4" />
            {t("scrollHint")}
          </div>
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-body-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-text-tertiary">
                  <th className="px-5 py-3">{t("table.name")}</th>
                  <th className="px-3 py-3">{t("table.email")}</th>
                  <th className="px-3 py-3">{t("table.roles")}</th>
                  <th className="px-3 py-3">{t("table.joined")}</th>
                  <th className="px-3 py-3">{t("table.status")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-border-subtle last:border-b-0 hover:bg-bg-sunken"
                  >
                    <td className="px-5 py-3">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-semibold text-text-primary underline-offset-2 hover:underline"
                      >
                        {user.name ?? user.firstName ?? "—"}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-text-secondary">
                      {user.email}
                    </td>
                    <td className="px-3 py-3 text-text-secondary">
                      {/* The role that says what someone does first,
                          CUSTOMER — which every account has — last. The
                          database order put it first on some rows and last
                          on others, so the column had to be read, not
                          scanned. */}
                      {[...user.roles]
                        .sort(
                          (a, b) =>
                            Number(a.role === "CUSTOMER") -
                            Number(b.role === "CUSTOMER"),
                        )
                        .map((r) => roleT(r.role))
                        .join(", ") || "—"}
                    </td>
                    <td className="px-3 py-3 text-text-secondary">
                      {formatDate(user.createdAt, locale)}
                    </td>
                    <td className="px-3 py-3">
                      {user.deletedAt ? (
                        <Badge variant="destructive">{t("statusClosed")}</Badge>
                      ) : user.isSuspended ? (
                        <Badge variant="destructive">
                          {t("statusSuspended")}
                        </Badge>
                      ) : user.isVerified ? (
                        <Badge variant="success">{t("statusVerified")}</Badge>
                      ) : (
                        <Badge variant="neutral">{t("statusActive")}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.length === 0 ? (
              <p className="px-5 py-8 text-center text-body-sm text-text-secondary">
                {t("empty")}
              </p>
            ) : null}
          </Card>
        </>
      )}
    </div>
  );
}
