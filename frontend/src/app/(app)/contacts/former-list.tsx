"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ContactsOverview } from "@/lib/graphql/types";

/** People looked after before, with the caller's own events (decision 143). */
export function FormerList({ former }: { former: ContactsOverview["former"] }) {
  const t = useTranslations("handover");
  const format = useFormatter();

  if (former.length === 0) return null;
  return (
    <details className="shrink-0 rounded-lg border p-3 text-sm lg:max-h-1/2 lg:overflow-y-auto">
      <summary className="cursor-pointer font-medium">
        {t("formerTitle", { count: former.length })}
      </summary>
      <ul className="mt-2 flex flex-col divide-y">
        {former.map((person) => (
          <li key={person.id} className="py-2">
            <span className="font-medium">{person.name}</span>
            {person.events.length > 0 && (
              <span className="block text-muted-foreground">
                {person.events
                  .map(
                    (e) =>
                      `${e.kind} ${format.dateTime(new Date(e.happenedOn), {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      })}`,
                  )
                  .join(", ")}
              </span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
