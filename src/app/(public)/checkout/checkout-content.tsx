"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CartItemRow } from "@/components/cart/cart-item-row";
import { CartLoadFailed } from "@/components/cart/cart-load-failed";
import {
  cartTotals,
  deliveryTotals,
  groupByShop,
} from "@/components/cart/cart-utils";
import { termsChunk } from "@/components/legal/terms-link";
import { Checkbox } from "@/components/ui/checkbox";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { notifyCartChanged, useCart } from "@/hooks/use-cart";
import { formatCurrency } from "@/lib/utils";

export function CheckoutContent() {
  const t = useTranslations("publicPages.checkout");
  const { items, isLoading, loadFailed, retry, updateQuantity, removeItem } =
    useCart();
  const groups = groupByShop(items);
  const totals = cartTotals(items);

  // Ship-to-me used to be pre-selected for every cart, so a cart holding
  // anything from a shop that doesn't deliver opened on a red error about
  // a choice the customer never made. Until they pick, the default follows
  // the cart: pickup if any shop in it can't ship. Derived rather than set
  // in an effect, because the cart arrives after the first render.
  const [chosenMethod, setDeliveryMethod] = useState<"SHIP" | "PICKUP" | null>(
    null,
  );
  const shipImpossible =
    deliveryTotals(groups, "SHIP").undeliverable.length > 0;
  const deliveryMethod = chosenMethod ?? (shipImpossible ? "PICKUP" : "SHIP");
  const router = useRouter();
  const [shippingAddress, setShippingAddress] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const delivery = deliveryTotals(groups, deliveryMethod);
  const canDeliver = delivery.undeliverable.length === 0;
  const grandTotal = totals.total + delivery.fee;

  const onCheckout = async () => {
    setError(null);
    setIsSubmitting(true);
    const res = await fetch("/api/orders/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deliveryMethod, shippingAddress }),
    });
    const body = await res.json();
    setIsSubmitting(false);

    if (!res.ok) {
      setError(body.message ?? t("genericError"));
      return;
    }

    // No payment provider in the loop — the shop settles with the customer
    // directly — so the order exists the moment this returns. The cart is
    // now empty; tell the header's cart icon.
    notifyCartChanged();
    router.push("/dashboard/orders");
  };

  if (isLoading) {
    return <DetailSkeleton />;
  }

  if (loadFailed && items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <h1 className="mb-6 text-display-md text-text-primary">
          {t("heading")}
        </h1>
        <CartLoadFailed onRetry={retry} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-6 py-24 text-center">
        <h1 className="text-heading-xl text-text-primary">{t("emptyCart")}</h1>
        <Button
          variant="accent"
          nativeButton={false}
          render={<Link href="/shop" />}
        >
          {t("emptyCartCta")}
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[900px] px-4 py-10 sm:px-8">
      <h1 className="mb-6 text-display-md text-text-primary">{t("heading")}</h1>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3">
            <h2 className="text-heading-md text-text-primary">
              {t("deliveryMethod.heading")}
            </h2>
            {/* Greyed out with the reason beside it when a shop in the
                cart does not deliver. It used to be selectable, and choosing
                it answered with a red error. */}
            <Radio
              label={t("deliveryMethod.shipToMe")}
              checked={deliveryMethod === "SHIP"}
              disabled={shipImpossible}
              onChange={() => setDeliveryMethod("SHIP")}
            />
            {shipImpossible ? (
              <p className="-mt-1 pl-7 text-body-sm text-text-tertiary">
                {t("deliveryMethod.shipUnavailable", {
                  shops: deliveryTotals(groups, "SHIP").undeliverable.join(
                    ", ",
                  ),
                })}
              </p>
            ) : null}
            <Radio
              label={t("deliveryMethod.pickupAtShop")}
              checked={deliveryMethod === "PICKUP"}
              onChange={() => setDeliveryMethod("PICKUP")}
            />
            {deliveryMethod === "SHIP" ? (
              <>
                <Input
                  label={t("deliveryMethod.addressLabel")}
                  placeholder={t("deliveryMethod.addressPlaceholder")}
                  value={shippingAddress}
                  onChange={(event) => setShippingAddress(event.target.value)}
                />
                {canDeliver ? (
                  <p className="text-body-sm text-text-tertiary">
                    {t("deliveryMethod.shipNote")}
                  </p>
                ) : (
                  <p className="text-body-sm text-danger">
                    {t("deliveryMethod.noDelivery", {
                      shops: delivery.undeliverable.join(", "),
                    })}
                  </p>
                )}
              </>
            ) : (
              <>
                {groups
                  .filter((group) => group.pickupArea)
                  .map((group) => (
                    <p
                      key={group.shopId}
                      className="text-body-sm text-text-secondary"
                    >
                      {group.shopName} —{" "}
                      {t("deliveryMethod.pickupArea", {
                        area: group.pickupArea ?? "",
                      })}
                    </p>
                  ))}
                <p className="text-body-sm text-text-tertiary">
                  {t("deliveryMethod.pickupNote")}
                </p>
              </>
            )}
          </Card>

          <div className="flex flex-col gap-4">
            <h2 className="text-heading-md text-text-primary">
              {t("reviewOrder")}
            </h2>
            {groups.map((group) => (
              <Card key={group.shopId} className="flex flex-col gap-4">
                <span className="text-body-md font-semibold! text-text-primary">
                  {group.shopName}
                </span>
                {group.items.map((item) => (
                  <CartItemRow
                    key={item.id}
                    item={item}
                    onUpdateQuantity={updateQuantity}
                    onRemove={removeItem}
                  />
                ))}
              </Card>
            ))}
          </div>
        </div>

        <Card className="sticky top-[104px] flex flex-col gap-3">
          <span className="text-heading-sm text-text-primary">
            {t("orderSummary")}
          </span>
          <div className="flex justify-between text-body-md">
            <span className="text-text-secondary">{t("subtotal")}</span>
            <span className="font-semibold text-text-primary">
              {formatCurrency(totals.subtotal)}
            </span>
          </div>
          {totals.deposits > 0 ? (
            <div className="flex justify-between text-body-sm">
              <span className="text-text-secondary">{t("deposits")}</span>
              <span className="text-text-primary">
                {formatCurrency(totals.deposits)}
              </span>
            </div>
          ) : null}
          {deliveryMethod === "SHIP" && canDeliver ? (
            <div className="flex justify-between text-body-sm">
              <span className="text-text-secondary">{t("deliveryFee")}</span>
              <span className="text-text-primary">
                {formatCurrency(delivery.fee)}
              </span>
            </div>
          ) : null}
          <p className="text-body-sm text-text-tertiary">{t("shippingNote")}</p>
          <div className="flex justify-between border-t border-border-subtle pt-3 text-heading-sm font-bold! text-text-primary">
            <span>{t("total")}</span>
            <span>{formatCurrency(grandTotal)}</span>
          </div>

          {error ? <p className="text-body-sm text-danger">{error}</p> : null}

          {/* Right above the button it unlocks. It used to sit at the foot
              of the left column, under the order review, while the disabled
              button sat top right with nothing saying why it wouldn't press. */}
          <Checkbox
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(checked === true)}
            label={t.rich("agreeTerms", { terms: termsChunk })}
          />

          <Button
            variant="accent"
            size="lg"
            className="w-full"
            disabled={!agreed || isSubmitting || !canDeliver}
            onClick={onCheckout}
          >
            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {t("continueToPayment")}
          </Button>
        </Card>
      </div>
    </div>
  );
}
