"use client";

import type {
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductImage,
} from "@prisma/client";
import { Package } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";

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
  items: (OrderItem & {
    product: Pick<Product, "name"> & { images: Pick<ProductImage, "url">[] };
  })[];
};

const TAB_VALUES: (OrderStatus | "ALL")[] = [
  "ALL",
  "PENDING",
  "SHIPPED",
  "DELIVERED",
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

export function CustomerOrdersContent() {
  const t = useTranslations("dashboardCore.customerOrders");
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
      `/api/orders?role=customer${tab !== "ALL" ? `&status=${tab}` : ""}`,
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
        <EmptyState
          icon={<Package />}
          title={t("empty")}
          primaryAction={
            <>
              <Button
                variant="secondary"
                size="sm"
                nativeButton={false}
                render={<Link href="/shop" />}
              >
                {t("browseGear")}
              </Button>
            </>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => {
            const variant = STATUS_VARIANT[order.status];
            const preview = order.items.slice(0, 3);
            const extra = order.items.length - preview.length;
            return (
              <Card key={order.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body-md font-semibold! text-text-primary">
                    {t("orderNumber", { id: order.id.slice(-8) })} ·{" "}
                    {formatDate(order.createdAt, locale)}
                  </span>
                  <Badge variant={variant}>{t(`status.${order.status}`)}</Badge>
                </div>
                <p className="text-body-sm text-text-secondary">
                  {preview
                    .map((i) => `${i.product.name} x${i.quantity}`)
                    .join(", ")}
                  {extra > 0 ? ` ${t("more", { count: extra })}` : ""}
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-body-md font-semibold! text-text-primary">
                    {formatCurrency(order.totalPrice, order.currency)}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    nativeButton={false}
                    render={<Link href={`/dashboard/orders/${order.id}`} />}
                  >
                    {t("viewDetails")}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
