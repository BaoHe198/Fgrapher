"use client";

import { Copy, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

interface ShareListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list: { id: string; name: string; shareToken: string | null };
}

/**
 * Hand a list to someone by link (owner, 03/12/2026, after Airbnb's shared
 * wishlists). Nothing is shared until the owner asks for the link here, and
 * the dialog says first what the link shows: the list's name and its
 * artists, to anyone who holds it, and nothing about who made it. Turning
 * it off kills the link at once; turning it on again makes a different one.
 */
export function ShareListDialog({
  open,
  onOpenChange,
  list,
}: ShareListDialogProps) {
  const t = useTranslations("dashboardCore.saved.shareDialog");
  const router = useRouter();
  const [token, setToken] = useState(list.shareToken);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setShared = async (shared: boolean) => {
    setIsSaving(true);
    setError(null);
    const res = await fetch(`/api/saved-lists/${list.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shared }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setIsSaving(false);
    if (!res?.ok || !body?.data) {
      setError(body?.message ?? t("failed"));
      return;
    }
    setToken(body.data.shareToken ?? null);
    if (!shared) toast.add({ title: t("turnedOff") });
    // The page marks a shared list on its chip.
    router.refresh();
  };

  // Only ever read in the browser: the dialog opens on a press.
  const link =
    token && typeof window !== "undefined"
      ? `${window.location.origin}/lists/${token}`
      : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.add({ title: t("copied"), type: "success" });
    } catch {
      setError(t("copyFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title", { name: list.name })}</DialogTitle>
          <DialogDescription>
            {token ? t("onBody") : t("offBody")}
          </DialogDescription>
        </DialogHeader>

        {token ? (
          <div className="flex flex-col gap-2">
            {/* The whole width for the link, so more of it than the site's
                name can be read; the button to copy it under it. */}
            <Input
              label={t("linkLabel")}
              value={link}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button variant="secondary" className="self-start" onClick={copy}>
              <Copy aria-hidden className="size-4" />
              {t("copy")}
            </Button>
            <p className="text-meta text-text-secondary">{t("offNote")}</p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          {token ? (
            <>
              <Button
                variant="ghost"
                disabled={isSaving}
                onClick={() => setShared(false)}
              >
                {isSaving ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : null}
                {t("turnOff")}
              </Button>
              <Button onClick={() => onOpenChange(false)}>{t("done")}</Button>
            </>
          ) : (
            <Button disabled={isSaving} onClick={() => setShared(true)}>
              {isSaving ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : null}
              {t("turnOn")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
