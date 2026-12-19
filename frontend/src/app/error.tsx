"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("errors");
  // Errors of server rendering arrive without detail, so the device decides:
  // offline means no connection, otherwise the server failed.
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
      <p>{t(online ? "SERVER_ERROR" : "NETWORK")}</p>
      <Button onClick={reset}>{t("retry")}</Button>
    </main>
  );
}
