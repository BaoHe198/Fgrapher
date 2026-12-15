import { adminSessionForPage } from "@/lib/admin";
import { getTranslations } from "next-intl/server";

import { EMPTY_PLACE_FORM, PlaceForm } from "@/components/places/place-form";
import { listProvinces } from "@/services/geography";
import { tabTitle } from "@/lib/page-title";

export async function generateMetadata() {
  // "— Quản trị —": a provider has a page of the same name in the dashboard.
  const [t, sectionT] = await Promise.all([
    getTranslations("places.form"),
    getTranslations("sharedComponents.dashboardNav.items"),
  ]);
  return { title: tabTitle(t("adminNewTitle"), sectionT("admin")) };
}

/**
 * An admin adds a spot (the starter set). It is saved waiting for review,
 * and approved from its own page — publishing stays one deliberate step.
 */
export default async function AdminNewPlacePage() {
  if (!(await adminSessionForPage())) return null;

  const [provinces, t] = await Promise.all([
    listProvinces(),
    getTranslations("places.form"),
  ]);
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-display-md text-text-primary">
        {t("adminNewTitle")}
      </h1>
      <PlaceForm
        mode="adminCreate"
        initial={EMPTY_PLACE_FORM}
        provinces={provinces}
        doneHref="/admin/places"
      />
    </div>
  );
}
