"use client";

import type {
  Order,
  OrderItem,
  OrderStatus,
  Product,
  User,
} from "@prisma/client";
import { Package } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { formatDate } from "@/lib/format";
import { formatCurrency } from "@/lib/utils";
import { LoadFailed } from "@/components/ui/load-failed";
import { apiGet } from "@/lib/api-get";

type OrderRow = Order & {
  customer: Pick<User, "id" | "name" | "firstName" | "avatar">;
  items: (OrderItem & { product: Pick<Product, "name"> })[];
};

const TAB_VALUES: (OrderStatus | "ALL")[] = [
  "ALL",
  "PENDING",
  "CONFIRMED",
  "SHIPPED",
  "DELIVERED",
  "PICKED_UP",
  "OVERDUE",
  "CANCELLED",
];

const STATUS_VARIANT: Record<
  OrderStatus,
  "warning" | "success" | "neutral" | "destructive"
> = {
  PENDING: "warning",
  CONFIRMED: "success",
  SHIPPED: "success",
  DELIVERED: "neutral",
  PICKED_UP: "success",
  OVERDUE: "destructive",
  CANCELLED: "destructive",
  RETURNED: "neutral",
};

function partyName(
  party: Pick<User, "name" | "firstName">,
  t: ReturnType<typeof useTranslations>,
) {
  return party.firstName ?? party.name ?? t("customerFallback");
}

export function ShopOrdersContent() {
  const t = useTranslations("dashboardCore.shopOrders");
  const locale = useLocale();
  const TABS: { value: OrderStatus | "ALL"; label: string }[] = TAB_VALUES.map(
    (value) => ({ value, label: t(`tabs.${value}`) }),
  );
  const [tab, setTab] = useState<OrderStatus | "ALL">("ALL");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  // Bumped by "Thử lại" to run the load again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    startTransition(() => setIsLoading(true));
    apiGet<OrderRow[]>(
      `/api/orders?role=shop${tab !== "ALL" ? `&status=${tab}` : ""}`,
    ).then((body) => {
      startTransition(() => {
        if (body) setOrders(body.data ?? []);
        setLoadFailed(body === null);
        setIsLoading(false);
      });
    });
  }, [tab, attempt]);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-display-md text-text-primary">{t("title")}</h1>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as OrderStatus | "ALL")}
      >
        <TabsList>
          {TABS.map((t) => (
            <TabsTab key={t.value} value={t.value}>
              {t.label}
            </TabsTab>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsPanel key={t.value} value={t.value} />
        ))}
      </Tabs>

      {isLoading ? null : loadFailed ? (
        <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />
      ) : orders.length === 0 ? (
        <EmptyState icon={<Package />} title={t("empty")} />
      ) : (
        <>
          {/* Below lg the six-column table does not fit: on a phone the product
            column collapsed to nothing, the total ran into the date and the
            status sat under the button (found 25/11/2026). One card per
            order there, the table from lg up. */}
          <div className="flex flex-col gap-4 lg:hidden">
            {orders.map((order) => (
              <Card key={order.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar className="size-7">
                      {order.customer.avatar ? (
                        <AvatarImage src={order.customer.avatar} alt="" />
                      ) : null}
                      <AvatarFallback>
                        {partyName(order.customer, t)[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-body-md font-semibold! text-text-primary">
                      {partyName(order.customer, t)}
                    </span>
                  </div>
                  <Badge variant={STATUS_VARIANT[order.status]}>
                    {t(`status.${order.status}`)}
                  </Badge>
                </div>
                <p className="text-body-sm text-text-secondary">
                  {order.items
                    .map((i) => `${i.product.name} x${i.quantity}`)
                    .join(", ")}
                </p>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-body-md font-semibold! text-text-primary">
                      {formatCurrency(order.totalPrice, order.currency)}
                    </span>
                    <span className="text-body-sm text-text-tertiary">
                      {formatDate(order.createdAt, locale)}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    nativeButton={false}
                    render={<Link href={`/dashboard/orders/${order.id}`} />}
                  >
                    {t("view")}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
          <Card padding={false} className="hidden lg:block">
            <div className="grid grid-cols-[1.2fr_1.6fr_0.9fr_0.9fr_0.9fr_auto] items-center border-b border-border-subtle px-5 py-3.5 text-caption-upper tracking-[0.12em] text-text-tertiary">
              <span>{t("columns.customer")}</span>
              <span>{t("columns.items")}</span>
              <span>{t("columns.total")}</span>
              <span>{t("columns.date")}</span>
              <span>{t("columns.status")}</span>
              <span />
            </div>
            {orders.map((order) => {
              const variant = STATUS_VARIANT[order.status];
              return (
                <div
                  key={order.id}
                  className="grid grid-cols-[1.2fr_1.6fr_0.9fr_0.9fr_0.9fr_auto] items-center border-b border-border-subtle px-5 py-4 text-body-md last:border-b-0"
                >
                  <div className="flex items-center gap-2">
                    <Avatar className="size-7">
                      {order.customer.avatar ? (
                        <AvatarImage src={order.customer.avatar} alt="" />
                      ) : null}
                      <AvatarFallback>
                        {partyName(order.customer, t)[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-semibold text-text-primary">
                      {partyName(order.customer, t)}
                    </span>
                  </div>
                  <span className="truncate text-text-secondary">
                    {order.items
                      .map((i) => `${i.product.name} x${i.quantity}`)
                      .join(", ")}
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatCurrency(order.totalPrice, order.currency)}
                  </span>
                  <span className="text-text-secondary">
                    {formatDate(order.createdAt, locale)}
                  </span>
                  <Badge variant={variant}>{t(`status.${order.status}`)}</Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    nativeButton={false}
                    render={<Link href={`/dashboard/orders/${order.id}`} />}
                  >
                    {t("view")}
                  </Button>
                </div>
              );
            })}
          </Card>
        </>
      )}
    </div>
  );
}
