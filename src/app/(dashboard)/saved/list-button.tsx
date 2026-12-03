"use client";

import { ListPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

const SaveListDialog = dynamic(
  () =>
    import("@/components/profile/save-list-dialog").then(
      (m) => m.SaveListDialog,
    ),
  { ssr: false },
);

interface ListButtonProps {
  profileId: string;
  /** The artist, for the dialog's wording and the button's full name. */
  name: string;
  /** The list they are in now; null when in none. */
  listName: string | null;
}

// Under a saved card: which list the artist is in, and the way to change it.
export function ListButton({ profileId, name, listName }: ListButtonProps) {
  const t = useTranslations("dashboardCore.saved");
  const router = useRouter();
  // null until first pressed, so the dialog is not fetched before.
  const [open, setOpen] = useState<boolean | null>(null);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="max-w-full min-w-0"
        onClick={() => setOpen(true)}
      >
        <ListPlus aria-hidden className="size-4 shrink-0" />
        <span className="truncate">{listName ?? t("addToList")}</span>
        <span className="sr-only">, {name}</span>
      </Button>
      {open !== null ? (
        <SaveListDialog
          open={open}
          onOpenChange={setOpen}
          profileId={profileId}
          name={name}
          showViewAll={false}
          onChanged={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
