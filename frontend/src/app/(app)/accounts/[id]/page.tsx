import { ExternalLinkIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ACCOUNT_QUERY, REASSIGNABLE_CONTACTS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import {
  displayName,
  type Account,
  type AccountState,
  type ReassignableContacts,
} from "@/lib/graphql/types";
import { requireActiveViewer } from "@/lib/graphql/viewer";
import { SOCIAL_NAMES, SOCIAL_PLATFORMS } from "@/lib/social";
import { AccountActions } from "./account-actions";
import { AccountContactsCard } from "./account-contacts-card";
import { UplinePersonValue } from "./upline-person-value";
import { AccountDataCard } from "./account-data-card";
import { AccountStructureCard } from "./account-structure-card";
import { AccountStatusCard } from "./account-status-card";
import { ContactValue } from "./contact-value";

const STATE_VARIANT: Record<
  AccountState,
  "success" | "destructive" | "outline"
> = {
  ACTIVE: "success",
  PENDING_ACTIVATION: "outline",
  DEACTIVATED: "destructive",
};

export default async function AccountPage({
  params,
}: PageProps<"/accounts/[id]">) {
  const { id } = await params;
  await requireActiveViewer();
  const [t, tev, tst, { account }] = await Promise.all([
    getTranslations("account"),
    getTranslations("emailVerification"),
    getTranslations("states"),
    // A malformed id is "not found" for the API as well.
    serverGql<{ account: Account | null }>(ACCOUNT_QUERY, { id }).catch(() => ({
      account: null,
    })),
  ]);
  if (!account) notFound();
  // Null unless the caller may pass this blocked Partner's contacts on.
  const reassignable =
    account.state === "DEACTIVATED"
      ? (
          await serverGql<{ reassignableContacts: ReassignableContacts | null }>(
            REASSIGNABLE_CONTACTS_QUERY,
            { accountId: id },
          )
        ).reassignableContacts
      : null;

  // The sponsor comes from the API: the owner always sees theirs, others only
  // when the sponsor is within their reach (decision 120).
  const recommender = account.recommender;
  const partnerNumber = account.partnerNumber
    ? `${account.partnerCountry ?? ""} ${account.partnerNumber}`.trim()
    : null;
  const contactRows: [string, ReactNode][] = [
    [
      t("email"),
      <span key="email" className="flex flex-col items-start gap-1">
        <ContactValue kind="email" value={account.email} />
        <Badge variant={account.emailVerified ? "success" : "outline"}>
          {account.emailVerified ? tev("verified") : tev("unverified")}
        </Badge>
      </span>,
    ],
    [
      t("phone"),
      account.phone ? (
        <ContactValue key="phone" kind="phone" value={account.phone} />
      ) : (
        "–"
      ),
    ],
    ...SOCIAL_PLATFORMS.flatMap((platform): [string, ReactNode][] => {
      const url = account.socialLinks[platform];
      return url
        ? [
            [
              SOCIAL_NAMES[platform],
              <a
                key={platform}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 break-all underline"
              >
                {url}
                <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden />
              </a>,
            ],
          ]
        : [];
    }),
  ];
  const rows: [string, ReactNode][] = [
    [
      t("accessSection"),
      <span key="state">
        <Badge variant={STATE_VARIANT[account.state]}>
          {tst(account.state)}
        </Badge>
      </span>,
    ],
    [
      t("recommender"),
      recommender ? (
        <UplinePersonValue key="recommender" person={recommender} />
      ) : (
        "–"
      ),
    ],
    [
      t("directPlatinum"),
      account.platinum ? (
        account.platinum.id === recommender?.id ? (
          <span key="platinum" className="text-muted-foreground">
            {t("sameAsRecommender")}
          </span>
        ) : (
          <UplinePersonValue key="platinum" person={account.platinum} />
        )
      ) : (
        "–"
      ),
    ],
    [
      t("profile"),
      account.profileCompleted ? t("profileDone") : t("profileMissing"),
    ],
  ];

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/accounts"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {t("back")}
        </Link>
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {displayName(account)}
          <Badge variant={STATE_VARIANT[account.state]}>
            {tst(account.state)}
          </Badge>
        </h1>
        {partnerNumber && (
          <p className="text-muted-foreground">{partnerNumber}</p>
        )}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6">
          <AccountStatusCard account={account} />
          <Card>
            <section className="mx-(--card-spacing) flex flex-col gap-3 border-b pb-(--card-spacing)">
              <CardTitle>{t("contactSection")}</CardTitle>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
                {contactRows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <CardHeader>
              <CardTitle>{t("details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-6 xl:col-start-2">
          <AccountActions account={account} />
          <AccountDataCard account={account} />
          {reassignable && <AccountContactsCard accountId={id} data={reassignable} />}
        </div>
        <AccountStructureCard account={account} className="xl:col-start-3" />
      </div>
    </div>
  );
}
