"use client";

import type { Role, VerificationStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { FeatureIcon } from "@/components/icons/feature-icons";
import { NavMotionIcon } from "@/components/icons/nav-motion-icons";
import { ServiceIcon } from "@/components/icons/service-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { PAID_ROLES, SELLER_ROLES } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface VerificationInfo {
  role: Role;
  verificationStatus: VerificationStatus;
  verificationRejectedReason: string | null;
}

interface PendingRoleChangeRequest {
  id: string;
  fromRole: Role;
  toRole: Role;
}

const VERIFICATION_VARIANT: Record<
  VerificationStatus,
  "success" | "warning" | "destructive" | "neutral"
> = {
  UNVERIFIED: "neutral",
  PENDING: "warning",
  VERIFIED: "success",
  REJECTED: "destructive",
};

// Keys of the role descriptions already written for the role picker.
const ROLE_DESCRIPTION_KEY: Record<Role, string> = {
  PHOTOGRAPHER: "photographer",
  VIDEOGRAPHER: "videographer",
  MAKEUP_ARTIST: "makeupArtist",
  STUDIO: "studio",
  CAMERA_SHOP: "cameraShop",
  COSTUME_SHOP: "costumeShop",
  MODEL: "model",
  CUSTOMER: "customer",
  ADMIN: "customer",
};

// A role under the icon the rest of the site shows it by; the two that
// are not services get the account's and the admin's own.
function RoleIcon({ role, className }: { role: Role; className?: string }) {
  const icon = cn(
    "size-7 shrink-0 [--fg-icon-bg:var(--surface-card)]",
    className,
  );
  if (role === "CUSTOMER")
    return <NavMotionIcon name="account" className={icon} />;
  if (role === "ADMIN") return <FeatureIcon name="admin" className={icon} />;
  return <ServiceIcon role={role} className={icon} />;
}

