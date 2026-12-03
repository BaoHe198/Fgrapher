"use client";

import { Check, Loader2, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadFailed } from "@/components/ui/load-failed";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { apiGet } from "@/lib/api-get";
import { cn } from "@/lib/utils";

/** The longest name a list may have (lib/validations/saved-list.ts). */
const NAME_MAX = 60;

interface ListRow {
  id: string;
  name: string;
  /** Its link is on: what goes in is seen by whoever holds the link. */
  shared: boolean;
}

interface Loaded {
  lists: ListRow[];
  /** The list this artist is in; null for saved in none; absent if unsaved. */
  current?: string | null;
}

interface SaveListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  /** The artist, for the wording. */
  name: string;
  /** Called once the artist has been put in a list or taken out. */
  onChanged?: () => void;
  /** Off on the saved page itself, where the link would lead nowhere new. */
  showViewAll?: boolean;
}

const ROW =
  "focus-ring flex min-h-11 w-full items-center gap-3 rounded-[var(--fg-radius-md)] px-3 py-2 text-left text-body-sm text-text-primary transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken disabled:cursor-default disabled:opacity-60";

/**
 * "Lưu vào danh sách": which of the viewer's lists a saved artist goes in,
 * as Airbnb asks after a save (owner, 03/12/2026). Opened from the save
 * toast and from under a card on the saved page. Choosing a row acts at
 * once; a new list can be made on the spot and the artist goes straight in.
 *
 * Only a signed-in viewer can reach it, so its callers load it with
 * next/dynamic and no visitor downloads it.
 */
export function SaveListDialog({
  open,
  onOpenChange,
  profileId,
  name,
  onChanged,
  showViewAll = true,
}: SaveListDialogProps) {
  const t = useTranslations("sharedComponents.savedLists");
  const [state, setState] = useState<"loading" | "failed" | Loaded>("loading");
  const [attempt, setAttempt] = useState(0);
  /** The row being saved: a list's id, "none", or "new". */
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    if (!open) return;
    let stale = false;
    void apiGet<Loaded>(
      `/api/saved-lists?profileId=${encodeURIComponent(profileId)}`,
    ).then((body) => {
      if (stale) return;
      setState(body?.data ?? "failed");
    });
    return () => {
      stale = true;
    };
  }, [open, profileId, attempt]);

  const move = async (listId: string | null, listName?: string) => {
    const res = await fetch("/api/saved-profiles/list", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileId, listId }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      setError(body?.message ?? t("failed"));
      return false;
    }
    toast.add({
      title:
        listId && listName
          ? t("movedTo", { name, list: listName })
          : t("movedOut", { name }),
      type: "success",
    });
    onChanged?.();
    onOpenChange(false);
    return true;
  };

  const choose = async (row: ListRow | null) => {
    setBusy(row?.id ?? "none");
    setError(null);
    await move(row?.id ?? null, row?.name);
    setBusy(null);
  };

  const create = async () => {
    const wanted = newName.trim();
    if (!wanted) return;
    setBusy("new");
    setError(null);
    const res = await fetch("/api/saved-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: wanted }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (!res?.ok || !body?.data?.id) {
      setError(body?.message ?? t("failed"));
      setBusy(null);
      return;
    }
    const made = body.data as ListRow;
    // The list exists now even if the next step fails: show it as a row.
    setState((before) =>
      typeof before === "string"
        ? before
        : { ...before, lists: [...before.lists, made] },
    );
    if (await move(made.id, made.name)) setNewName("");
    setBusy(null);
  };

  const loaded = typeof state === "string" ? null : state;
  const row = (list: ListRow | null) => {
    const id = list?.id ?? "none";
    const isCurrent = loaded ? (loaded.current ?? "none") === id : false;
    // "Just saved, in no list" is only the current row for someone saved.
    const marked = isCurrent && loaded?.current !== undefined;
    return (
      <li key={id}>
        <button
          type="button"
          aria-pressed={marked}
          disabled={busy !== null}
          onClick={() => {
            if (marked) onOpenChange(false);
            else void choose(list);
          }}
          className={cn(ROW, marked && "bg-bg-sunken font-semibold!")}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate">{list?.name ?? t("none")}</span>
            {list?.shared ? (
              <span className="block text-meta font-normal! text-text-secondary">
                {t("sharedHint")}
              </span>
            ) : null}
          </span>
          {busy === id ? (
            <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />
          ) : marked ? (
            <Check aria-hidden className="size-4 shrink-0 text-success" />
          ) : null}
        </button>
      </li>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description", { name })}</DialogDescription>
        </DialogHeader>

        {state === "loading" ? (
          <div aria-busy="true" className="flex flex-col gap-2">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : state === "failed" ? (
          <LoadFailed
            onRetry={() => {
              setState("loading");
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <>
            {state.lists.length === 0 ? (
              <p className="text-body-sm text-text-secondary">
                {t("emptyHint")}
              </p>
            ) : (
              <ul className="-mx-1 flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                {state.lists.map((list) => row(list))}
                {row(null)}
              </ul>
            )}
            <form
              className="flex flex-col gap-2 border-t border-border-subtle pt-4"
              onSubmit={(event) => {
                event.preventDefault();
                void create();
              }}
            >
              <Input
                label={t("nameLabel")}
                placeholder={t("namePlaceholder")}
                value={newName}
                maxLength={NAME_MAX}
                autoComplete="off"
                onChange={(event) => setNewName(event.target.value)}
              />
              <Button
                type="submit"
                variant="secondary"
                className="self-start"
                disabled={busy !== null || newName.trim() === ""}
              >
                {busy === "new" ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : (
                  <Plus aria-hidden className="size-4" />
                )}
                {t("create")}
              </Button>
            </form>
            {error ? (
              <p role="alert" className="text-body-sm text-danger">
                {error}
              </p>
            ) : null}
          </>
        )}

        {showViewAll ? (
          <Link
            href="/saved"
            onClick={() => onOpenChange(false)}
            className="focus-ring self-start rounded-[var(--fg-radius-sm)] text-body-sm font-semibold! text-text-link"
          >
            {t("viewAll")}
          </Link>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
