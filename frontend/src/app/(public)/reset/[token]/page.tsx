import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PASSWORD_RESET_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import { ResetForm } from "./reset-form";

/** Setting a new password from the e-mailed link (decision 125). */
export default async function ResetPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  const [t, { passwordReset }] = await Promise.all([
    getTranslations("reset"),
    serverGql<{ passwordReset: { email: string } | null }>(PASSWORD_RESET_QUERY, { token }),
  ]);

  // Unknown, expired, used or replaced: the API does not say which.
  if (!passwordReset) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("invalidTitle")}</CardTitle>
          <CardDescription>{t("invalidText")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/forgot" className="text-sm underline underline-offset-4">
            {t("again")}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("title")}</CardTitle>
        <CardDescription className="break-all">{passwordReset.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <ResetForm token={token} email={passwordReset.email} />
      </CardContent>
    </Card>
  );
}
