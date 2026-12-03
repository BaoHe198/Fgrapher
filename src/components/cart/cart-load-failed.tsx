"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

interface CartLoadFailedProps {
  onRetry: () => void;
  className?: string;
}

/**
 * Shown where the cart would be when it could not be fetched (/cart,
 * /checkout, the header's drawer). Its words live with the drawer's, the
 * one cart namespace every area of the app is sent.
 */
export function CartLoadFailed({ onRetry, className }: CartLoadFailedProps) {
  const t = useTranslations("sharedComponents.cartDrawer");
  return (
    <ErrorState
      className={className}
      title={t("loadFailedTitle")}
      description={t("loadFailedBody")}
      primaryAction={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    />
  );
}
