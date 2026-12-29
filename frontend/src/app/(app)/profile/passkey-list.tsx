"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Passkey } from "@/lib/graphql/types";

/** A key, or the authenticator app, which is listed the same way. */
export type ListedMethod = Pick<Passkey, "id" | "name" | "createdAt" | "lastUsedAt"> &
  Partial<Pick<Passkey, "backedUp">>;

/** The keys or the app of one's own account (decisions 126, 127). */
export function PasskeyList<T extends ListedMethod>({
  passkeys,
  onRemove,
}: {
  passkeys: T[];
  onRemove: (passkey: T) => void;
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
