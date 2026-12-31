import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CONTACT_FORM_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { PublicContactForm } from "@/lib/graphql/types";
import { JoinForm } from "./join-form";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [t, { contactForm }] = await Promise.all([
    getTranslations("join"),
    serverGql<{ contactForm: PublicContactForm | null }>(CONTACT_FORM_QUERY, { code }),
  ]);

  // Unknown, revoked or not ready: the API does not say which.
  if (!contactForm) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("unavailableTitle")}</CardTitle>
          <CardDescription>{t("unavailableText")}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("title")}</CardTitle>
        <CardDescription>
          {contactForm.partnerName ? t("from", { name: contactForm.partnerName }) : t("intro")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <JoinForm code={code} form={contactForm} />
      </CardContent>
    </Card>
  );
}
