"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { startTransition, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";

import { ResendVerificationForm } from "@/app/(auth)/verify-email/verify-email-panel";
import { SocialRow } from "@/components/auth/social-row";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  ACCOUNT_SUSPENDED_CODE,
  EMAIL_NOT_VERIFIED_CODE,
} from "@/lib/account/auth-errors";
import type { BillingInterval } from "@/lib/account/onboarding-destination";
import {
  rememberAttemptedEmail,
  takeAttemptedSignIn,
} from "@/lib/account/resend-verification";
import { getLoginSchema, type LoginInput } from "@/lib/validations/auth";
import { useMounted } from "@/hooks/use-mounted";

interface LoginFormProps {
  callbackUrl?: string;
  hasError: boolean;
  errorCode?: string;
  /** Auth.js's `error` query value, e.g. "CredentialsSignin", "AccessDenied". */
  errorKind?: string;
  /** From /login?interval=…; survives into a resend via sessionStorage. */
  interval: BillingInterval;
  onSwitchToRegister: () => void;
}

export function LoginForm({
  callbackUrl,
  hasError,
  errorCode,
  errorKind,
  interval,
  onSwitchToRegister,
}: LoginFormProps) {
  // Until hydration the form is plain HTML: a click then would submit it
  // natively, and the default GET put every field — the password included —
  // into the URL, browser history and server logs. POST keeps them out of
  // the URL, and Submit stays disabled until React owns the form.
  const mounted = useMounted();
  const t = useTranslations("accountFlows.login");
  const tValidation = useTranslations("libServices.validation.auth");
  // The password was right but the address is unverified. Only reachable
  // by someone who already holds valid credentials for the account (the
  // check runs after bcrypt.compare in lib/auth.ts), so naming the reason
  // discloses nothing an attacker didn't have — and telling everyone else
  // "wrong email or password" would send them to reset a working password.
  const isUnverified = hasError && errorCode === EMAIL_NOT_VERIFIED_CODE;
  // A suspended account: from the password check (code) or from Google,
  // where the signIn callback's refusal arrives as error=AccessDenied.
  const isSuspended =
    hasError &&
    (errorCode === ACCOUNT_SUSPENDED_CODE || errorKind === "AccessDenied");
  const [serverError, setServerError] = useState<string | null>(
    isSuspended
      ? t("accountSuspended")
      : hasError && !isUnverified
        ? t("invalidCredentials")
        : null,
  );
  const [attemptedEmail, setAttemptedEmail] = useState("");
  const [attemptedInterval, setAttemptedInterval] =
    useState<BillingInterval>(interval);

  // sessionStorage isn't readable during render (it doesn't exist on the
  // server, and reading it in the render body would desync hydration), so
  // this happens on mount. takeAttemptedEmail() clears the entry whether or
  // not this render needs it.
  useEffect(() => {
    const remembered = takeAttemptedSignIn();
    if (!remembered.email) return;
    startTransition(() => {
      setAttemptedEmail(remembered.email);
      // The URL's interval is gone by now — NextAuth's redirect keeps only
      // its own error params — so the remembered one wins where it exists.
      setAttemptedInterval(remembered.interval);
    });
  }, []);

  const loginSchema = useMemo(() => getLoginSchema(tValidation), [tValidation]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    // No defaultValues on purpose: with them, registering each input on
    // hydration reset it to "", wiping whatever was typed before the page
    // became interactive (slow phones; the e2e suite). Without them the
    // form adopts the value already in the field.
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);

    // Parked before navigating away so the unverified prompt below can
    // offer the address back instead of making the user retype it — the
    // redirect discards component state. Read-and-cleared on the next
    // render of this page, so nothing lingers after a successful sign-in.
    rememberAttemptedEmail(values.email, interval);

    // redirect: true (the default) lets next-auth navigate directly rather than
    // resolving the client-side promise itself — the latter awaits an internal
    // session re-fetch that has been observed to hang indefinitely in production.
    await signIn("credentials", {
      email: values.email,
      password: values.password,
      callbackUrl: callbackUrl || "/signed-in",
    });
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-display-md text-text-primary">{t("title")}</h1>
        <p className="text-body-md text-text-secondary">{t("subtitle")}</p>
      </div>

      {serverError ? (
        <div className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger">
          {serverError}
        </div>
      ) : null}

      {isUnverified ? (
        <div className="flex flex-col gap-2 rounded-[var(--fg-radius-md)] bg-warning-bg p-3">
          <p className="text-body-sm text-text-primary">
            {t("emailNotVerified")}
          </p>
          {/* Keyed on the address: ResendVerificationForm seeds its own
              state from initialEmail on mount, and the remembered value
              only arrives after the effect above runs. The key remounts it
              once, before the user can have interacted with it. */}
          <ResendVerificationForm
            key={attemptedEmail}
            initialEmail={attemptedEmail}
            interval={attemptedInterval}
            compact
          />
        </div>
      ) : null}

      <form
        method="post"
        // The schema below validates every field and answers in the app's
        // language. Without noValidate the browser stepped in first for a
        // malformed email, with its own bubble in the browser's language.
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-3.5"
      >
        <Input
          label={t("emailLabel")}
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Input
          label={t("passwordLabel")}
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        <div className="flex items-center justify-between">
          <Checkbox label={t("rememberMe")} defaultChecked />
          {/* 44px tall to tap; the negative margin keeps the row as it was. */}
          <Link
            href="/forgot-password"
            className="-my-3 inline-flex min-h-11 items-center text-body-sm font-semibold! text-text-link hover:underline"
          >
            {t("forgotPassword")}
          </Link>
        </div>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full"
          disabled={isSubmitting || !mounted}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t("submitting")}
            </>
          ) : (
            t("submit")
          )}
        </Button>
      </form>

      <SocialRow />

      {/* The documents being agreed to were named but not linked, so the
          sentence asked for agreement to something nobody could open. */}
      <p className="text-body-sm text-text-tertiary">
        {t.rich("terms", {
          terms: (chunks) => (
            <Link
              href="/terms"
              className="font-semibold text-text-secondary underline underline-offset-2 hover:text-text-primary"
            >
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link
              href="/privacy"
              className="font-semibold text-text-secondary underline underline-offset-2 hover:text-text-primary"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>

      <p className="text-body-md text-text-secondary">
        {t("noAccount")}{" "}
        <button
          type="button"
          onClick={onSwitchToRegister}
          className="font-semibold text-text-link hover:underline"
        >
          {t("signUp")}
        </button>
      </p>
    </>
  );
}
