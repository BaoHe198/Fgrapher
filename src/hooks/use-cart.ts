import type { Product, ProductImage } from "@prisma/client";
import { startTransition, useCallback, useEffect, useState } from "react";

export interface CartItemWithProduct {
  id: string;
  productId: string;
  quantity: number;
  type: "SALE" | "RENT";
  rentalStart: string | null;
  rentalEnd: string | null;
  product: Product & {
    images: ProductImage[];
    user: {
      id: string;
      name: string | null;
      firstName: string | null;
      profiles: {
        displayName: string | null;
        shopName: string | null;
        // null = this shop does not deliver at all, which is different from
        // a 0 fee (free delivery) — see lib/pricing.ts's resolveDeliveryFee.
        deliveryFee: number | null;
        province: { name: string } | null;
        ward: { name: string } | null;
      }[];
    };
  };
}

// Every useCart() instance (the header's cart icon, /cart, /checkout) loads
// on its own, so adding a product left the header's count stale until the
// icon was clicked (25/09 report). Anything that changes the cart announces
// it, and every instance reloads.
// The header's number listens to the same announcement — see
// components/providers/badges-provider.tsx.
export const CART_CHANGED_EVENT = "fgrapher:cart-changed";

export function notifyCartChanged() {
  window.dispatchEvent(new Event(CART_CHANGED_EVENT));
}

/**
 * `enabled: false` holds the cart back until it is wanted. The header's cart
 * drawer passes `enabled: open`: its icon gets the number from useBadges(),
 * so the rows (products, photos, shop details) are only fetched once the
 * drawer is actually opened, not on every page that has a header.
 */
export function useCart({ enabled = true }: { enabled?: boolean } = {}) {
  const [items, setItems] = useState<CartItemWithProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // The last load did not come back with a cart. A dropped connection used
  // to leave isLoading true, so /cart and /checkout showed their grey
  // placeholder for good; a server error was shown as an empty cart.
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    let rows: CartItemWithProduct[] | null = null;
    try {
      const res = await fetch("/api/cart");
      const body = await res.json();
      if (res.ok) rows = body.data ?? [];
    } catch {
      // No answer, or one that is not ours: rows stays null.
    }
    startTransition(() => {
      // A failed reload keeps the rows already on screen.
      if (rows) setItems(rows);
      setLoadFailed(rows === null);
      setIsLoading(false);
    });
  }, []);

  /** The "Thử lại" button: back to the placeholder, then load again. */
  const retry = useCallback(() => {
    setIsLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (!enabled) return;
    load();
    const onChanged = () => load();
    window.addEventListener(CART_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(CART_CHANGED_EVENT, onChanged);
  }, [load, enabled]);

  const updateQuantity = async (id: string, quantity: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity } : item)),
    );
    await fetch(`/api/cart/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
    notifyCartChanged();
  };

  const removeItem = async (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    await fetch(`/api/cart/${id}`, { method: "DELETE" });
    notifyCartChanged();
  };

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    items,
    isLoading,
    loadFailed,
    itemCount,
    reload: load,
    retry,
    updateQuantity,
    removeItem,
  };
}
