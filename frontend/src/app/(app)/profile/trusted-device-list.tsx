"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TrustedDevice } from "@/lib/graphql/types";

/** Browsers that skip the second step, each with its own "remove". */
export function TrustedDeviceList({
  devices,
  onRemove,
}: {
  devices: TrustedDevice[];
  onRemove: (device: TrustedDevice) => void;
}) {
  const t = useTranslations("security");
  const format = useFormatter();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium" });

  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {devices.map((device) => (
        <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {[device.browser, device.system].filter(Boolean).join(" · ") || t("deviceUnknown")}
              {device.current && <Badge variant="success">{t("deviceCurrent")}</Badge>}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("passkeyAdded", { date: date(device.addedAt) })}
              {" · "}
              {t("deviceValidUntil", { date: date(device.expiresAt) })}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => onRemove(device)}>
            {t("passkeyRemove")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
