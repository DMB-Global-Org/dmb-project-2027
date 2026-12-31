import { getTranslations } from "next-intl/server";
import { requireActiveViewer } from "@/lib/graphql/viewer";

/** Nothing chosen yet: the place where a card opens. */
export default async function ContactsPage() {
  await requireActiveViewer();
  const t = await getTranslations("contacts");

  return (
    <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
      {t("selectHint")}
    </p>
  );
}
