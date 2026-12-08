"use client";

import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { gql } from "@/lib/graphql/client";
import { SEND_SETUP_LINKS_MUTATION } from "@/lib/graphql/operations";
import { displayName, type Account } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** Imported accounts whose holders have no password yet; the caller sends them links (decision 96). */
export function PendingSetupList({
  accounts,
  names,
}: {
  accounts: Account[];
  names: Record<string, string>;
}) {
  const t = useTranslations("import");
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const ids = [...selected].filter((id) => accounts.some((a) => a.id === id));
  const allSelected = accounts.length > 0 && ids.length === accounts.length;

  async function send() {
    setBusy(true);
    try {
      await gql(SEND_SETUP_LINKS_MUTATION, { ids });
      toast.success(t("sent", { count: ids.length }));
      setSelected(new Set());
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  function linkState(account: Account): string {
    if (!account.setupLinkSentAt || !account.setupLinkExpiresAt) return t("linkNone");
    if (new Date(account.setupLinkExpiresAt).getTime() <= now) {
      return t("linkExpired", { date: date(account.setupLinkExpiresAt) });
    }
    return t("linkSent", {
      sent: date(account.setupLinkSentAt),
      until: date(account.setupLinkExpiresAt),
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("pendingTitle")}</CardTitle>
        <CardDescription>{t("pendingHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pendingEmpty")}</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">
                      <Checkbox
                        aria-label={t("selectAll")}
                        checked={allSelected}
                        onCheckedChange={(on) =>
                          setSelected(on ? new Set(accounts.map((a) => a.id)) : new Set())
                        }
                      />
                    </TableHead>
                    <TableHead>{t("person")}</TableHead>
                    <TableHead>{t("number")}</TableHead>
                    <TableHead>{t("sponsor")}</TableHead>
                    <TableHead>{t("link")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell>
                        <Checkbox
                          aria-label={displayName(account)}
                          checked={selected.has(account.id)}
                          onCheckedChange={(on) => toggle(account.id, on)}
                        />
                      </TableCell>
                      <TableCell>
                        <Link href={`/accounts/${account.id}`} className="font-medium hover:underline">
                          {displayName(account)}
                        </Link>
                        <div className="text-xs text-muted-foreground">{account.email}</div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {`${account.partnerCountry ?? ""} ${account.partnerNumber ?? ""}`.trim() || "–"}
                      </TableCell>
                      <TableCell>{names[account.recommenderId ?? ""] ?? "–"}</TableCell>
                      <TableCell className="text-xs">{linkState(account)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div>
              <Button disabled={ids.length === 0 || busy} onClick={send}>
                {t("send", { count: ids.length })}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
