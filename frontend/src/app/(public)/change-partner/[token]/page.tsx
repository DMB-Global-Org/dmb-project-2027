import { isLocale } from "@/i18n/config";
import { ChangeView } from "./change-view";

export default async function ChangePartnerPage({
  params,
  searchParams,
}: PageProps<"/change-partner/[token]">) {
  const [{ token }, { lang }] = await Promise.all([params, searchParams]);
  const wanted = typeof lang === "string" && isLocale(lang) ? lang : null;
  return <ChangeView token={token} lang={wanted} />;
}
