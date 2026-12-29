"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Passkey } from "@/lib/graphql/types";

/** The keys of one's own account (decision 126). */
export function PasskeyList({
  passkeys,
  onRemove,
}: {
  passkeys: Passkey[];
  onRemove: (passkey: Passkey) => void;
}) {
  const t = useTranslations("security");
  const format = useFormatter();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium" });

  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {passkeys.map((passkey) => (
        <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{passkey.name}</p>
            <p className="text-xs text-muted-foreground">
              {t("passkeyAdded", { date: date(passkey.createdAt) })}
              {" · "}
              {passkey.lastUsedAt
                ? t("passkeyUsed", { date: date(passkey.lastUsedAt) })
                : t("passkeyUnused")}
              {passkey.backedUp && ` · ${t("passkeySynced")}`}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => onRemove(passkey)}>
            {t("passkeyRemove")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
