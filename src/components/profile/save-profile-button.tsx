"use client";

import { Bookmark } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { toast } from "@/components/ui/toast";
import {
  loadSavedProfiles,
  savedProfilesServerSnapshot,
  savedProfilesSnapshot,
  setProfileSaved,
  subscribeSavedProfiles,
} from "@/lib/saved-profiles-store";
import { cn } from "@/lib/utils";

// Only someone signed in, who has just saved, can open it: fetched then.
const SaveListDialog = dynamic(
  () => import("./save-list-dialog").then((m) => m.SaveListDialog),
  { ssr: false },
);

interface SaveProfileButtonProps {
  profileId: string;
  /** The account the card is about: nobody saves themselves. */
  ownerId: string;
  /** For the button's name and the toast: "Lưu Nam Đặng Photography". */
  name: string;
  /**
   * "photo": the bare icon over a photo's corner, as on Airbnb's cards - a
   * 24px outline in white with a dark tint inside, so it reads on a bright
   * photo and a dark one, filled in the accent once saved. "disc": the
   * icon on a white disc, for where there may be no photo behind it.
   */
  variant?: "disc" | "photo";
  className?: string;
}

/**
 * The bookmark on an artist's card (home rows, Tìm kiếm F), as on Airbnb's
 * listing cards (owner, 03/12/2026): save without opening the profile.
 *
 * It is a sibling of the card's link, never inside it (a button in a link
 * is invalid, and a press would also follow the link); the card positions
 * it over the photo's corner. A visitor who is not signed in is sent to
 * sign in and comes back to the same list.
 *
 * A save answers with a toast that offers "Chọn danh sách": the artist is
 * saved either way, and can be put in one of the viewer's named lists.
 */
export function SaveProfileButton({
  profileId,
  ownerId,
  name,
  variant = "disc",
  className,
}: SaveProfileButtonProps) {
  const t = useTranslations("sharedComponents.saveButton");
  const router = useRouter();
  const { data: session, status } = useSession();
  const viewerId = session?.user?.id ?? null;
  const savedIds = useSyncExternalStore(
    subscribeSavedProfiles,
    savedProfilesSnapshot,
    savedProfilesServerSnapshot,
  );
  const isSaved = viewerId !== null && savedIds.has(profileId);
  // Only a press pops the icon: a bookmark that was already saved when the
  // page opened just appears filled.
  const [popped, setPopped] = useState(false);
  // null until the list dialog is first asked for, so it is not loaded
  // before; then whether it is open.
  const [choosing, setChoosing] = useState<boolean | null>(null);

  useEffect(() => {
    if (viewerId) void loadSavedProfiles(viewerId);
  }, [viewerId]);

  if (viewerId !== null && viewerId === ownerId) return null;

  const toggle = async () => {
    if (status === "loading") return;
    if (!viewerId) {
      const here = window.location.pathname + window.location.search;
      router.push(`/login?callbackUrl=${encodeURIComponent(here)}`);
      return;
    }
    const next = !isSaved;
    setPopped(next);
    const held = await setProfileSaved(profileId, next);
    if (!held) {
      setPopped(false);
      toast.add({ title: t("failed"), type: "error" });
      return;
    }
    if (next) {
      toast.add({
        title: t("saved", { name }),
        type: "success",
        actionProps: {
          children: t("chooseList"),
          onClick: () => setChoosing(true),
        },
      });
    } else {
      toast.add({
        title: t("removed", { name }),
        actionProps: {
          children: t("undo"),
          onClick: () => {
            void setProfileSaved(profileId, true).then((back) => {
              if (!back) toast.add({ title: t("failed"), type: "error" });
            });
          },
        },
      });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={isSaved}
        aria-label={t(isSaved ? "unsave" : "save", { name })}
        title={t(isSaved ? "unsaveShort" : "saveShort")}
        className={cn(
          // 40px to press either way; only what is drawn differs.
          "focus-ring grid size-10 place-items-center rounded-full transition-transform duration-[var(--fg-dur-150)] ease-fg-out motion-reduce:hover:scale-100",
          variant === "photo"
            ? "text-white hover:scale-110 active:scale-95"
            : "bg-bg-surface/95 text-text-primary shadow-[var(--shadow-sm)] hover:scale-105",
          className,
        )}
      >
        <Bookmark
          aria-hidden
          className={cn(
            variant === "photo"
              ? "size-6 stroke-[2px] drop-shadow-[0_1px_2px_rgb(0_0_0/0.35)]"
              : "size-[18px]",
            variant === "photo" &&
              (isSaved ? "fill-gold-400" : "fill-black/45"),
            variant === "disc" && isSaved && "fill-current",
            isSaved && popped && "animate-pop",
          )}
        />
      </button>
      {choosing !== null ? (
        <SaveListDialog
          open={choosing}
          onOpenChange={setChoosing}
          profileId={profileId}
          name={name}
        />
      ) : null}
    </>
  );
}
