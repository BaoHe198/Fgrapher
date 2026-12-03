"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ListNameDialog } from "./list-name-dialog";

// The last chip of the row of lists: make a new one and open it.
export function NewListButton() {
  const t = useTranslations("dashboardCore.saved");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-border-strong px-3.5 py-2 text-body-sm font-semibold! text-text-primary transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken"
      >
        <Plus aria-hidden className="size-4" />
        {t("newList")}
      </button>
      <ListNameDialog
        open={open}
        onOpenChange={setOpen}
        onDone={(list) => {
          router.push(`/saved?list=${list.id}`);
          router.refresh();
        }}
      />
    </>
  );
}
