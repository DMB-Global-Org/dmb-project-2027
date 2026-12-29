"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { gql } from "@/lib/graphql/client";
import {
  CHANGE_ROLE_MUTATION,
  CHANGE_STATUS_MUTATION,
  PROMOTE_MUTATION,
} from "@/lib/graphql/operations";
import {
  displayName,
  PARTNER_STATUSES,
  ROLES,
  type Account,
} from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";
import { DATA_CARD_ACTIONS } from "./account-data-card";
import { STRUCTURE_CARD_ACTIONS } from "./account-structure-card";
import { Section } from "./section";

function Alert({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-xs text-destructive">
      {text}
    </p>
  ) : null;
}

export function AccountActions({
  account,
  className,
}: {
  account: Account;
  className?: string;
}) {
  const t = useTranslations("account");
  const tr = useTranslations("roles");
  const ts = useTranslations("statuses");
  const errorText = useApiErrorText();
  const router = useRouter();
  const allowed = new Set(account.allowedActions);

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pickedRole, setRole] = useState(account.role);
  // The select shows the current role too (the server lists only the ones it
  // may be changed to); the list changes after a change, so never keep a role
  // that is not in it.
  // Kept in the order of the hierarchy (brak, Foundation, ... Diamond), not
  // with the current one first.
  const roleOptions = ROLES.filter(
    (r) => r === account.role || account.assignableRoles.includes(r),
  );
  const role = roleOptions.includes(pickedRole) ? pickedRole : account.role;
  const [status, setStatus] = useState(account.status);
  const [promoteOpen, setPromoteOpen] = useState(false);

  /** Runs one change; reports the result and reloads the page data. */
  async function run(
    key: string,
    action: () => Promise<unknown>,
    after?: () => void,
  ): Promise<boolean> {
    setBusy(true);
    setErrors({});
    try {
      await action();
      toast.success(t("saved"));
      if (after) after();
      else router.refresh();
      return true;
    } catch (e) {
      setErrors({ [errorField(e) ?? key]: errorText(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const id = account.id;
  // Setup link, e-mail, access, structure and personal data live in their own cards.
  const own = [...allowed].filter(
    (a) =>
      a !== "SEND_ACCOUNT_SETUP" &&
      a !== "CHANGE_ACCOUNT_EMAIL" &&
      a !== "RESET_SECOND_FACTOR" &&
      !(STRUCTURE_CARD_ACTIONS as readonly string[]).includes(a) &&
      !(DATA_CARD_ACTIONS as readonly string[]).includes(a),
  );
  if (allowed.size > 0 && own.length === 0) return null;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{t("actions")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {allowed.size === 0 && (
          <p className="text-sm text-muted-foreground">{t("noActions")}</p>
        )}

        {(allowed.has("CHANGE_ROLE") || allowed.has("CHANGE_STATUS")) && (
          <div className="flex flex-col gap-4 border-t pt-4 first:border-t-0 first:pt-0">
            {allowed.has("CHANGE_ROLE") && (
              <Section grouped title={t("roleSection")}>
                <div className="flex gap-2">
                  <NativeSelect
                    aria-label={t("roleSection")}
                    value={role}
                    onChange={(e) => setRole(e.target.value as typeof role)}
                  >
                    {roleOptions.map((r) => (
                      <option key={r} value={r}>
                        {tr(r)}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    disabled={busy || role === account.role}
                    onClick={() => run("role", () => gql(CHANGE_ROLE_MUTATION, { id, role }))}
                  >
                    {t("change")}
                  </Button>
                </div>
                <Alert text={errors.role} />
              </Section>
            )}

            {allowed.has("CHANGE_STATUS") && (
              <Section grouped title={t("statusSection")}>
                <div className="flex gap-2">
                  <NativeSelect
                    aria-label={t("statusSection")}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as typeof status)}
                  >
                    {PARTNER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {ts(s)}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run("status", () => gql(CHANGE_STATUS_MUTATION, { id, status }))
                    }
                  >
                    {t("change")}
                  </Button>
                </div>
                <Alert text={errors.status} />
              </Section>
            )}
          </div>
        )}

        {allowed.has("PROMOTE") && (
          <Section title={t("promoteSection")}>
            <Callout>{t("promoteHint")}</Callout>
            <div>
              <Button disabled={busy} onClick={() => setPromoteOpen(true)}>
                {t("promote")}
              </Button>
            </div>
          </Section>
        )}

      </CardContent>

      <Dialog open={promoteOpen} onOpenChange={setPromoteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("promoteTitle", { name: displayName(account) })}</DialogTitle>
            <DialogDescription>{t("promoteText")}</DialogDescription>
          </DialogHeader>
          <Alert text={errors.promote} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPromoteOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                const done = await run("promote", () =>
                  gql(PROMOTE_MUTATION, { id }),
                );
                if (done) setPromoteOpen(false);
              }}
            >
              {t("promote")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </Card>
  );
}
