"use client";

import { KeyRoundIcon } from "lucide-react";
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
import type { SecondFactorAnswer, SecondFactorChallenge } from "@/lib/graphql/types";
import { passkeyForStep } from "@/lib/passkeys";
import { useApiErrorText } from "@/lib/use-api-error";

/** Minutes a code works; the API's MFA_CODE_TTL_MS (decision 124). */
const CODE_MINUTES = 10;

type Method = "passkey" | "totp" | "email" | "recovery";

/**
 * The second step: a passkey, a code of the authenticator app, the e-mailed
 * code, or a recovery code.
 * `onSubmit` sends the answer and throws when the API refuses; `onRestart`
 * leaves a step that is over.
 */
export function SecondFactorStep({
  challenge,
  onSubmit,
  onRestart,
  allowRecovery,
  offerTrust,
  preferApp,
}: {
  challenge: SecondFactorChallenge;
  onSubmit: (answer: SecondFactorAnswer, trustDevice: boolean) => Promise<void>;
  onRestart: () => void;
  allowRecovery?: boolean;
  offerTrust?: boolean;
  /**
   * After the password the app's code comes first: the key was offered on the
   * login page already (decision 128).
   */
  preferApp?: boolean;
}) {
  const t = useTranslations("secondStep");
  const errorText = useApiErrorText();
  const [method, setMethod] = useState<Method>(() => {
    if (challenge.totp && (preferApp || !challenge.passkey)) return "totp";
    if (challenge.passkey) return "passkey";
    return !challenge.codeSent && allowRecovery ? "recovery" : "email";
  });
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

  function fail(e: unknown) {
    if (e instanceof ApiError && e.code === "SECOND_FACTOR_EXPIRED") onRestart();
    // Anything else than the API is the browser: closed or refused by the user.
    else setError(e instanceof ApiError ? errorText(e) : t("passkeyCancelled"));
  }

  async function send(answer: () => Promise<SecondFactorAnswer>) {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(await answer(), trust);
    } catch (e) {
      setCode("");
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const submitCode = (value: string) =>
    send(async () => (method === "totp" ? { totp: value } : { code: value }));
  const submitPasskey = () => send(async () => ({ passkey: await passkeyForStep(challenge.token) }));

  async function sendEmail() {
    setError(null);
    setCode("");
    try {
      const { resendSecondFactorCode } = await gql<{
        resendSecondFactorCode: SecondFactorChallenge;
      }>(RESEND_SECOND_FACTOR_MUTATION, { token: challenge.token });
      setCodeSent(true);
      setResendAt(new Date(resendSecondFactorCode.resendAt).getTime());
    } catch (e) {
      fail(e);
    }
  }

  function change(next: Method) {
    setMethod(next);
    setCode("");
    setError(null);
  }

  function useEmail() {
    change("email");
    if (!codeSent) void sendEmail();
  }

  function onForm(event: FormEvent) {
    event.preventDefault();
    if (method === "passkey") void submitPasskey();
    else if (code.trim()) void submitCode(code.trim());
  }

  const link = (label: string, onClick: () => void) => (
    <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onClick}>
      {label}
    </Button>
  );
  const problem = error && (
    <p role="alert" className="text-xs text-destructive">
      {error}
    </p>
  );

  return (
    <form onSubmit={onForm} className="flex flex-col gap-4" noValidate>
      {method === "passkey" && (
        <>
          <Callout>{t("passkeyText")}</Callout>
          {problem}
        </>
      )}
      {(method === "email" || method === "totp") && (
        <>
          <Callout>
            {method === "totp"
              ? challenge.totpName
                ? t("appTextNamed", { name: challenge.totpName })
                : t("appText")
              : codeSent
                ? t("sent", { minutes: CODE_MINUTES })
                : t("notSent")}
          </Callout>
          <div className="flex flex-col gap-1.5">
            <CodeInput
              // A fresh field per method.
              key={method}
              value={code}
              onChange={(value) => {
                setCode(value);
                setError(null);
              }}
              onComplete={submitCode}
              disabled={busy}
              invalid={Boolean(error)}
              label={method === "totp" ? t("appCodeLabel") : t("codeLabel")}
              digitLabel={(n) => t("digit", { n })}
            />
            {problem}
          </div>
        </>
      )}
      {method === "recovery" && (
        <FormField id="recoveryCode" label={t("recoveryLabel")} error={error}>
          <Input
            id="recoveryCode"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoFocus
          />
        </FormField>
      )}
      {offerTrust && (
        <div className="flex items-center gap-2">
          <Checkbox id="trustDevice" checked={trust} onCheckedChange={(v) => setTrust(v === true)} />
          <Label htmlFor="trustDevice">{t("trust")}</Label>
        </div>
      )}
      <Button
        type="submit"
        loading={busy}
        disabled={
          method === "recovery" ? !code.trim() : method !== "passkey" && code.length < 6
        }
      >
        {method === "passkey" && <KeyRoundIcon />}
        {method === "passkey" ? t("usePasskey") : t("confirm")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        {method === "email" &&
          (secondsLeft > 0 ? (
            <span>{t("resendIn", { seconds: secondsLeft })}</span>
          ) : (
            link(t("resend"), sendEmail)
          ))}
        {method !== "totp" && challenge.totp && link(t("useApp"), () => change("totp"))}
        {method !== "passkey" && challenge.passkey && link(t("usePasskey"), () => change("passkey"))}
        {method !== "email" && challenge.emailAllowed && link(t("useEmail"), useEmail)}
        {method !== "recovery" && allowRecovery && link(t("useRecovery"), () => change("recovery"))}
        {link(t("restart"), onRestart)}
      </div>
    </form>
  );
}
