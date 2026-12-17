import { getTranslations } from "next-intl/server";
import { IMPORT_WAITING_QUERY, STRUCTURE_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import { displayName, type ImportWaitingEntry, type StructureEntry } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { ImportView } from "./import-view";
import { PendingSetupList } from "./pending-setup-list";
import { WaitingList } from "./waiting-list";

/** Import of an Amway structure export and links to set a password (decision 96). */
export default async function ImportPage() {
  const viewer = await requireActiveViewer();
  const [t, { structure }, { importWaiting }] = await Promise.all([
    getTranslations("import"),
    serverGql<{ structure: StructureEntry[] }>(STRUCTURE_QUERY),
    serverGql<{ importWaiting: ImportWaitingEntry[] }>(IMPORT_WAITING_QUERY),
  ]);

  // People may go under any active account of the caller's structure.
  const anchors = structure
    .filter(
      ({ account }) =>
        account.state === "ACTIVE" && !account.removed && !account.detachedOrg,
    )
    .map(({ depth, account }) => ({
      id: account.id,
      depth,
      label: account.partnerNumber
        ? `${displayName(account)} - ${account.partnerCountry} ${account.partnerNumber}`
        : displayName(account),
    }));
  const names = Object.fromEntries(
    structure.map(({ account }) => [account.id, displayName(account)]),
  );
  const pending = structure
    .map(({ account }) => account)
    .filter(
      (account) =>
        account.awaitingSetup && account.allowedActions.includes("SEND_ACCOUNT_SETUP"),
    );
  const defaultAnchor =
    anchors.find((anchor) => anchor.id === viewer.id)?.id ?? anchors[0]?.id ?? "";

  return (
    <div className="mx-auto w-full max-w-6xl flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <ImportView anchors={anchors} names={names} defaultAnchor={defaultAnchor} />
      <WaitingList entries={importWaiting} />
      <PendingSetupList accounts={pending} names={names} />
    </div>
  );
}
