"use client";

import type { Role } from "@prisma/client";
import { useTranslations } from "next-intl";

import { useSharedFilterParams } from "@/components/filters/filter-params-provider";
import { ServiceIcon } from "@/components/icons/service-icons";

import { ChipRail, RAIL_ICON } from "./chip-rail";

const icon = (role: Role | null) => (
  <ServiceIcon role={role} className={RAIL_ICON} />
);

// Tìm kiếm F's role rail: "Tất cả" plus the roles, each a tab with its
// motion icon over its name (owner, 04/12/2026; plain chips before that).
// Styles live in the filter sheet.
export function RoleRail({ roles }: { roles: Role[] }) {
  const t = useTranslations("publicPages.browse.v3");
  const railT = useTranslations("publicPages.browse.v3.railRoles");
  const { params, navigate } = useSharedFilterParams();

  const selected = params.get("roles")?.split(",").filter(Boolean) ?? [];
  const current = selected.length === 1 ? selected[0] : "";

  const pick = (role: string) =>
    navigate((next) => {
      if (role) next.set("roles", role);
      else next.delete("roles");
      // A style belongs to a role; switching role drops it.
      next.delete("categories");
      next.delete("page");
    });

  return (
    <ChipRail
      label={t("roleRail")}
      moreLabel={t("moreRoles")}
      value={current}
      onPick={pick}
      items={[
        { value: "", label: t("allRoles"), icon: icon(null) },
        ...roles.map((role) => ({
          value: role,
          label: railT(role as "STUDIO"),
          icon: icon(role),
        })),
      ]}
    />
  );
}
