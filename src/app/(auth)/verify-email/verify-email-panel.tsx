"use client";

import { AlertCircle, CheckCircle, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type BillingInterval,
  isSafeInternalPath,
} from "@/lib/account/onboarding-destination";
import {
  canSubmitResend,
  type ResendStatus,
} from "@/lib/account/resend-verification";
import { buildLoginCallbackPath } from "@/lib/account/verification-link";
import { cn } from "@/lib/utils";

type PanelState =
  | "verifying"
  | "password_required"
  | "verified"
  | "already_verified"
  | "email_changed"
  | "email_taken"
  | "expired"
  | "invalid"
  | "missing_token";

interface VerifyEmailPanelProps {
  token: string | null;
  initialEmail: string;
  interval: BillingInterval;
}

export function VerifyEmailPanel({
  token,
  initialEmail,
  interval,
}: VerifyEmailPanelProps) {
  const t = useTranslations("accountFlows.verifyEmail");
  const [state, setState] = useState<PanelState>(
    token ? "verifying" : "missing_token",
  );
  // Where the server says this account still needs to go — for a paid
  // provider with billing switched on, the checkout step registration used
  // to link to directly. Handed to the login page as a callbackUrl.
  const [next, setNext] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, interval }),
    })
      .then((res) => res.json())
      .then((body) => {
        if (cancelled) return;
        // startTransition keeps this out of the set-state-in-effect lint
        // rule and matches how the rest of the app fetches from effects.
        startTransition(() => {
          const status = body?.data?.status;
          setState(
            status === "verified" ||
              status === "already_verified" ||
              status === "email_changed" ||
              status === "email_taken" ||
              status === "expired" ||
              status === "password_required"
              ? status
              : "invalid",
          );
          // Re-checked on this side too: it goes straight into a URL, and
          // the response is the one part of this flow that a future change
          // could make attacker-influenced.
          const candidate = body?.data?.next;
          if (isSafeInternalPath(candidate)) setNext(candidate);
        });
      })
      .catch(() => {
        if (cancelled) return;
        startTransition(() => setState("invalid"));
      });

    return () => {
      cancelled = true;
    };
  }, [token, interval]);

  if (state === "password_required") {
    return (
      <form
        method="post"
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const password = form.get("password");
          if (password !== form.get("confirmPassword")) {
            setPasswordError(t("passwordMismatch"));
            return;
          }
          setSubmitting(true);
          setPasswordError(null);
          try {
            const res = await fetch("/api/auth/verify-email", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token, interval, password }),
            });
            const body = await res.json();
            const status = body.data?.status;
            if (status === "verified" || status === "already_verified") {
              if (isSafeInternalPath(body.data?.next)) setNext(body.data.next);
              setState(status);
            } else if (status === "expired" || status === "invalid") {
              setState(status);
            } else {
              setPasswordError(body.message ?? t("passwordTryAgain"));
            }
          } catch {
            setPasswordError(t("passwordTryAgain"));
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <h1 className="text-display-md text-text-primary">
          {t("setPasswordTitle")}
        </h1>
        <Input
          label={t("newPassword")}
          required
          name="password"
          type="password"
          autoComplete="new-password"
        />
        <Input
          label={t("confirmPassword")}
          required
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
        />
        {passwordError && (
          <p role="alert" className="text-danger">
            {passwordError}
          </p>
        )}
        <Button type="submit" variant="accent" disabled={submitting}>
          {t("confirmAccount")}
        </Button>
      </form>
    );
  }

  if (state === "verifying") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="size-8 animate-spin text-brand-primary" />
        <p className="text-body-md text-text-secondary">{t("verifying")}</p>
      </div>
    );
  }

  if (state === "email_changed" || state === "email_taken") {
    const changed = state === "email_changed";
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        {changed ? (
          <CheckCircle className="size-10 text-brand-primary" />
        ) : (
          <AlertCircle className="size-10 text-danger" />
        )}
        <h1 className="text-display-md text-text-primary">
          {changed ? t("changedTitle") : t("takenTitle")}
        </h1>
        <p className="text-body-md text-text-secondary">
          {changed ? t("changedBody") : t("takenBody")}
        </p>
        <Link
          href={changed ? "/login" : "/dashboard/settings/account"}
          className={cn(
            buttonVariants({
              variant: changed ? "accent" : "outline",
              size: "lg",
            }),
            "w-full",
          )}
        >
          {changed ? t("goToLogin") : t("changedCta")}
        </Link>
      </div>
    );
  }

  if (state === "verified" || state === "already_verified") {
    const isFresh = state === "verified";
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <CheckCircle className="size-10 text-brand-primary" />
        <h1 className="text-display-md text-text-primary">
          {isFresh ? t("successTitle") : t("alreadyTitle")}
        </h1>
        <p className="text-body-md text-text-secondary">
          {isFresh ? t("successBody") : t("alreadyBody")}
        </p>
        <Link
          href={buildLoginCallbackPath(next)}
          className={cn(
            buttonVariants({ variant: "accent", size: "lg" }),
            "w-full",
          )}
        >
          {t("goToLogin")}
        </Link>
      </div>
    );
  }

  // A missing token and a wrong one are the same problem to the reader —
  // the link didn't work — so they share a heading and differ only in the
  // explanation.
  const titleKey = state === "expired" ? "expiredTitle" : "invalidTitle";
  const bodyKey =
    state === "expired"
      ? "expiredBody"
      : state === "missing_token"
        ? "missingToken"
        : "invalidBody";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <AlertCircle className="size-10 text-danger" />
        <h1 className="text-display-md text-text-primary">{t(titleKey)}</h1>
        <p className="text-body-md text-text-secondary">{t(bodyKey)}</p>
      </div>

      <ResendVerificationForm initialEmail={initialEmail} interval={interval} />

      <p className="text-center text-body-md text-text-secondary">
        <Link
          href="/login"
          className="font-semibold text-text-link hover:underline"
        >
          {t("goToLogin")}
        </Link>
      </p>
    </div>
  );
}

