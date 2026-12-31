import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { GUEST_MODE_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { GuestMode } from "@/lib/graphql/types";
import { GuestView } from "./guest-view";

export default async function GuestPage() {
  const [t, { guestMode }] = await Promise.all([
    getTranslations("guest"),
    serverGql<{ guestMode: GuestMode | null }>(GUEST_MODE_QUERY),
  ]);
  if (!guestMode) redirect("/");

  return <GuestView mode={guestMode} unavailable={t("unavailable")} />;
}
