import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loadProfile } from "../load-profile";
import { SocialForm } from "./social-form";

/** Links to the Partner's profiles (decision 159). */
export default async function SocialmediaPage() {
  const [profile, t] = await Promise.all([loadProfile(), getTranslations("social")]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("hint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SocialForm profile={profile} />
        </CardContent>
      </Card>
    </div>
  );
}
