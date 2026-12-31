import { isLocale } from "@/i18n/config";
import { ConfirmView } from "./confirm-view";

export default async function ConfirmPage({
  params,
  searchParams,
}: PageProps<"/confirm/[token]">) {
  const [{ token }, { lang }] = await Promise.all([params, searchParams]);
  const wanted = typeof lang === "string" && isLocale(lang) ? lang : null;
  return <ConfirmView token={token} lang={wanted} />;
}
