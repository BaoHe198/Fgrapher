"use client";

import { BadgeCheck, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { useLocale, useTranslations } from "next-intl";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { PhoneVerifyDialog } from "@/components/modals/phone-verify-dialog";
import { CLOSED_ACCOUNT_RETENTION_DAYS } from "@/lib/account/closure";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { useMounted } from "@/hooks/use-mounted";
import { setLocale } from "@/i18n/actions";
import { routing } from "@/i18n/routing";

interface AccountSettingsFormProps {
  initialEmail: string;
  /** An email change waiting for its confirmation link. */
  initialPendingEmail: string | null;
  initialPhone: string | null;
  initialPhoneVerified: boolean;
}

const LANGUAGE_NAMES: Record<(typeof routing.locales)[number], string> = {
  en: "English",
  vi: "Tiếng Việt",
};

export function AccountSettingsForm({
  initialEmail,
  initialPendingEmail,
  initialPhone,
  initialPhoneVerified,
}: AccountSettingsFormProps) {
  const router = useRouter();
  const mounted = useMounted();
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const [, startTransition] = useTransition();
  const t = useTranslations("dashboardSettings.account");

  const [email, setEmail] = useState(initialEmail);
  const [pendingEmail, setPendingEmail] = useState(initialPendingEmail);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [savingBasics, setSavingBasics] = useState(false);
  const [basicsError, setBasicsError] = useState<string | null>(null);
  // Only asked for when email actually differs from the account's saved
  // value — the server enforces this is required (and correct) before
  // an email change is allowed, this is just the matching UI. See
  // src/app/api/users/me/route.ts's comment for why.
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const emailChanged = email !== initialEmail;
  // The exact phone number currently verified, or null — the badge/CTA
  // below compares this against the live `phone` field rather than a
  // separate boolean, so editing the number back out of a verified state
  // (even without saving yet) immediately shows "needs verification"
  // instead of a stale checkmark.
  const [verifiedPhone, setVerifiedPhone] = useState(
    initialPhoneVerified ? (initialPhone ?? null) : null,
  );
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const isPhoneVerified = phone.length > 0 && phone === verifiedPhone;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const saveBasics = async () => {
    setBasicsError(null);
    setSavingBasics(true);
    const res = await fetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        phone,
        ...(emailChanged ? { currentPassword: emailChangePassword } : {}),
      }),
    });
    const body = await res.json();
    setSavingBasics(false);

    if (!res.ok) {
      setBasicsError(body.message ?? t("genericError"));
      return;
    }

    setEmailChangePassword("");
    // The address only changes once the link sent to it is clicked: the
    // field goes back to the address the account still signs in with.
    const nextPending: string | null = body.data?.pendingEmail ?? null;
    setPendingEmail(nextPending);
    if (emailChanged) setEmail(initialEmail);
    toast.add({
      title:
        emailChanged && nextPending
          ? t("toastEmailPending", { email: nextPending })
          : t("toastAccountUpdated"),
      type: "success",
    });
  };

  const changePassword = async () => {
    setPasswordError(null);
    if (newPassword !== confirmPassword) {
      setPasswordError(t("passwordMismatch"));
      return;
    }

    setIsChangingPassword(true);
    const res = await fetch("/api/users/me/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    const body = await res.json();
    setIsChangingPassword(false);

    if (!res.ok) {
      setPasswordError(body.message ?? t("genericError"));
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    toast.add({ title: t("toastPasswordUpdated"), type: "success" });
    await signOut({ redirectTo: "/login" });
  };

  const deleteAccount = async () => {
    setDeleteError(null);
    setIsDeleting(true);
    const res = await fetch("/api/users/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: deletePassword }),
    });
    if (!res.ok) {
      const body = await res.json();
      setIsDeleting(false);
      setDeleteError(body.message ?? t("genericError"));
      return;
    }
    await signOut({ callbackUrl: "/" });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        {basicsError ? (
          <div className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger">
            {basicsError}
          </div>
        ) : null}
        <Input
          label={t("emailLabel")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {pendingEmail ? (
          <p className="text-body-sm text-text-secondary">
            {t("pendingEmailNotice", { email: pendingEmail })}
          </p>
        ) : null}
        {emailChanged ? (
          <div className="flex flex-col gap-1.5">
            <Input
              label={t("currentPasswordLabel")}
              type="password"
              value={emailChangePassword}
              onChange={(e) => setEmailChangePassword(e.target.value)}
            />
            <p className="text-body-sm text-text-tertiary">
              {t("emailChangeHint")}
            </p>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Input
            label={t("phoneLabel")}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {isPhoneVerified ? (
            <span className="flex items-center gap-1.5 text-body-sm text-success">
              <BadgeCheck className="size-4" />
              {t("phoneVerified")}
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-body-sm text-text-tertiary">
                {t("phoneNotVerified")}
              </span>
              <button
                type="button"
                onClick={() => setVerifyDialogOpen(true)}
                disabled={!phone}
                className="text-body-sm font-semibold! text-text-link disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("phoneVerifyCta")}
              </button>
            </div>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          disabled={savingBasics || (emailChanged && !emailChangePassword)}
          onClick={saveBasics}
        >
          {savingBasics ? <Loader2 className="size-4 animate-spin" /> : null}
          {t("save")}
        </Button>
      </div>

      <div className="h-px bg-border-subtle" />

      <div className="flex flex-col gap-4">
        <span className="text-body-md font-semibold! text-text-primary">
          {t("changePasswordTitle")}
        </span>
        {passwordError ? (
          <div className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger">
            {passwordError}
          </div>
        ) : null}
        <Input
          label={t("currentPasswordLabel")}
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <Input
          label={t("newPasswordLabel")}
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <Input
          label={t("confirmPasswordLabel")}
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          disabled={isChangingPassword || !currentPassword || !newPassword}
          onClick={changePassword}
        >
          {isChangingPassword ? (
            <Loader2 className="size-4 animate-spin" />
          ) : null}
          {t("updatePassword")}
        </Button>
      </div>

      <div className="h-px bg-border-subtle" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NativeSelect
          label={t("languageLabel")}
          value={locale}
          options={routing.locales.map((code) => ({
            value: code,
            // A language's own name, not its code: the select read "VI".
            label: LANGUAGE_NAMES[code],
          }))}
          onChange={(value) =>
            startTransition(async () => {
              await setLocale(value as (typeof routing.locales)[number]);
              router.refresh();
            })
          }
        />
        <NativeSelect
          label={t("themeLabel")}
          value={mounted ? (theme ?? "system") : "system"}
          options={[
            { value: "light", label: t("themeLight") },
            { value: "dark", label: t("themeDark") },
            { value: "system", label: t("themeSystem") },
          ]}
          onChange={(value) => setTheme(value)}
        />
      </div>

      <div className="h-px bg-border-subtle" />

      <div className="flex flex-col gap-2 rounded-[var(--fg-radius-md)] border border-danger p-4">
        <span className="text-body-md font-semibold! text-danger">
          {t("dangerZoneTitle")}
        </span>
        <p className="text-body-sm text-text-secondary">
          {t.rich("dangerZoneDesc", {
            days: CLOSED_ACCOUNT_RETENTION_DAYS,
            // It said "below"; it is a tab at the top of the page.
            data: (chunks) => (
              <Link
                href="/dashboard/settings/data"
                className="font-semibold underline underline-offset-2"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
        <Button
          variant="destructive"
          size="sm"
          className="self-start"
          onClick={() => setDeleteOpen(true)}
        >
          {t("deleteAccount")}
        </Button>

        <Dialog
          open={deleteOpen}
          onOpenChange={(open) => {
            setDeleteOpen(open);
            if (!open) {
              setDeletePassword("");
              setDeleteError(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("deleteDialogTitle")}</DialogTitle>
            </DialogHeader>
            <p className="text-body-sm text-text-secondary">
              {t("deleteDialogBody", { days: CLOSED_ACCOUNT_RETENTION_DAYS })}
            </p>
            {deleteError ? (
              <div className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger">
                {deleteError}
              </div>
            ) : null}
            <Input
              label={t("currentPasswordLabel")}
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
            <DialogFooter>
              <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
                {t("cancel")}
              </Button>
              <Button
                variant="destructive"
                disabled={isDeleting}
                onClick={deleteAccount}
              >
                {isDeleting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {t("deleteAccount")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <PhoneVerifyDialog
        open={verifyDialogOpen}
        onOpenChange={setVerifyDialogOpen}
        phone={phone}
        onVerified={(normalizedPhone) => {
          setPhone(normalizedPhone);
          setVerifiedPhone(normalizedPhone);
        }}
      />
    </div>
  );
}