export function RolesSettings({
  currentRoles,
  verifications,
  marketplaceEnabled,
  pendingRoleChangeRequest,
}: {
  currentRoles: Role[];
  verifications: VerificationInfo[];
  marketplaceEnabled: boolean;
  pendingRoleChangeRequest: PendingRoleChangeRequest | null;
}) {
  const roleT = useTranslations("role");
  const t = useTranslations("dashboardSettings.roles");
  const roleSelectionT = useTranslations("uiKit.roleSelectionForm.roles");
  const registerT = useTranslations("accountFlows.register");
  const router = useRouter();
  // The page reads roles from the session token, which only re-reads the
  // database once a minute (lib/auth.ts SESSION_SYNC_MS). Without forcing
  // that re-read, the success toast showed while the list kept the old
  // role for up to a minute.
  const { update: updateSession } = useSession();
  // The success toast waits for the refreshed list to render, so the
  // message and the change appear together.
  const [isRefreshing, startRefresh] = useTransition();
  const pendingToast = useRef<string | null>(null);
  useEffect(() => {
    if (isRefreshing || !pendingToast.current) return;
    toast.add({ title: pendingToast.current, type: "success" });
    pendingToast.current = null;
  }, [isRefreshing]);
  const syncRoles = async (successTitle: string) => {
    try {
      // The argument matters: update() with none is a plain GET that just
      // re-reads the cached token; any payload makes it a POST, which runs
      // the jwt callback with trigger "update" and re-reads the roles.
      await updateSession({});
    } catch {
      // The change itself succeeded; the token catches up within a minute.
    }
    pendingToast.current = successTitle;
    startRefresh(() => router.refresh());
  };
  const [activatingRole, setActivatingRole] = useState<Role | null>(null);
  const [removingRole, setRemovingRole] = useState<Role | null>(null);
  const [changeRequestRole, setChangeRequestRole] = useState<Role | null>(null);
  const [changeRequestTarget, setChangeRequestTarget] = useState<Role | "">("");
  const [changeRequestReason, setChangeRequestReason] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  // A model accepts the content guidelines before the role is theirs, here
  // as at sign-up. Never pre-ticked; one tick each for the two ways in
  // (adding the role, asking to change to it).
  const [modelGuidelinesAccepted, setModelGuidelinesAccepted] = useState(false);
  const [changeGuidelinesAccepted, setChangeGuidelinesAccepted] =
    useState(false);
  const activeRoles = currentRoles.filter((r) => r !== "CUSTOMER");
  // MVP scope decision — one provider role per account (CLAUDE.md): once
  // an account already holds one, hide the option to add another entirely
  // rather than letting them pick a second. The API route enforces this
  // too, this is just so the option never shows up to begin with.
  // Product-only shops stay hidden while Chợ F is disabled.
  const availableRoles =
    activeRoles.length > 0
      ? []
      : PAID_ROLES.filter(
          (r) =>
            !currentRoles.includes(r) &&
            (marketplaceEnabled || !SELLER_ROLES.includes(r)),
        );
  const verificationByRole = new Map(verifications.map((v) => [v.role, v]));

  const activateRole = async (role: Role) => {
    setActivatingRole(role);
    try {
      const res = await fetch("/api/users/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roles: [role],
          ...(role === "MODEL"
            ? { acceptedContentGuidelines: modelGuidelinesAccepted }
            : {}),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.add({
          title: body.message ?? t("activateFailed"),
          type: "error",
        });
        return;
      }
      await syncRoles(t("activated", { role: roleT(role) }));
    } catch {
      toast.add({ title: t("activateFailed"), type: "error" });
    } finally {
      setActivatingRole(null);
    }
  };

  // MVP-stage-only: undoing a self-activated role is allowed as long as
  // it's never been verified — once VERIFIED, removal has to go through
  // an admin like everything else billing-adjacent while
  // BILLING_ENABLED=false. The API enforces this too; this is just the UI
  // gate.
  const removeRole = async (role: Role) => {
    if (!window.confirm(t("removeRoleConfirm", { role: roleT(role) }))) return;
    setRemovingRole(role);
    try {
      const res = await fetch(`/api/users/roles/${role}`, { method: "DELETE" });
      const body = await res.json();
      if (!res.ok) {
        toast.add({ title: body.message ?? t("removeFailed"), type: "error" });
        return;
      }
      await syncRoles(t("removed", { role: roleT(role) }));
    } catch {
      toast.add({ title: t("removeFailed"), type: "error" });
    } finally {
      setRemovingRole(null);
    }
  };

  const openChangeRequestDialog = (role: Role) => {
    setChangeRequestRole(role);
    setChangeRequestTarget("");
    setChangeRequestReason("");
    setChangeGuidelinesAccepted(false);
  };

  const submitRoleChangeRequest = async () => {
    if (!changeRequestTarget) return;
    setIsSubmittingRequest(true);
    try {
      const res = await fetch("/api/users/role-change-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toRole: changeRequestTarget,
          reason: changeRequestReason.trim() || undefined,
          ...(changeRequestTarget === "MODEL"
            ? { acceptedContentGuidelines: changeGuidelinesAccepted }
            : {}),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.add({
          title: body.message ?? t("changeRequestFailed"),
          type: "error",
        });
        return;
      }
      toast.add({ title: t("changeRequestSubmitted"), type: "success" });
      setChangeRequestRole(null);
      router.refresh();
    } catch {
      toast.add({ title: t("changeRequestFailed"), type: "error" });
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const changeRequestTargetOptions = changeRequestRole
    ? PAID_ROLES.filter(
        (r) =>
          r !== changeRequestRole &&
          (marketplaceEnabled || !SELLER_ROLES.includes(r)),
      )
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <span className="text-caption-upper tracking-[0.12em] text-text-tertiary">
          {t("yourRoles")}
        </span>

        <Card className="fg-icon-hover flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <RoleIcon role="CUSTOMER" />
            <div>
              <p className="text-body-md font-semibold! text-text-primary">
                {t("customer")}
              </p>
              <p className="text-body-sm text-text-secondary">
                {t("alwaysFree")}
              </p>
            </div>
          </div>
          <Badge variant="success">{t("active")}</Badge>
        </Card>

        {activeRoles.map((role) => {
          const verification = verificationByRole.get(role);
          const verificationBadge = verification
            ? {
                label: t(
                  `verificationBadge.${verification.verificationStatus}`,
                ),
                variant: VERIFICATION_VARIANT[verification.verificationStatus],
              }
            : null;
          const needsVerification =
            verification?.verificationStatus === "UNVERIFIED" ||
            verification?.verificationStatus === "REJECTED";
          const canRemove = verification?.verificationStatus !== "VERIFIED";
          const isRemoving = removingRole === role;

          return (
            <Card key={role} className="fg-icon-hover flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <RoleIcon role={role} />
                  <p className="text-body-md font-semibold! text-text-primary">
                    {roleT(role)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="success">{t("active")}</Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    nativeButton={false}
                    render={<Link href="/dashboard/settings/billing" />}
                  >
                    {t("manage")}
                  </Button>
                  {canRemove ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger"
                      disabled={removingRole !== null || isRefreshing}
                      onClick={() => removeRole(role)}
                    >
                      {isRemoving ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      {t("removeRole")}
                    </Button>
                  ) : pendingRoleChangeRequest?.fromRole === role ? (
                    <Badge variant="warning">
                      {t("pendingRequestBadge", {
                        role: roleT(pendingRoleChangeRequest.toRole),
                      })}
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openChangeRequestDialog(role)}
                    >
                      {t("requestRoleChange")}
                    </Button>
                  )}
                </div>
              </div>

              {verificationBadge ? (
                <div className="flex items-center justify-between border-t border-border-subtle pt-3">
                  <div className="flex flex-col gap-0.5">
                    <Badge variant={verificationBadge.variant}>
                      {verificationBadge.label}
                    </Badge>
                    {verification?.verificationStatus === "REJECTED" &&
                    verification.verificationRejectedReason ? (
                      <span className="text-body-sm text-text-secondary">
                        {verification.verificationRejectedReason}
                      </span>
                    ) : null}
                  </div>
                  {needsVerification ? (
                    <Button
                      size="sm"
                      variant="accent"
                      nativeButton={false}
                      render={
                        <Link href={`/onboarding/verification?role=${role}`} />
                      }
                    >
                      {t("verifyIdentity")}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      {availableRoles.length > 0 ? (
        <div className="flex flex-col gap-3">
          <span className="text-caption-upper tracking-[0.12em] text-text-tertiary">
            {t("addRole")}
          </span>
          {/* The one-provider-role rule was enforced (the list vanishes
              once a role is active) but never stated, so it only surfaced
              as a surprise. */}
          <p className="-mt-1 text-body-sm text-text-secondary">
            {t("oneProviderRoleNote")}
          </p>
          {/* flex-row: Card is flex-col by default, so these meant-to-be rows
              rendered as seven tall centred stacks, each with the same gold
              button — ~950px of competing calls to action and not a word on
              what any role does. One line each now, with its description, and
              a quieter button. */}
          {availableRoles.map((role) => {
            const isActivating = activatingRole === role;
            return (
              // The button sits beside the name, not beside the whole
              // block, so the description gets the full width on phones
              // instead of wrapping into a narrow column next to it.
              <Card
                key={role}
                className="fg-icon-hover flex-row items-start gap-3"
              >
                <RoleIcon role={role} className="mt-0.5" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 text-body-md font-semibold! text-text-primary">
                      {roleT(role)}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="shrink-0"
                      disabled={
                        activatingRole !== null ||
                        isRefreshing ||
                        (role === "MODEL" && !modelGuidelinesAccepted)
                      }
                      onClick={() => activateRole(role)}
                    >
                      {isActivating ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      {t("activate")}
                    </Button>
                  </div>
                  <p className="text-body-sm text-text-secondary">
                    {roleSelectionT(
                      `${ROLE_DESCRIPTION_KEY[role]}.description`,
                    )}
                  </p>
                  {role === "MODEL" ? (
                    <Checkbox
                      checked={modelGuidelinesAccepted}
                      onCheckedChange={(checked) =>
                        setModelGuidelinesAccepted(checked === true)
                      }
                      label={
                        <>
                          {registerT("contentGuidelinesConfirm")}
                          <Link
                            href="/guidelines"
                            target="_blank"
                            className="text-text-link hover:underline"
                          >
                            {registerT("contentGuidelinesLink")}
                          </Link>
                        </>
                      }
                    />
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      <Dialog
        open={changeRequestRole !== null}
        onOpenChange={(open) => {
          if (!open) setChangeRequestRole(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {changeRequestRole
                ? t("requestRoleChangeDialogTitle", {
                    role: roleT(changeRequestRole),
                  })
                : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            {/* Approval removes the old role's profile outright — albums,
                photos and service packages with it (services/
                role-change-requests.ts). Removing an unverified role warns
                about that; this dialog, for the verified providers who
                have the most to lose, said nothing (found 19/11/2026). */}
            {changeRequestRole ? (
              <p className="rounded-[var(--fg-radius-md)] bg-warning-bg p-3 text-body-sm text-warning">
                {t("requestRoleChangeWarning", {
                  role: roleT(changeRequestRole),
                })}
              </p>
            ) : null}
            <NativeSelect
              label={t("requestRoleChangeTargetLabel")}
              value={changeRequestTarget}
              onChange={(value) => setChangeRequestTarget(value as Role | "")}
              options={[
                { value: "", label: t("requestRoleChangeTargetPlaceholder") },
                ...changeRequestTargetOptions.map((r) => ({
                  value: r,
                  label: roleT(r),
                })),
              ]}
            />
            <Textarea
              placeholder={t("requestRoleChangeReasonPlaceholder")}
              rows={3}
              value={changeRequestReason}
              onChange={(e) => setChangeRequestReason(e.target.value)}
            />
            {changeRequestTarget === "MODEL" ? (
              <Checkbox
                checked={changeGuidelinesAccepted}
                onCheckedChange={(checked) =>
                  setChangeGuidelinesAccepted(checked === true)
                }
                label={
                  <>
                    {registerT("contentGuidelinesConfirm")}
                    <Link
                      href="/guidelines"
                      target="_blank"
                      className="text-text-link hover:underline"
                    >
                      {registerT("contentGuidelinesLink")}
                    </Link>
                  </>
                }
              />
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setChangeRequestRole(null)}
            >
              {t("requestRoleChangeCancel")}
            </Button>
            <Button
              variant="accent"
              disabled={
                !changeRequestTarget ||
                isSubmittingRequest ||
                (changeRequestTarget === "MODEL" && !changeGuidelinesAccepted)
              }
              onClick={submitRoleChangeRequest}
            >
              {isSubmittingRequest ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {t("requestRoleChangeSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
