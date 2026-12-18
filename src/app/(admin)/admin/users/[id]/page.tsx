"use client";

import type {
  BookingStatus,
  Role,
  Subscription,
  SubscriptionStatus,
  User,
  UserRole,
} from "@prisma/client";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useParams } from "next/navigation";
import { startTransition, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  CLOSED_ACCOUNT_RETENTION_DAYS,
  closedAccountErasureDate,
  type RestoreBlockReason,
} from "@/lib/account/closure";
import { PAID_ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/format";

function defaultExpiryDate() {
  const d = new Date();
  d.setMonth(d.getMonth() + 12);
  return d.toISOString().slice(0, 10);
}

// As served by /api/admin/users/[id]: no password hash, no identity
// documents (see ADMIN_USER_OMIT / ADMIN_ROLE_OMIT in services/admin.ts).
type UserDetail = Omit<User, "passwordHash"> & {
  roles: (Pick<UserRole, "id" | "role" | "active"> & {
    subscription: Subscription | null;
  })[];
  bookingsAsCustomer: { id: string; status: BookingStatus }[];
  bookingsAsProvider: { id: string; status: BookingStatus }[];
  // See getRoleChangeOptions in services/role-change-requests.ts.
  roleChange: {
    currentRole: Role;
    targets: Role[];
    upcomingBookings: number;
  } | null;
  // Null while the account is in use (services/closed-accounts.ts).
  closure: {
    anonymised: boolean;
    restoreBlockedBy: RestoreBlockReason | null;
  } | null;
};

const SUB_STATUS_VARIANT: Record<
  SubscriptionStatus,
  "warning" | "success" | "neutral" | "destructive"
> = {
  ACTIVE: "success",
  TRIALING: "success",
  PAST_DUE: "warning",
  CANCELLED: "destructive",
  EXPIRED: "destructive",
};

export default function AdminUserDetailPage() {
  const t = useTranslations("accountFlows.admin.userDetail");
  const locale = useLocale();
  const roleT = useTranslations("role");
  const params = useParams<{ id: string }>();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [notes, setNotes] = useState("");
  const [violationReason, setViolationReason] = useState("");
  const [planRole, setPlanRole] = useState<Role>(PAID_ROLES[0]);
  const [planName, setPlanName] = useState("FREE");
  const [planExpiresAt, setPlanExpiresAt] = useState(defaultExpiryDate());
  const [planNote, setPlanNote] = useState("");
  const [newRole, setNewRole] = useState<Role | "">("");

  const load = () => {
    fetch(`/api/admin/users/${params.id}`)
      .then((res) => res.json())
      .then((body) => {
        startTransition(() => {
          if (body.data) {
            setUser(body.data);
            setNotes(body.data.adminNotes ?? "");
            // Preselect the role the account actually holds, so a plan for
            // a studio isn't saved against "Nhiếp ảnh gia" by default.
            const paidRole = (body.data.roles as UserDetail["roles"]).find(
              (r) => r.active && PAID_ROLES.includes(r.role),
            );
            if (paidRole) setPlanRole(paidRole.role);
            setNewRole("");
          }
          setIsLoading(false);
        });
      });
  };

  useEffect(() => {
    load();
    // `load` is a fresh closure every render but only truly depends on
    // params.id — re-fetches exactly when navigating to a different user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  const runAction = async (action: string, extra?: Record<string, unknown>) => {
    setBusy(true);
    const res = await fetch(`/api/admin/users/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    }).catch(() => null);
    setBusy(false);
    setSuspendOpen(false);
    // It used to report success whatever happened.
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      toast.add({ title: body?.message ?? t("actionFailed"), type: "error" });
      return;
    }
    toast.add({ title: t("updatedToast"), type: "success" });
    setIsLoading(true);
    load();
  };

  const assignPlan = async () => {
    if (!planName.trim() || !planExpiresAt) return;
    await runAction("assign_plan", {
      role: planRole,
      plan: planName.trim(),
      expiresAt: new Date(planExpiresAt).toISOString(),
      note: planNote.trim() || undefined,
    });
    setPlanNote("");
  };

  // Only an admin changes a provider role (owner decision, 18/12/2026).
  // The service refuses while upcoming bookings remain; the page says so
  // before the admin tries.
  const changeRole = async () => {
    if (!user?.roleChange || !newRole) return;
    const confirmed = confirm(
      t("changeRole.confirm", {
        from: roleT(user.roleChange.currentRole),
        to: roleT(newRole),
      }),
    );
    if (!confirmed) return;
    await runAction("change_role", { toRole: newRole });
  };

  if (isLoading || !user) {
    return <DetailSkeleton />;
  }

  const bookingsTotal = user.bookingsAsProvider.length;
  const completed = user.bookingsAsProvider.filter(
    (b) => b.status === "COMPLETED",
  ).length;
  const cancelled = user.bookingsAsProvider.filter(
    (b) => b.status === "CANCELLED" || b.status === "DECLINED",
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/admin/users"
        className="flex w-fit items-center gap-1.5 text-body-sm font-semibold! text-text-secondary"
      >
        <ArrowLeft className="size-4" />
        {t("backToUsers")}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-display-md text-text-primary">
          {user.name ?? user.firstName ?? user.email}
        </h1>
        {user.isSuspended ? (
          <Badge variant="destructive">{t("suspendedBadge")}</Badge>
        ) : null}
        {user.isVerified ? (
          <Badge variant="success">{t("verifiedBadge")}</Badge>
        ) : null}
        {user.closure ? (
          <Badge variant="destructive">
            {user.closure.anonymised ? t("anonymisedBadge") : t("closedBadge")}
          </Badge>
        ) : null}
      </div>

      {user.closure && user.deletedAt ? (
        // A closed account: the everyday actions make no sense on it. What
        // can still be done is restoring it, within the retention window.
        <Card className="flex flex-col gap-3">
          <p className="text-body-sm text-text-secondary">
            {user.closure.anonymised
              ? t("anonymisedNotice")
              : t("closedNotice", {
                  closedOn: formatDate(user.deletedAt, locale),
                  erasedOn: formatDate(
                    closedAccountErasureDate(new Date(user.deletedAt)),
                    locale,
                  ),
                })}
          </p>
          {user.closure.anonymised ? null : user.closure.restoreBlockedBy ===
            null ? (
            <Button
              size="sm"
              variant="accent"
              className="w-fit"
              disabled={busy}
              onClick={() => {
                if (confirm(t("restoreConfirm"))) {
                  runAction("restore");
                }
              }}
            >
              {t("restoreAccount")}
            </Button>
          ) : user.closure.restoreBlockedBy === "window_passed" ||
            user.closure.restoreBlockedBy === "deletion_requested" ? (
            <p className="text-body-sm text-text-tertiary">
              {t(`restoreBlocked.${user.closure.restoreBlockedBy}`, {
                days: CLOSED_ACCOUNT_RETENTION_DAYS,
              })}
            </p>
          ) : null}
        </Card>
      ) : (
        <div className="flex flex-wrap gap-2">
          {user.isSuspended ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => runAction("unsuspend")}
            >
              {t("unsuspend")}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => setSuspendOpen(true)}
            >
              {t("suspend")}
            </Button>
          )}
          {!user.isVerified ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => runAction("verify")}
            >
              {t("verifyAccount")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  t("deleteConfirm", { days: CLOSED_ACCOUNT_RETENTION_DAYS }),
                )
              ) {
                runAction("delete");
              }
            }}
          >
            {t("deleteAccount")}
          </Button>
        </div>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTab value="overview">{t("tabs.overview")}</TabsTab>
          <TabsTab value="billing">{t("tabs.billing")}</TabsTab>
          <TabsTab value="bookings">{t("tabs.bookings")}</TabsTab>
        </TabsList>

        <TabsPanel value="overview" className="mt-4">
          <div className="flex flex-col gap-4">
            <Card
              padding={false}
              className="flex flex-col divide-y divide-border-subtle"
            >
              {[
                [t("fields.email"), user.email],
                [t("fields.username"), user.username ?? "—"],
                [t("fields.location"), user.location ?? "—"],
                [t("fields.joined"), formatDate(user.createdAt, locale)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5"
                >
                  <span className="shrink-0 text-body-sm whitespace-nowrap text-text-tertiary">
                    {label}
                  </span>
                  <span className="min-w-0 text-right text-body-md break-words text-text-primary">
                    {value}
                  </span>
                </div>
              ))}
            </Card>

            <Card className="flex flex-col gap-2">
              <span className="text-body-sm font-semibold! text-text-primary">
                {t("violations.heading")}
              </span>
              <span className="text-body-sm text-text-secondary">
                {t("violations.count", { count: user.violationPoints })}
              </span>
              {/* Deliberately a separate act from rejecting a photo, taken
                  after the admin has contacted the provider — see
                  services/admin.ts's addViolationPoint. */}
              <span className="text-body-sm text-text-tertiary">
                {user.violationPoints >= 2
                  ? t("violations.nextWillSuspend")
                  : t("violations.hint")}
              </span>
              <Textarea
                rows={2}
                placeholder={t("violations.reasonPlaceholder")}
                aria-label={t("violations.reasonPlaceholder")}
                value={violationReason}
                onChange={(e) => setViolationReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  className="w-fit"
                  disabled={busy || !violationReason.trim()}
                  onClick={() =>
                    runAction("add_violation", { reason: violationReason })
                  }
                >
                  {t("violations.add")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-fit"
                  disabled={busy || user.violationPoints === 0}
                  onClick={() =>
                    runAction("clear_violations", {
                      reason: violationReason || undefined,
                    })
                  }
                >
                  {t("violations.clear")}
                </Button>
              </div>
            </Card>

            <Card className="flex flex-col gap-2">
              <span className="text-body-sm font-semibold! text-text-primary">
                {t("adminNotesLabel")}
              </span>
              <Textarea
                rows={3}
                aria-label={t("adminNotesLabel")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <Button
                size="sm"
                variant="secondary"
                className="w-fit"
                disabled={busy}
                onClick={() => runAction("notes", { notes })}
              >
                {t("saveNotes")}
              </Button>
            </Card>
          </div>
        </TabsPanel>

        <TabsPanel value="billing" className="mt-4">
          {user.roleChange ? (
            <Card className="mb-4 flex flex-col gap-3">
              <span className="text-body-sm font-semibold! text-text-primary">
                {t("changeRole.title")}
              </span>
              <p className="text-body-sm text-text-secondary">
                {t("changeRole.current", {
                  role: roleT(user.roleChange.currentRole),
                })}
              </p>
              {user.roleChange.upcomingBookings > 0 ? (
                <p className="rounded-[var(--fg-radius-md)] bg-warning-bg p-3 text-body-sm text-warning">
                  {t("changeRole.blocked", {
                    count: user.roleChange.upcomingBookings,
                  })}
                </p>
              ) : (
                <p className="rounded-[var(--fg-radius-md)] bg-warning-bg p-3 text-body-sm text-warning">
                  {t("changeRole.warning", {
                    role: roleT(user.roleChange.currentRole),
                  })}
                </p>
              )}
              <NativeSelect
                label={t("changeRole.newRole")}
                value={newRole}
                onChange={(v) => setNewRole(v as Role | "")}
                disabled={user.roleChange.upcomingBookings > 0}
                options={[
                  { value: "", label: t("changeRole.placeholder") },
                  ...user.roleChange.targets.map((role) => ({
                    value: role,
                    label: roleT(role),
                  })),
                ]}
              />
              <Button
                size="sm"
                variant="destructive"
                className="w-fit"
                disabled={
                  busy || !newRole || user.roleChange.upcomingBookings > 0
                }
                onClick={changeRole}
              >
                {t("changeRole.submit")}
              </Button>
            </Card>
          ) : null}
          <Card className="mb-4 flex flex-col gap-3">
            <span className="text-body-sm font-semibold! text-text-primary">
              {t("manualPlan.title")}
            </span>
            <p className="text-body-sm text-text-secondary">
              {t("manualPlan.hint")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <NativeSelect
                label={t("manualPlan.role")}
                value={planRole}
                onChange={(v) => setPlanRole(v as Role)}
                options={PAID_ROLES.map((role) => ({
                  value: role,
                  label: roleT(role),
                }))}
              />
              <Input
                label={t("manualPlan.name")}
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
              />
              <DateField
                label={t("manualPlan.expiresAt")}
                value={planExpiresAt}
                onChange={setPlanExpiresAt}
              />
            </div>
            <Textarea
              placeholder={t("manualPlan.notePlaceholder")}
              aria-label={t("manualPlan.notePlaceholder")}
              rows={2}
              value={planNote}
              onChange={(e) => setPlanNote(e.target.value)}
            />
            <Button
              size="sm"
              variant="accent"
              className="w-fit"
              disabled={busy || !planName.trim() || !planExpiresAt}
              onClick={assignPlan}
            >
              {t("manualPlan.save")}
            </Button>
          </Card>

          <div className="flex flex-col gap-3">
            {user.roles.length === 0 ? (
              <p className="text-body-sm text-text-secondary">{t("noRoles")}</p>
            ) : (
              user.roles.map((ur) => (
                <Card key={ur.id} className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-body-md font-semibold! text-text-primary">
                      {roleT(ur.role)}
                    </span>
                    <span className="text-body-sm text-text-secondary">
                      {ur.active ? t("activeRole") : t("inactiveRole")}
                    </span>
                    {ur.subscription?.currentPeriodEnd ? (
                      <span className="text-body-sm text-text-tertiary">
                        {t("manualPlan.until", {
                          plan: ur.subscription.plan ?? "",
                          date: formatDate(
                            ur.subscription.currentPeriodEnd,
                            locale,
                          ),
                        })}
                      </span>
                    ) : null}
                  </div>
                  {ur.subscription ? (
                    <Badge variant={SUB_STATUS_VARIANT[ur.subscription.status]}>
                      {t(`subscriptionStatus.${ur.subscription.status}`)}
                    </Badge>
                  ) : (
                    <Badge variant="neutral">{t("noSubscription")}</Badge>
                  )}
                </Card>
              ))
            )}
          </div>
        </TabsPanel>

        <TabsPanel value="bookings" className="mt-4">
          <div className="grid grid-cols-3 gap-4">
            <Card className="flex flex-col gap-1">
              <span className="text-body-sm text-text-tertiary">
                {t("asProvider")}
              </span>
              <span className="text-heading-lg text-text-primary">
                {bookingsTotal}
              </span>
            </Card>
            <Card className="flex flex-col gap-1">
              <span className="text-body-sm text-text-tertiary">
                {t("completionRate")}
              </span>
              <span className="text-heading-lg text-text-primary">
                {bookingsTotal > 0
                  ? Math.round((completed / bookingsTotal) * 100)
                  : 0}
                %
              </span>
            </Card>
            <Card className="flex flex-col gap-1">
              <span className="text-body-sm text-text-tertiary">
                {t("cancellationRate")}
              </span>
              <span className="text-heading-lg text-text-primary">
                {bookingsTotal > 0
                  ? Math.round((cancelled / bookingsTotal) * 100)
                  : 0}
                %
              </span>
            </Card>
          </div>
          <p className="mt-3 text-body-sm text-text-secondary">
            {t("bookingsSummary", {
              customerCount: user.bookingsAsCustomer.length,
              providerCount: bookingsTotal,
            })}
          </p>
        </TabsPanel>
      </Tabs>

      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("suspendDialogTitle")}</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder={t("suspendReasonPlaceholder")}
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSuspendOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={!suspendReason.trim() || busy}
              onClick={() => runAction("suspend", { reason: suspendReason })}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {t("suspend")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
