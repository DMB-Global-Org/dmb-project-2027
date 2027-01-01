import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { MESSAGE_TEXTS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { MessageText } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { MessageTexts } from "./message-texts";

export default async function MessagesPage() {
  const viewer = await requireActiveViewer();
  // Only the SuperAdministrator; the server refuses everybody else as well.
  if (!viewer.isSuperAdmin) redirect("/accounts");
  const t = await getTranslations("messages");
  const { messageTexts } = await serverGql<{ messageTexts: MessageText[] }>(MESSAGE_TEXTS_QUERY);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <MessageTexts texts={messageTexts} />
    </div>
  );
}
