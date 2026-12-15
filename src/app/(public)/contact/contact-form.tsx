"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMounted } from "@/hooks/use-mounted";

interface ContactInput {
  name: string;
  email: string;
  message: string;
}

interface ContactFormProps {
  /** The signed-in visitor's name and email, filled in for them. */
  defaultName?: string;
  defaultEmail?: string;
}

// The same limits /api/contact checks; the server still checks them.
const NAME_MAX = 100;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 5000;

export function ContactForm({
  defaultName = "",
  defaultEmail = "",
}: ContactFormProps) {
  const t = useTranslations("publicPages.contact.form");
  const mounted = useMounted();
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Built here so every message is in the visitor's language. The browser's
  // own bubbles (required, type="email", minLength) spoke the device's.
  const contactSchema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("nameRequired"))
      .max(NAME_MAX, t("nameTooLong", { max: NAME_MAX })),
    email: z.string().trim().email(t("emailInvalid")),
    message: z
      .string()
      .trim()
      .min(MESSAGE_MIN, t("messageTooShort", { min: MESSAGE_MIN }))
      .max(MESSAGE_MAX, t("messageTooLong", { max: MESSAGE_MAX })),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    // No defaultValues: the prefilled name and email are rendered into the
    // fields by the server (defaultValue below) and the form adopts what is
    // in them, so nothing typed before hydration is wiped. Same reasoning
    // as the forgot-password form.
  });

  const onSubmit = async (values: ContactInput) => {
    setError(null);

    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    }).catch(() => null);

    if (!res?.ok) {
      const body: { message?: string } | null = res
        ? await res.json().catch(() => null)
        : null;
      setError(body?.message ?? t("failed"));
      return;
    }

    setIsSent(true);
  };

  if (isSent) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <CheckCircle className="size-10 text-brand-primary" />
        <p className="text-body-lg font-semibold! text-text-primary">
          {t("sentTitle")}
        </p>
        <p className="text-body-md text-text-secondary">{t("sentBody")}</p>
      </div>
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-3.5"
    >
      {error ? (
        <div
          role="alert"
          className="rounded-[var(--fg-radius-md)] bg-danger-bg p-3 text-body-sm text-danger"
        >
          {error}
        </div>
      ) : null}
      <Input
        label={t("name")}
        autoComplete="name"
        defaultValue={defaultName}
        error={errors.name?.message}
        {...register("name")}
      />
      <Input
        label={t("email")}
        type="email"
        autoComplete="email"
        defaultValue={defaultEmail}
        error={errors.email?.message}
        {...register("email")}
      />
      <Textarea
        label={t("message")}
        className="min-h-32"
        error={errors.message?.message}
        {...register("message")}
      />
      <Button
        type="submit"
        variant="accent"
        size="lg"
        disabled={isSubmitting || !mounted}
      >
        {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
        {t("submit")}
      </Button>
    </form>
  );
}
