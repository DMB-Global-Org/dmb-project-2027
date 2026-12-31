import { getTranslations } from "next-intl/server";
import { CONTACTS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { ContactsOverview } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { ContactList } from "./contact-list";
import { Departures } from "./departures";
import { RulesCard } from "./rules-card";

export default async function ContactsPage() {
  await requireActiveViewer();
  const t = await getTranslations("contacts");
  const { contactsOverview: overview } = await serverGql<{
    contactsOverview: ContactsOverview;
  }>(CONTACTS_QUERY);
  const { canCreate, ready, rulesPublished, rulesToAccept } = overview;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {canCreate && !ready && <p className="text-sm text-muted-foreground">{t("notReady")}</p>}
      {canCreate && !rulesPublished && (
        <p className="text-sm text-muted-foreground">{t("rulesMissing")}</p>
      )}
      {canCreate && rulesToAccept && <RulesCard rules={rulesToAccept} />}
      <Departures departures={overview.departures} />
      <ContactList
        overview={overview}
        mayAdd={canCreate && ready && rulesPublished && !rulesToAccept}
      />
    </div>
  );
}
