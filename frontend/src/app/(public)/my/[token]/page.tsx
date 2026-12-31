import { isLocale } from "@/i18n/config";
import { MY_DATA_TEXTS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { PublicContactForm } from "@/lib/graphql/types";
import { MyDataView } from "./my-data-view";

export default async function MyDataPage({ params, searchParams }: PageProps<"/my/[token]">) {
  const [{ token }, { lang }, { myDataTexts }] = await Promise.all([
    params,
    searchParams,
    serverGql<{ myDataTexts: PublicContactForm | null }>(MY_DATA_TEXTS_QUERY),
  ]);
  const wanted = typeof lang === "string" && isLocale(lang) ? lang : null;
  return <MyDataView token={token} lang={wanted} wording={myDataTexts} />;
}
