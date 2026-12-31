import { getTranslations } from "next-intl/server";
import { LanguageFromLink } from "@/components/language-from-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isLocale } from "@/i18n/config";
import { RequestForm } from "./request-form";

export default async function MyDataRequestPage({ searchParams }: PageProps<"/my">) {
  const [t, { lang }] = await Promise.all([getTranslations("my"), searchParams]);
  return (
    <Card>
      <LanguageFromLink lang={typeof lang === "string" && isLocale(lang) ? lang : null} />
      <CardHeader>
        <CardTitle className="text-xl">{t("title")}</CardTitle>
        <CardDescription>{t("requestHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <RequestForm />
      </CardContent>
    </Card>
  );
}
