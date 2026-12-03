import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { isDateKey, monthWindow, vietnamTodayKey } from "@/lib/calendar/agenda";
import { PROVIDER_ROLES } from "@/lib/constants";
import { listWeeklyRules } from "@/services/resource-calendar";
import { getWorkAgenda } from "@/services/work-calendar";
import { tabTitle } from "@/lib/page-title";

import { CalendarClient } from "./calendar-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.calendar");
  return { title: tabTitle(t("title")) };
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; hours?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  if (!session.user.roles.some((role) => PROVIDER_ROLES.includes(role))) {
    redirect("/dashboard");
  }

  // A reminder links to the day it is about (?date=2026-11-25); anything
  // else opens on today, Vietnam time.
  const todayKey = vietnamTodayKey();
  const { date, hours } = await searchParams;
  const initialDate = isDateKey(date) ? date : todayKey;
  const range = monthWindow(initialDate);

  const [items, weeklySchedule] = await Promise.all([
    getWorkAgenda(session.user.id, range.from, range.to),
    listWeeklyRules(session.user.id),
  ]);

  return (
    // Keyed by the day asked for: a reminder pressed while the calendar is
    // already open changes only ?date=, and without a new key the page kept
    // its own state and stayed on the day it was showing.
    <CalendarClient
      key={initialDate}
      initialItems={items}
      initialDate={initialDate}
      todayKey={todayKey}
      weeklySchedule={weeklySchedule}
      openHours={hours === "1"}
    />
  );
}
