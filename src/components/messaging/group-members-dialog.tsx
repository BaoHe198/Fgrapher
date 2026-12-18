"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";

import { ReportModal } from "@/components/modals/report-modal";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { resolvePartyName } from "@/lib/party-name";

type MemberRole = "customer" | "provider" | "crew" | "added";

interface GroupPerson {
  id: string;
  name: string | null;
  firstName: string | null;
  avatar: string | null;
  profiles: { displayName: string | null }[];
}

interface GroupMember extends GroupPerson {
  role: MemberRole;
  isMe: boolean;
  canRemove: boolean;
}

interface GroupDetails {
  id: string;
  booking: { id: string } | null;
  viewerRole: MemberRole;
  canManage: boolean;
  maxMembers: number;
  members: GroupMember[];
  bookedProviders: GroupPerson[];
}

const ROLE_LABEL_KEY: Record<MemberRole, string> = {
  customer: "roleCustomer",
  provider: "roleProvider",
  crew: "roleCrew",
  added: "roleAdded",
};

interface GroupMembersDialogProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called once the viewer has left the group. */
  onLeft: () => void;
}

/**
 * A booking group's members, and — for the customer and the main provider
 * — adding and removing them (task 54). Shows names and pictures only.
 */
export function GroupMembersDialog({
  conversationId,
  open,
  onOpenChange,
  onLeft,
}: GroupMembersDialogProps) {
  const t = useTranslations("sharedComponents.groupMembers");
  const [details, setDetails] = useState<GroupDetails | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [includeHistory, setIncludeHistory] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);

  // No state is set before the request: this runs from an effect.
  const load = async () => {
    const res = await fetch(`/api/conversations/${conversationId}/members`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    startTransition(() => {
      if (res?.data) {
        setDetails(res.data);
        setLoadFailed(false);
      } else setLoadFailed(true);
    });
  };

  useEffect(() => {
    if (open) void load();
    // load reads only conversationId, which is a dependency already.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, conversationId]);

  const add = async (body: { email?: string; userId?: string }) => {
    setBusyId(body.userId ?? "email");
    setAddError(null);
    const res = await fetch(`/api/conversations/${conversationId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, includeHistory }),
    }).catch(() => null);
    const payload = res ? await res.json().catch(() => null) : null;
    setBusyId(null);
    if (!res?.ok) {
      setAddError(payload?.message ?? t("actionFailed"));
      return;
    }
    setEmail("");
    toast.add({ title: t("added"), type: "success" });
    await load();
  };

  const remove = async (member: GroupMember) => {
    setBusyId(member.id);
    const res = await fetch(
      `/api/conversations/${conversationId}/members/${member.id}`,
      { method: "DELETE" },
    ).catch(() => null);
    const payload = res ? await res.json().catch(() => null) : null;
    setBusyId(null);
    if (!res?.ok) {
      toast.add({
        title: payload?.message ?? t("actionFailed"),
        type: "error",
      });
      return;
    }
    if (member.isMe) {
      toast.add({ title: t("left"), type: "success" });
      onOpenChange(false);
      onLeft();
      return;
    }
    toast.add({
      title: t("removed", { name: resolvePartyName(member, t("unknown")) }),
      type: "success",
    });
    await load();
  };

  const me = details?.members.find((m) => m.isMe);
  const isFull = details ? details.members.length >= details.maxMembers : false;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("privacyNote")}</DialogDescription>
          </DialogHeader>

          {!details ? (
            loadFailed ? (
              <div className="flex flex-col items-start gap-2">
                <p role="alert" className="text-body-sm text-danger">
                  {t("loadFailed")}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setLoadFailed(false);
                    void load();
                  }}
                >
                  {t("retry")}
                </Button>
              </div>
            ) : (
              <div className="flex justify-center py-6">
                <Loader2 className="size-6 animate-spin text-text-tertiary" />
              </div>
            )
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <p className="text-body-sm text-text-secondary">
                  {t("count", {
                    count: details.members.length,
                    max: details.maxMembers,
                  })}
                </p>
                <ul className="flex flex-col gap-2">
                  {details.members.map((member) => {
                    const name = member.isMe
                      ? t("you")
                      : resolvePartyName(member, t("unknown"));
                    return (
                      <li key={member.id} className="flex items-center gap-3">
                        <Avatar className="size-9">
                          {member.avatar ? (
                            <AvatarImage src={member.avatar} alt="" />
                          ) : null}
                          <AvatarFallback>
                            {name[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-body-md text-text-primary">
                            {name}
                          </span>
                          <Badge variant="neutral" className="w-fit">
                            {t(ROLE_LABEL_KEY[member.role])}
                          </Badge>
                        </div>
                        {!member.isMe ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setReportId(member.id)}
                          >
                            {t("report")}
                          </Button>
                        ) : null}
                        {member.canRemove && !member.isMe ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => remove(member)}
                          >
                            {busyId === member.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : null}
                            {t("remove")}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>

              {details.canManage ? (
                <form
                  className="flex flex-col gap-3 border-t border-border-subtle pt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (email.trim()) void add({ email: email.trim() });
                  }}
                >
                  <p className="text-body-md font-semibold! text-text-primary">
                    {t("addTitle")}
                  </p>
                  {isFull ? (
                    <p className="text-body-sm text-text-secondary">
                      {t("full", { max: details.maxMembers })}
                    </p>
                  ) : (
                    <>
                      <p className="text-body-sm text-text-secondary">
                        {details.viewerRole === "customer"
                          ? t("addHintCustomer")
                          : t("addHintProvider")}
                      </p>
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <Input
                            type="email"
                            label={t("emailLabel")}
                            placeholder={t("emailPlaceholder")}
                            value={email}
                            maxLength={254}
                            autoComplete="off"
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </div>
                        <Button
                          type="submit"
                          variant="accent"
                          disabled={!email.trim() || busyId !== null}
                        >
                          {busyId === "email" ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : null}
                          {t("add")}
                        </Button>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Checkbox
                          checked={includeHistory}
                          onCheckedChange={(checked) =>
                            setIncludeHistory(checked === true)
                          }
                          label={t("includeHistory")}
                        />
                        <p className="text-caption text-text-tertiary">
                          {t("includeHistoryHint")}
                        </p>
                      </div>
                      {addError ? (
                        <p role="alert" className="text-body-sm text-danger">
                          {addError}
                        </p>
                      ) : null}

                      {details.bookedProviders.length > 0 ? (
                        <div className="flex flex-col gap-2">
                          <p className="text-body-sm font-semibold! text-text-primary">
                            {t("bookedTitle")}
                          </p>
                          <p className="text-caption text-text-tertiary">
                            {t("bookedHint")}
                          </p>
                          <ul className="flex flex-col gap-2">
                            {details.bookedProviders.map((person) => (
                              <li
                                key={person.id}
                                className="flex items-center gap-3"
                              >
                                <Avatar className="size-8">
                                  {person.avatar ? (
                                    <AvatarImage src={person.avatar} alt="" />
                                  ) : null}
                                  <AvatarFallback>
                                    {resolvePartyName(person, "?")[0]}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="min-w-0 flex-1 truncate text-body-sm text-text-primary">
                                  {resolvePartyName(person, t("unknown"))}
                                </span>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={busyId !== null}
                                  onClick={() => add({ userId: person.id })}
                                >
                                  {busyId === person.id ? (
                                    <Loader2 className="size-4 animate-spin" />
                                  ) : null}
                                  {t("add")}
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </>
                  )}
                </form>
              ) : null}

              {details.canManage && details.booking ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  nativeButton={false}
                  render={
                    <Link href={`/dashboard/bookings/${details.booking.id}`} />
                  }
                >
                  {t("viewBooking")}
                </Button>
              ) : null}

              {me?.canRemove ? (
                confirmLeave ? (
                  <div className="flex flex-col gap-2 border-t border-border-subtle pt-4">
                    <p className="text-body-sm text-text-secondary">
                      {t("confirmLeave")}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => remove(me)}
                      >
                        {t("leave")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmLeave(false)}
                      >
                        {t("cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start text-danger"
                    onClick={() => setConfirmLeave(true)}
                  >
                    {t("leave")}
                  </Button>
                )
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {reportId ? (
        <ReportModal
          open
          onOpenChange={(next) => {
            if (!next) setReportId(null);
          }}
          targetType="user"
          targetId={reportId}
        />
      ) : null}
    </>
  );
}
