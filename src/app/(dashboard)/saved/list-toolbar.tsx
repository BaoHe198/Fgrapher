"use client";

import { Link2, Loader2, Pencil, Trash2 } from "lucide-react";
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
import { toast } from "@/components/ui/toast";

import { ListNameDialog } from "./list-name-dialog";
import { ShareListDialog } from "./share-list-dialog";

interface ListToolbarProps {
  list: { id: string; name: string; shareToken: string | null };
}

// What can be done with the list that is open: hand it to someone by link,
// rename it, delete it. Deleting a list never unsaves anyone.
export function ListToolbar({ list }: ListToolbarProps) {
  const t = useTranslations("dashboardCore.saved");
  const router = useRouter();
  const [sharing, setSharing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/saved-lists/${list.id}`, {
      method: "DELETE",
    }).catch(() => null);
    if (!res?.ok) {
      setIsDeleting(false);
      setDeleteError(t("deleteDialog.failed"));
      return;
    }
    toast.add({ title: t("deleteDialog.done"), type: "success" });
    router.push("/saved");
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => setSharing(true)}>
        <Link2 aria-hidden className="size-4" />
        {t("share")}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setRenaming(true)}>
        <Pencil aria-hidden className="size-4" />
        {t("rename")}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>
        <Trash2 aria-hidden className="size-4" />
        {t("delete")}
      </Button>

      <ShareListDialog open={sharing} onOpenChange={setSharing} list={list} />

      <ListNameDialog
        // A fresh form for each name, so reopening shows the current one.
        key={list.name}
        open={renaming}
        onOpenChange={setRenaming}
        list={list}
        onDone={() => router.refresh()}
      />

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("deleteDialog.title", { name: list.name })}
            </DialogTitle>
            <DialogDescription>{t("deleteDialog.body")}</DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <p role="alert" className="text-body-sm text-danger">
              {deleteError}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              {t("deleteDialog.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={isDeleting}
              onClick={remove}
            >
              {isDeleting ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : null}
              {t("deleteDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
