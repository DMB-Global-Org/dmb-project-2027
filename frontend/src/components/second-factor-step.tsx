"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { CodeInput } from "@/components/code-input";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gql } from "@/lib/graphql/client";
import { RESEND_SECOND_FACTOR_MUTATION } from "@/lib/graphql/operations";
import { ApiError } from "@/lib/graphql/errors";
import type { SecondFactorChallenge } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** Minutes a code works; the API's MFA_CODE_TTL_MS (decision 124). */
const CODE_MINUTES = 10;

/**
 * The second step: the e-mailed code, or a recovery code. `onSubmit` sends it
 * and throws when the API refuses; `onRestart` leaves a step that is over.
 */
export function SecondFactorStep({
  challenge,
  onSubmit,
  onRestart,
  allowRecovery,
  offerTrust,
}: {
  challenge: SecondFactorChallenge;
  onSubmit: (code: string, trustDevice: boolean) => Promise<void>;
  onRestart: () => void;
  allowRecovery?: boolean;
  offerTrust?: boolean;
}) {
  const t = useTranslations("secondStep");
  const errorText = useApiErrorText();
  const [recovery, setRecovery] = useState(!challenge.codeSent && Boolean(allowRecovery));
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(challenge.codeSent);
  const [resendAt, setResendAt] = useState(() => new Date(challenge.resendAt).getTime());
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [resendAt]);

  async function submit(value: string) {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value, trust);
    } catch (e) {
      if (e instanceof ApiError && e.code === "SECOND_FACTOR_EXPIRED") {
        onRestart();
        return;
      }
      setCode("");
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setCode("");
    try {
      const { resendSecondFactorCode } = await gql<{
        resendSecondFactorCode: SecondFactorChallenge;
      }>(RESEND_SECOND_FACTOR_MUTATION, { token: challenge.token });
      setCodeSent(true);
      setResendAt(new Date(resendSecondFactorCode.resendAt).getTime());
    } catch (e) {
      if (e instanceof ApiError && e.code === "SECOND_FACTOR_EXPIRED") onRestart();
      else setError(errorText(e));
    }
  }

  function onForm(event: FormEvent) {
    event.preventDefault();
    if (code.trim()) void submit(code.trim());
  }

  return (
    <form onSubmit={onForm} className="flex flex-col gap-4" noValidate>
      {!recovery && <Callout>{codeSent ? t("sent", { minutes: CODE_MINUTES }) : t("notSent")}</Callout>}
      {recovery ? (
        <FormField id="recoveryCode" label={t("recoveryLabel")} error={error}>
          <Input
            id="recoveryCode"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoFocus
          />
        </FormField>
      ) : (
        <div className="flex flex-col gap-1.5">
          <CodeInput
            value={code}
            onChange={(value) => {
              setCode(value);
              setError(null);
            }}
            onComplete={submit}
            disabled={busy}
            invalid={Boolean(error)}
            label={t("codeLabel")}
            digitLabel={(n) => t("digit", { n })}
          />
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      {offerTrust && (
        <div className="flex items-center gap-2">
          <Checkbox id="trustDevice" checked={trust} onCheckedChange={(v) => setTrust(v === true)} />
          <Label htmlFor="trustDevice">{t("trust")}</Label>
        </div>
      )}
      <Button type="submit" loading={busy} disabled={recovery ? !code.trim() : code.length < 6}>
        {t("confirm")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        {!recovery &&
          (secondsLeft > 0 ? (
            <span>{t("resendIn", { seconds: secondsLeft })}</span>
          ) : (
            <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={resend}>
              {t("resend")}
            </Button>
          ))}
        {allowRecovery && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => {
              setRecovery(!recovery);
              setCode("");
              setError(null);
            }}
          >
            {recovery ? t("useEmail") : t("useRecovery")}
          </Button>
        )}
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onRestart}>
          {t("restart")}
        </Button>
      </div>
    </form>
  );
}
