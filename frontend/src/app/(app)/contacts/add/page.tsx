import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { MY_CONTACT_FORM_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { MyContactForm } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { GuestButton } from "./guest-button";
import { QrView } from "./qr-view";

export default async function AddPersonPage() {
  await requireActiveViewer();
  const [t, tr, { myContactForm }] = await Promise.all([
    getTranslations("contacts"),
    getTranslations("reasons"),
    serverGql<{ myContactForm: MyContactForm }>(MY_CONTACT_FORM_QUERY),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <Link href="/contacts" className="text-sm text-muted-foreground hover:underline">
        {t("back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("addPerson")}</h1>
      {myContactForm.blocked ? (
        <p className="text-sm text-muted-foreground">{tr(myContactForm.blocked)}</p>
      ) : (
        <>
          <GuestButton />
          <Link href="/contacts?add=1" className={buttonVariants({ variant: "outline" })}>
            {t("quickEntry")}
          </Link>
          <h2 className="pt-2 text-lg font-semibold">{t("myQr")}</h2>
          <QrView form={myContactForm} />
        </>
      )}
    </div>
  );
}
