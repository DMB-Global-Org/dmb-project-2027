import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { CONTACTS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { ContactsOverview } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { ContactList } from "./contact-list";
import { Notices } from "./notices";
import { RulesCard } from "./rules-card";

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const { add } = await searchParams;
  await requireActiveViewer();
  const t = await getTranslations("contacts");
  const { contactsOverview: overview } = await serverGql<{
    contactsOverview: ContactsOverview;
  }>(CONTACTS_QUERY);
  const { canCreate, ready, rulesPublished, rulesToAccept } = overview;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        {canCreate && (
          <Link href="/contacts/add" className={buttonVariants({ variant: "outline" })}>
            {t("addPerson")}
          </Link>
        )}
      </div>
      {canCreate && !ready && <p className="text-sm text-muted-foreground">{t("notReady")}</p>}
      {canCreate && !rulesPublished && (
        <p className="text-sm text-muted-foreground">{t("rulesMissing")}</p>
      )}
      {canCreate && rulesToAccept && <RulesCard rules={rulesToAccept} />}
      <Notices departures={overview.departures} formNotices={overview.formNotices} />
      <ContactList
        overview={overview}
        startAdding={add !== undefined}
        mayAdd={canCreate && ready && rulesPublished && !rulesToAccept}
      />
    </div>
  );
}
