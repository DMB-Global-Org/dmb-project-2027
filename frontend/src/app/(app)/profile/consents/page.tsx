import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivationNotice } from "../activation-notice";
import { loadProfile } from "../load-profile";
import { ConsentsForm } from "./consents-form";

export default async function ConsentsPage() {
  const [profile, t] = await Promise.all([loadProfile(), getTranslations("nav")]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <ActivationNotice profile={profile} other="data" />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("consents")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ConsentsForm acceptedAt={profile.consentsAcceptedAt} />
        </CardContent>
      </Card>
    </div>
  );
}
