"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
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

/** The longest name a list may have (lib/validations/saved-list.ts). */
const NAME_MAX = 60;

interface ListNameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The list being renamed; absent to make a new one. */
  list?: { id: string; name: string };
  onDone: (list: { id: string; name: string }) => void;
}

// One small form for the two times a list is named: making it, and
// renaming it. What the server refuses (a name already used, the limit of
// lists) is said under the field in its own words.
export function ListNameDialog({
  open,
  onOpenChange,
  list,
  onDone,
}: ListNameDialogProps) {
  const t = useTranslations("dashboardCore.saved.nameDialog");
  const [name, setName] = useState(list?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    const wanted = name.trim();
    if (!wanted) {
      setError(t("required"));
      return;
    }
    setIsSaving(true);
    setError(null);
    const res = await fetch(
      list ? `/api/saved-lists/${list.id}` : "/api/saved-lists",
      {
        method: list ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: wanted }),
      },
    ).catch(() => null);
    const body = await res?.json().catch(() => null);
    setIsSaving(false);
    if (!res?.ok || !body?.data?.id) {
      setError(body?.message ?? t("failed"));
      return;
    }
    if (!list) setName("");
    onOpenChange(false);
    onDone({ id: body.data.id, name: body.data.name });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {list ? t("renameTitle") : t("createTitle")}
            </DialogTitle>
            {list ? null : (
              <DialogDescription>{t("createBody")}</DialogDescription>
            )}
          </DialogHeader>
          <Input
            label={t("label")}
            placeholder={t("placeholder")}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            error={error ?? undefined}
            onChange={(event) => setName(event.target.value)}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : null}
              {list ? t("save") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
