import { getTranslations } from "next-intl/server";
import { STRUCTURE_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { StructureEntry } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { StructureTable } from "./structure-table";

export default async function AccountsPage() {
  await requireActiveViewer();
  const [t, { structure }] = await Promise.all([
    getTranslations("accounts"),
    serverGql<{ structure: StructureEntry[] }>(STRUCTURE_QUERY),
  ]);

  return (
    <div data-fill-viewport className="flex min-h-0 flex-1 flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <StructureTable structure={structure} />
    </div>
  );
}
