import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getViewer } from "@/lib/graphql/viewer";
import { PASSKEY_COOKIE } from "@/lib/passkey-memory";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const [t, viewer] = await Promise.all([getTranslations("login"), getViewer()]);
  if (viewer && viewer !== "API_DOWN") redirect("/");
  const passkeyFirst = (await cookies()).has(PASSKEY_COOKIE);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <LoginForm passkeyFirst={passkeyFirst} />
        {/* For contacts and customers, who have no password. */}
        <Link href="/my" className="mt-4 block text-center text-sm text-muted-foreground underline">
          {t("myData")}
        </Link>
      </CardContent>
    </Card>
  );
}
