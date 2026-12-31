import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { MY_CONTACT_FORM_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { MyContactForm } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { QrView } from "./qr-view";

export default async function QrPage() {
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
      <h1 className="text-2xl font-semibold tracking-tight">{t("myQr")}</h1>
      {myContactForm.blocked ? (
        <p className="text-sm text-muted-foreground">{tr(myContactForm.blocked)}</p>
      ) : (
        <QrView form={myContactForm} />
      )}
    </div>
  );
}
