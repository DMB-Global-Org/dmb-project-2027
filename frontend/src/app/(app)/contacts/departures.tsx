"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { gql } from "@/lib/graphql/client";
import { DISMISS_DEPARTURE_MUTATION } from "@/lib/graphql/operations";
import type { ContactsOverview } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** People who registered under another sponsor; it does not say which. */
export function Departures({ departures }: { departures: ContactsOverview["departures"] }) {
  const t = useTranslations("contacts");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();

  async function dismiss(id: string) {
    try {
      await gql(DISMISS_DEPARTURE_MUTATION, { id });
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  return (
    <ul className="flex flex-col gap-2">
      {departures.map((d) => (
        <li
          key={d.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
        >
          <span>
            {t("departed", { name: d.name })}{" "}
            <span className="text-muted-foreground">
              {format.dateTime(new Date(d.createdAt), { dateStyle: "medium" })}
            </span>
          </span>
          <Button variant="outline" onClick={() => dismiss(d.id)}>
            {t("dismiss")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
