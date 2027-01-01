import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { CONTACT_SETTINGS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { ContactSettings } from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { CaretakerEmails } from "./caretaker-emails";
import { ControllerForm } from "./controller-form";
import { Interests } from "./interests";
import { ConsentTexts } from "./consent-texts";

export default async function ContactSettingsPage() {
  const viewer = await requireActiveViewer();
  // Only the SuperAdministrator; the server refuses everybody else as well.
  if (!viewer.isSuperAdmin) redirect("/accounts");
  const t = await getTranslations("contactSettings");
  const { contactSettings } = await serverGql<{ contactSettings: ContactSettings }>(
    CONTACT_SETTINGS_QUERY,
  );
  const { missing } = contactSettings;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {missing.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ready")}</p>
      ) : (
        <div className="rounded-lg border p-3 text-sm">
          <p className="font-medium">{t("missingTitle")}</p>
          <ul className="ml-5 list-disc">
            {missing.map((key) => (
              <li key={key}>{key === "CONTROLLER" ? t("controllerTitle") : t(`kinds.${key}`)}</li>
            ))}
          </ul>
        </div>
      )}
      <ControllerForm controller={contactSettings.controller} />
      <ConsentTexts texts={contactSettings.consentTexts} />
      <CaretakerEmails value={contactSettings.caretakerEmails} />
      <Interests interests={contactSettings.interests} />
    </div>
  );
}
