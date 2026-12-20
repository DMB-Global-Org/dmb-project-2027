"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { PersonSelect } from "@/components/person-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { gql } from "@/lib/graphql/client";
import {
  CANDIDATES_QUERY,
  CHANGE_RECOMMENDER_MUTATION,
  REMOVE_ACCOUNT_MUTATION,
  SET_ADMINISTRATOR_MUTATION,
} from "@/lib/graphql/operations";
import {
  displayName,
  personOptionLabel,
  type Account,
  type RecommenderCandidate,
} from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";
import { AccountStateSection } from "./account-state";
import { Section } from "./section";

/** Actions that put the card on the page; the others live in the actions card. */
export const STRUCTURE_CARD_ACTIONS = [
  "ACTIVATE",
  "DEACTIVATE",
  "SET_ADMINISTRATOR",
  "CHANGE_RECOMMENDER",
  "REMOVE_FROM_STRUCTURE",
] as const;

function Alert({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-xs text-destructive">
      {text}
    </p>
  ) : null;
}

/** Access to the account (activate / block), the Administrator flag and the place in the structure (move / remove). */
export function AccountStructureCard({
  account,
  className,
}: {
  account: Account;
  className?: string;
}) {
  const t = useTranslations("account");
  const ta = useTranslations("administrator");
  const errorText = useApiErrorText();
  const router = useRouter();
  const allowed = new Set(account.allowedActions);

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [moveOpen, setMoveOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [candidates, setCandidates] = useState<RecommenderCandidate[]>([]);
  const [sponsorId, setSponsorId] = useState("");
  const id = account.id;

  if (!STRUCTURE_CARD_ACTIONS.some((a) => allowed.has(a))) return null;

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

  async function openMove() {
    setErrors({});
    try {
      const { recommenderCandidates } = await gql<{
        recommenderCandidates: RecommenderCandidate[];
      }>(CANDIDATES_QUERY, { id });
      setCandidates(recommenderCandidates);
      setSponsorId(recommenderCandidates[0]?.id ?? "");
      setMoveOpen(true);
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  async function move() {
    const done = await run("move", () =>
      gql(CHANGE_RECOMMENDER_MUTATION, { id, recommenderId: sponsorId }),
    );
    if (done) setMoveOpen(false);
  }

  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-4">
        <AccountStateSection account={account} />

        {allowed.has("SET_ADMINISTRATOR") && (
          <Section title={ta("flagSection")}>
            <Label className="flex items-center gap-3 font-normal">
              <Switch
                checked={account.isAdministrator}
                disabled={busy}
                onCheckedChange={(checked) =>
                  run("administrator", () =>
                    gql(SET_ADMINISTRATOR_MUTATION, { id, value: checked === true }),
                  )
                }
              />
              {ta("flag")}
            </Label>
            <p className="text-xs text-muted-foreground">{ta("flagHint")}</p>
            <Alert text={errors.administrator} />
          </Section>
        )}

        {(allowed.has("CHANGE_RECOMMENDER") || allowed.has("REMOVE_FROM_STRUCTURE")) && (
          <Section title={t("structureSection")}>
            <div className="flex flex-wrap gap-2">
              {allowed.has("CHANGE_RECOMMENDER") && (
                <Button variant="outline" disabled={busy} onClick={openMove}>
                  {t("changeRecommender")}
                </Button>
              )}
              {allowed.has("REMOVE_FROM_STRUCTURE") && (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => setRemoveOpen(true)}
                >
                  {t("remove")}
                </Button>
              )}
            </div>
          </Section>
        )}
      </CardContent>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("changeRecommender")}</DialogTitle>
            <DialogDescription>
              {t("moveHint", { name: displayName(account) })}
            </DialogDescription>
          </DialogHeader>
          {candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noCandidates")}</p>
          ) : (
            <PersonSelect
              aria-label={t("newRecommender")}
              options={candidates.map((c) => ({
                id: c.id,
                depth: c.depth,
                email: c.email,
                label: personOptionLabel(c),
              }))}
              value={sponsorId}
              onChange={setSponsorId}
            />
          )}
          <Alert text={errors.move} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveOpen(false)}>
              {t("cancel")}
            </Button>
            <Button disabled={busy || !sponsorId} onClick={move}>
              {t("move")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("removeTitle", { name: displayName(account) })}</DialogTitle>
            <DialogDescription>{t("removeText")}</DialogDescription>
          </DialogHeader>
          <Alert text={errors.remove} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                run(
                  "remove",
                  () => gql(REMOVE_ACCOUNT_MUTATION, { id }),
                  () => {
                    setRemoveOpen(false);
                    router.replace("/accounts");
                    router.refresh();
                  },
                )
              }
            >
              {t("remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
