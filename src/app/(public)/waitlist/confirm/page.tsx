import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";

export const metadata = { robots: { index: false } };

export default async function ConfirmWaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string | string[];
    status?: string | string[];
  }>;
}) {
  const { token, status } = await searchParams;
  const t = await getTranslations("apiMessages.waitlist");
  const validToken = typeof token === "string" && /^[0-9a-f]{64}$/.test(token);
  const message =
    status === "confirmed" || status === "limited" || status === "retry"
      ? status
      : "invalid";
  return (
    <section className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-12">
      <h1 className="text-display-md text-text-primary">{t("confirmTitle")}</h1>
      {validToken ? (
        <form action="/api/waitlist/confirm" method="post">
          <input type="hidden" name="token" value={token} />
          <Button variant="accent" type="submit">
            {t("confirmSubmit")}
          </Button>
        </form>
      ) : (
        <>
          <p>{t(message)}</p>
          <Link className="text-text-link underline" href="/browse">
            {t("browse")}
          </Link>
        </>
      )}
    </section>
  );
}