interface ResendVerificationFormProps {
  initialEmail: string;
  compact?: boolean;
  /**
   * The billing period, where the surrounding context knows it. Without it
   * a replacement link drops back to the monthly default — and the resend
   * is precisely the path a year-plan signup takes when their first email
   * never arrives.
   */
  interval?: BillingInterval;
}

/**
 * Requests a new verification link. Shared by this page and the login
 * form's unverified-account prompt.
 *
 * The button is disabled while in flight and stays disabled after a
 * successful request. Issuing a link invalidates the previous one, so
 * letting someone fire several in a row would hand them an inbox of dead
 * links — see the copy, which points them at the most recent email.
 */
export function ResendVerificationForm({
  initialEmail,
  compact = false,
  interval,
}: ResendVerificationFormProps) {
  const t = useTranslations("accountFlows.verifyEmail");
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<ResendStatus>("idle");
  const canSubmit = canSubmitResend({ status, email });

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;

    setStatus("sending");
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, interval }),
      });
      setStatus(res.ok ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    return (
      <p className="rounded-[var(--fg-radius-md)] bg-success-bg p-3 text-body-sm text-text-secondary">
        {t("resendSent")}
      </p>
    );
  }

  return (
    // POST, not the default GET: a click before hydration submits natively,
    // and GET would put the address in the URL. Unlike the password forms,
    // Submit is not held back until hydration — a prefilled resend must be
    // usable on first paint (see __tests__/resend-form.render.test.tsx).
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3">
      {/* Rendered in BOTH layouts, never hidden in the compact one: the
          submit button is gated on a non-empty address, so a layout with
          no field would be permanently unsubmittable. The compact variant
          drops the visible label and keeps an accessible one. */}
      <Input
        label={compact ? undefined : t("emailLabel")}
        aria-label={compact ? t("emailLabel") : undefined}
        type="email"
        required
        autoComplete="email"
        placeholder={t("emailPlaceholder")}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />

      {status === "error" ? (
        <p className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger">
          {t("resendFailed")}
        </p>
      ) : null}

      <Button
        type="submit"
        variant={compact ? "secondary" : "accent"}
        size={compact ? "sm" : "lg"}
        className={compact ? "self-start" : "w-full"}
        disabled={!canSubmit}
      >
        {status === "sending" ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            {t("resending")}
          </>
        ) : (
          t("resend")
        )}
      </Button>
    </form>
  );
}
