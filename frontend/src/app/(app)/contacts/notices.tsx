"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { gql } from "@/lib/graphql/client";
import {
  DISMISS_DEPARTURE_MUTATION,
  DISMISS_FORM_NOTICE_MUTATION,
} from "@/lib/graphql/operations";
import type { ContactsOverview } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/**
 * What happened to people without the Partner doing it: somebody registered
 * under another sponsor (which one is not said), or filled in the form while
 * already in dMb.
 */
export function Notices({
  departures,
  formNotices,
}: {
  departures: ContactsOverview["departures"];
  formNotices: ContactsOverview["formNotices"];
}) {
  const t = useTranslations("contacts");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();

  const notices = [
    ...departures.map((d) => ({
      ...d,
      text: [
        t("departed", { name: d.name }),
        d.events.length > 0 &&
          t("departedEvents", {
            events: d.events
              .map(
                (e) =>
                  `${e.kind} ${format.dateTime(new Date(e.happenedOn), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  })}`,
              )
              .join(", "),
          }),
      ]
        .filter(Boolean)
        .join(" "),
      mutation: DISMISS_DEPARTURE_MUTATION,
    })),
    ...formNotices.map((n) => ({
      ...n,
      text: t(`formNotice.${n.kind}`, { name: n.name }),
      mutation: DISMISS_FORM_NOTICE_MUTATION,
    })),
  ].toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));

  async function dismiss(mutation: string, id: string) {
    try {
      await gql(mutation, { id });
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  if (notices.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {notices.map((notice) => (
        <li
          key={notice.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
        >
          <span>
            {notice.text}{" "}
            <span className="text-muted-foreground">
              {format.dateTime(new Date(notice.createdAt), { dateStyle: "medium" })}
            </span>
          </span>
          <Button variant="outline" onClick={() => dismiss(notice.mutation, notice.id)}>
            {t("dismiss")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
