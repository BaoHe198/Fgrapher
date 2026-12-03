"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

interface LoadFailedProps {
  onRetry: () => void;
  className?: string;
}

/**
 * Where a list would be when it could not be fetched: says so, and offers
 * to try again. Never the list's own "nothing here" block, which would be
 * a wrong answer to "is my trash empty?".
 */
export function LoadFailed({ onRetry, className }: LoadFailedProps) {
  const t = useTranslations("sharedComponents.loadFailed");
  return (
    <ErrorState
      className={className}
      title={t("title")}
      description={t("body")}
      primaryAction={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    />
  );
}
