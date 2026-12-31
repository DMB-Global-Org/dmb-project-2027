import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/graphql/errors";
import { CONTACTS_QUERY, OPEN_CONTACT_MUTATION } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { ContactCard, ContactsOverview } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { ContactDetails } from "./contact-details";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  await requireActiveViewer();
  const { id } = await params;
  const t = await getTranslations("contacts");

  let card: ContactCard;
  try {
    ({ openContact: card } = await serverGql<{ openContact: ContactCard }>(OPEN_CONTACT_MUTATION, {
      id,
    }));
  } catch (e) {
    if (e instanceof ApiError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { contactsOverview } = await serverGql<{ contactsOverview: ContactsOverview }>(
    CONTACTS_QUERY,
  );
  const { contact } = card;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <Link href="/contacts" className="text-sm text-muted-foreground hover:underline lg:hidden">
        {t("back")}
      </Link>
      {/* Stays in sight while the card scrolls under it. */}
      <div className="sticky top-0 z-10 -my-3 flex flex-col lg:mt-0 gap-1 border-b bg-background py-3">
        <h2 className="text-2xl font-semibold tracking-tight">
          {[contact.firstName, contact.lastName].filter(Boolean).join(" ")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {[
            t(contact.confirmed ? "confirmed" : "unconfirmed"),
            contact.caretakerName && t("caretaker", { name: contact.caretakerName }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <ContactDetails
        card={card}
        interests={contactsOverview.interests}
        countries={contactsOverview.countries}
      />
    </div>
  );
}
