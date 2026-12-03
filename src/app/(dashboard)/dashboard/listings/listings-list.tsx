"use client";

import { MoreHorizontal, Pencil, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { ListSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MediaPlaceholder } from "@/components/ui/media-placeholder";
import { Tag } from "@/components/ui/tag";
import { formatCurrency } from "@/lib/utils";
import type { ListingFilter } from "@/services/products";
import { LoadFailed } from "@/components/ui/load-failed";
import { apiGet } from "@/lib/api-get";

interface ProductRow {
  id: string;
  name: string;
  type: "SALE" | "RENT" | "BOTH";
  price: number | null;
  rentalPrice: number | null;
  currency: string;
  stock: number;
  images: { url: string; moderationStatus: string }[];
}

const FILTER_VALUES: ListingFilter[] = ["ALL", "SALE", "RENT", "OUT_OF_STOCK"];

function typeBadges(
  type: ProductRow["type"],
  t: ReturnType<typeof useTranslations>,
) {
  const sale = { label: t("badge.forSale"), variant: "neutral" as const };
  const rental = { label: t("badge.rental"), variant: "accent" as const };
  // BOTH carried only "Đang bán", so a rentable listing did not look it.
  return type === "RENT" ? [rental] : type === "BOTH" ? [sale, rental] : [sale];
}

function priceLabel(
  product: ProductRow,
  t: ReturnType<typeof useTranslations>,
) {
  if (product.type === "RENT") {
    return t("priceRental", {
      price: formatCurrency(product.rentalPrice ?? 0, product.currency),
    });
  }
  if (product.type === "BOTH") {
    return t("priceBoth", {
      price: formatCurrency(product.price ?? 0, product.currency),
      rentalPrice: formatCurrency(product.rentalPrice ?? 0, product.currency),
    });
  }
  return formatCurrency(product.price ?? 0, product.currency);
}

// The same prices as separate unbreakable pieces, for the narrow phone row:
// "12.000.000₫ · 500.000₫/ngày" as one string broke wherever it hit the
// edge, splitting an amount from its "/ngày".
function priceParts(
  product: ProductRow,
  t: ReturnType<typeof useTranslations>,
) {
  if (product.type === "BOTH") {
    return [
      formatCurrency(product.price ?? 0, product.currency),
      t("priceRental", {
        price: formatCurrency(product.rentalPrice ?? 0, product.currency),
      }),
    ];
  }
  return [priceLabel(product, t)];
}

export function ListingsList() {
  const t = useTranslations("dashboardCore.listings");
  const FILTERS: { value: ListingFilter; label: string }[] = FILTER_VALUES.map(
    (value) => ({ value, label: t(`filters.${value}`) }),
  );
  const [filter, setFilter] = useState<ListingFilter>("ALL");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    const body = await apiGet<ProductRow[]>(`/api/products?type=${filter}`);
    if (body) setProducts(body.data ?? []);
    setLoadFailed(body === null);
    setIsLoading(false);
  }, [filter]);

  useEffect(() => {
    startTransition(() => {
      load();
    });
  }, [load]);

  const reload = () => {
    setIsLoading(true);
    void load();
  };

  const changeFilter = (value: ListingFilter) => {
    setIsLoading(true);
    setFilter(value);
  };

  const remove = async (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    await fetch(`/api/products/${id}`, { method: "DELETE" });
  };

  const duplicate = async (id: string) => {
    await fetch(`/api/products/${id}/duplicate`, { method: "POST" });
    reload();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* One row that scrolls sideways on phones, like the other chip
          rows, instead of dropping "Hết hàng" onto a line of its own. */}
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0">
        {FILTERS.map((f) => (
          <Tag
            key={f.value}
            selected={filter === f.value}
            onClick={() => changeFilter(f.value)}
          >
            {f.label}
          </Tag>
        ))}
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : loadFailed ? (
        <LoadFailed onRetry={reload} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag />}
          title={t("empty.title")}
          description={t("empty.body")}
          primaryAction={
            <>
              <Button
                variant="secondary"
                size="sm"
                nativeButton={false}
                render={<Link href="/dashboard/listings/new" />}
              >
                {t("addProduct")}
              </Button>
            </>
          }
        />
      ) : (
        <Card padding={false}>
          {products.map((product) => {
            const badges = typeBadges(product.type, t);
            return (
              <div
                key={product.id}
                // Phones: badge and price move under the name, which gets the
                // row's width; as five columns a product name was squeezed
                // to ~60px (five lines) and the price ran off the screen.
                className="flex items-center gap-3 border-b border-border-subtle px-4 py-4 last:border-b-0 sm:gap-4 sm:px-5"
              >
                <div className="relative size-16 shrink-0 overflow-hidden rounded-[var(--fg-radius-md)]">
                  {product.images[0] ? (
                    <Image
                      src={product.images[0].url}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : (
                    <MediaPlaceholder tint="neutral-300" height="100%" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-heading-sm text-text-primary">
                    {product.name}
                  </p>
                  {product.images[0] &&
                  product.images[0].moderationStatus !== "APPROVED" ? (
                    <p className="text-body-sm text-text-tertiary">
                      {t("photoPending")}
                    </p>
                  ) : null}
                  <p className="text-body-sm text-text-secondary">
                    {product.stock > 0
                      ? t("inStock", { count: product.stock })
                      : t("outOfStock")}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 sm:hidden">
                    {badges.map((badge) => (
                      <Badge key={badge.label} variant={badge.variant}>
                        {badge.label}
                      </Badge>
                    ))}
                    {priceParts(product, t).map((part) => (
                      <span
                        key={part}
                        className="text-body-sm font-semibold! whitespace-nowrap text-text-primary"
                      >
                        {part}
                      </span>
                    ))}
                  </div>
                </div>

                <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                  {badges.map((badge) => (
                    <Badge key={badge.label} variant={badge.variant}>
                      {badge.label}
                    </Badge>
                  ))}
                </span>
                <span className="hidden text-body-md font-semibold! whitespace-nowrap text-text-primary sm:block">
                  {priceLabel(product, t)}
                </span>

                <Button
                  size="sm"
                  variant="ghost"
                  nativeButton={false}
                  render={
                    <Link href={`/dashboard/listings/${product.id}/edit`} />
                  }
                >
                  {/* Phones: a pencil, so the name gets the room. */}
                  <Pencil className="size-4 sm:hidden" aria-hidden />
                  <span className="sr-only sm:not-sr-only">{t("edit")}</span>
                </Button>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("moreActions")}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => duplicate(product.id)}>
                      {t("duplicate")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => remove(product.id)}
                    >
                      {t("delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
