"use client";

import type { Report, ReportStatus } from "@prisma/client";
import { Flag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { startTransition, useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { ListSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";

export type ReportRow = Report & {
  reporter: {
    name: string | null;
    firstName: string | null;
    email: string;
  } | null;
  /** The reported person, listing or text in words; null if it is gone. */
  targetLabel: string | null;
};

const TARGET_TYPES = ["user", "post", "product", "review", "message", "place"];

// Where the reported thing can be looked at. Reviews and messages have no
// page of their own; the queue used to show only a raw id for everything.
function targetHref(targetType: string, targetId: string): string | null {
  if (targetType === "user") return `/admin/users/${targetId}`;
  if (targetType === "post") return `/community/${targetId}`;
  if (targetType === "product") return `/shop/${targetId}`;
  if (targetType === "place") return `/admin/places/${targetId}`;
  return null;
}

const TAB_VALUES: (ReportStatus | "ALL")[] = [
  "PENDING",
  "REVIEWING",
  "RESOLVED",
  "DISMISSED",
  "ALL",
];

export function AdminReportsClient({
  initialReports,
}: {
  /** The "pending" tab, as GET /api/admin/reports?status=PENDING returns it. */
  initialReports: ReportRow[];
}) {
  const t = useTranslations("accountFlows.admin.reports");
  const locale = useLocale();
  const router = useRouter();
  const reasonT = useTranslations("sharedComponents.reportModal.reasons");
  const TAB_LABELS: Record<ReportStatus | "ALL", string> = {
    PENDING: t("tabs.pending"),
    REVIEWING: t("tabs.reviewing"),
    RESOLVED: t("tabs.resolved"),
    DISMISSED: t("tabs.dismissed"),
    ALL: t("tabs.all"),
  };
  const [tab, setTab] = useState<ReportStatus | "ALL">("PENDING");
  const [reports, setReports] = useState<ReportRow[]>(initialReports);
  const [isLoading, setIsLoading] = useState(false);
  const isFirstRun = useRef(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    startTransition(() => setIsLoading(true));
    fetch(`/api/admin/reports${tab !== "ALL" ? `?status=${tab}` : ""}`)
      .then((res) => res.json())
      .then((body) => {
        startTransition(() => {
          setReports(body.data ?? []);
          setIsLoading(false);
        });
      });
  };

  useEffect(() => {
    // The first view came with the page (page.tsx read it on the server);
    // only a filter the admin has touched since needs a request.
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    load();
    // `load` is a fresh closure every render but only truly depends on
    // tab, already listed — re-fetches exactly when the filter tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const resolve = async (id: string, status: "RESOLVED" | "DISMISSED") => {
    setBusyId(id);
    const res = await fetch(`/api/admin/reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note: notes[id] }),
    });
    setBusyId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.add({ title: body?.message ?? t("actionFailed"), type: "error" });
      // 409: another admin decided it first; show their decision.
      if (res.status === 409) {
        load();
        router.refresh();
      }
      return;
    }
    toast.add({ title: t("reportUpdatedToast"), type: "success" });
    load();
    // The sidebar's waiting count is rendered by the server layout.
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-display-md text-text-primary">{t("title")}</h1>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as ReportStatus | "ALL")}
      >
        <TabsList>
          {TAB_VALUES.map((value) => (
            <TabsTab key={value} value={value}>
              {TAB_LABELS[value]}
            </TabsTab>
          ))}
        </TabsList>
        {TAB_VALUES.map((value) => (
          <TabsPanel key={value} value={value} />
        ))}
      </Tabs>

      {isLoading ? (
        <ListSkeleton />
      ) : reports.length === 0 ? (
        <EmptyState icon={<Flag />} title={t("empty")} />
      ) : (
        <div className="flex flex-col gap-4">
          {reports.map((report) => (
            <Card key={report.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {report.priority === "HIGH" ? (
                    <Badge variant="destructive">{t("highPriority")}</Badge>
                  ) : null}
                  <Badge variant="neutral">
                    {TARGET_TYPES.includes(report.targetType)
                      ? t(`targetTypes.${report.targetType}`)
                      : report.targetType}
                  </Badge>
                  <span className="text-body-md font-semibold! text-text-primary">
                    {reasonT.has(report.reason)
                      ? reasonT(report.reason)
                      : report.reason}
                  </span>
                </div>
                <span className="text-body-sm text-text-tertiary">
                  {formatDate(report.createdAt, locale)}
                </span>
              </div>
              <p className="text-body-sm text-text-secondary">
                {t("reportedBy", {
                  name:
                    report.reporter?.name ??
                    report.reporter?.firstName ??
                    report.reporter?.email ??
                    t("unknownReporter"),
                })}{" "}
                {t("targetIdLabel")}{" "}
                <code className="text-body-sm">{report.targetId}</code>
              </p>
              <p className="text-body-md font-semibold! [overflow-wrap:anywhere] text-text-primary">
                {t("reportedTarget", {
                  target: report.targetLabel ?? t("targetGone"),
                })}
              </p>
              {targetHref(report.targetType, report.targetId) ? (
                <Link
                  href={targetHref(report.targetType, report.targetId)!}
                  target="_blank"
                  className="w-fit text-body-sm font-semibold! text-text-link hover:underline"
                >
                  {t("viewTarget")} ↗
                </Link>
              ) : null}
              {report.description ? (
                <p className="text-body-md text-text-primary">
                  {report.description}
                </p>
              ) : null}

              {report.status === "PENDING" || report.status === "REVIEWING" ? (
                <>
                  <Textarea
                    placeholder={t("resolutionNotePlaceholder")}
                    rows={2}
                    value={notes[report.id] ?? ""}
                    onChange={(e) =>
                      setNotes((prev) => ({
                        ...prev,
                        [report.id]: e.target.value,
                      }))
                    }
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="accent"
                      disabled={busyId === report.id}
                      onClick={() => resolve(report.id, "RESOLVED")}
                    >
                      {t("resolve")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === report.id}
                      onClick={() => resolve(report.id, "DISMISSED")}
                    >
                      {t("dismiss")}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-start gap-1.5">
                  <Badge
                    variant={
                      report.status === "RESOLVED" ? "success" : "neutral"
                    }
                  >
                    {TAB_LABELS[report.status]}
                  </Badge>
                  {report.reviewNote ? (
                    <p className="text-body-sm text-text-secondary">
                      {report.reviewNote}
                    </p>
                  ) : null}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
