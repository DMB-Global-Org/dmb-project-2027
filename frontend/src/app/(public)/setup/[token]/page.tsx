import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ACCOUNT_SETUP_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { AccountSetupPreview } from "@/lib/graphql/types";
import { SetupForm } from "./setup-form";

/** Setting the password of an imported account (decision 96). */
export default async function SetupPage({ params }: PageProps<"/setup/[token]">) {
  const { token } = await params;
  const [t, { accountSetup }] = await Promise.all([
    getTranslations("setup"),
    serverGql<{ accountSetup: AccountSetupPreview | null }>(ACCOUNT_SETUP_QUERY, { token }),
  ]);

  // Unknown, expired, used or replaced: the API does not say which.
  if (!accountSetup) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("invalidTitle")}</CardTitle>
          <CardDescription>{t("invalidText")}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("title")}</CardTitle>
        <CardDescription>{t("intro")}</CardDescription>
      </CardHeader>
      <CardContent>
        <SetupForm token={token} email={accountSetup.email} />
      </CardContent>
    </Card>
  );
}
