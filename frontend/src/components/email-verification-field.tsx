"use client";

import { CheckIcon, Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CodeInput } from "@/components/code-input";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { ApiError } from "@/lib/graphql/errors";
import { useApiErrorText } from "@/lib/use-api-error";

/** Minutes a code works; the API's EMAIL_CODE_TTL_MS (decision 116). */
const CODE_MINUTES = 10;

type Step = "idle" | "sending" | "sent" | "checking" | "verified";

/**
 * The e-mail field of the pages that set a password, with the "Verify" button
 * on the same line (decision 116). The button sends a six-digit code; the boxes
 * for it appear under the field. The page learns the verified address through
 * `onVerified` (null again as soon as the address is edited).
 */
export function EmailVerificationField({
  token,
  defaultEmail,
  sendMutation,
  confirmMutation,
  onVerified,
  error,
}: {
  token: string;
  defaultEmail: string;
  sendMutation: string;
  confirmMutation: string;
  onVerified: (email: string | null) => void;
  /** An error of the page that belongs to this field (e.g. the address is taken). */
  error?: string | null;
}) {
  const t = useTranslations("emailVerification");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const [email, setEmail] = useState(defaultEmail);
  const [step, setStep] = useState<Step>("idle");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const resendAt = useRef(0);

  // The pause before the next code may be requested.
  useEffect(() => {
    if (step !== "sent" && step !== "checking") return;
    const tick = () =>
      setSecondsLeft(Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [step]);

  const verified = step === "verified";
  const codeShown = step === "sent" || step === "checking";

  function edit(value: string) {
    setEmail(value);
    // Another address needs its own code.
    if (step !== "idle") {
      setStep("idle");
      setCode("");
      setCodeError(null);
      onVerified(null);
    }
    setMessage(null);
  }

  async function send() {
    const address = email.trim();
    if (!address) return;
    setStep("sending");
    setMessage(null);
    setCodeError(null);
    setCode("");
    try {
      const data = await gql<Record<string, { resendAt: string }>>(sendMutation, {
        input: { token, email: address },
      });
      resendAt.current = new Date(Object.values(data)[0]!.resendAt).getTime();
      setSentTo(address);
      setStep("sent");
    } catch (e) {
      // Asked too soon: the code from before is still good, go on with it.
      if (e instanceof ApiError && e.code === "EMAIL_CODE_TOO_SOON") {
        resendAt.current = Date.now() + Number(e.details.retryAfterSeconds ?? 60) * 1000;
        setSentTo(address);
        setStep("sent");
        return;
      }
      setStep("idle");
      setMessage(errorText(e));
    }
  }

  async function confirm(digits: string) {
    setStep("checking");
    setCodeError(null);
    try {
      await gql(confirmMutation, { input: { token, email: sentTo, code: digits } });
      setStep("verified");
      onVerified(sentTo);
    } catch (e) {
      setCode("");
      if (e instanceof ApiError && e.code === "EMAIL_CODE_EXPIRED") {
        // Nothing to try again with: back to asking for a code.
        setStep("idle");
        setMessage(errorText(e));
        return;
      }
      setStep("sent");
      setCodeError(errorText(e));
    }
  }

  function change() {
    setStep("idle");
    setCode("");
    setMessage(null);
    onVerified(null);
  }

  const busy = step === "sending" || step === "checking";
  const waiting = codeShown && secondsLeft > 0;

  return (
    <div className="flex flex-col gap-2">
      <FormField
        id="email"
        label={tf("email")}
        error={error ?? message}
        hint={step === "idle" || step === "sending" ? t("hint") : undefined}
      >
        {/* The action sits inside the field, so the address gets the full width. */}
        <div className="relative">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            readOnly={verified}
            onChange={(event) => edit(event.target.value)}
            required
            aria-invalid={error || message ? true : undefined}
            className={verified ? "pr-10" : step === "idle" || step === "sending" ? "pr-[4.5rem]" : undefined}
          />
          {verified && (
            <CheckIcon
              role="img"
              aria-label={t("verified")}
              className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-success"
            />
          )}
          {(step === "idle" || step === "sending") && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="absolute top-1/2 right-0.5 h-9 -translate-y-1/2 px-2 font-semibold"
              loading={step === "sending"}
              disabled={!email.trim()}
              onClick={send}
            >
              {step === "sending" ? t("sending") : t("verify")}
            </Button>
          )}
        </div>
      </FormField>
      {verified && (
        <Button type="button" variant="link" size="sm" className="h-auto self-end p-0" onClick={change}>
          {t("change")}
        </Button>
      )}
      {codeShown && (
        <>
          <Callout>{t("sent", { email: sentTo, minutes: CODE_MINUTES })}</Callout>
          <div className="flex flex-col gap-1.5">
            <CodeInput
              value={code}
              onChange={(value) => {
                setCode(value);
                setCodeError(null);
              }}
              onComplete={confirm}
              disabled={step === "checking"}
              invalid={Boolean(codeError)}
              label={t("codeLabel")}
              digitLabel={(n) => t("digit", { n })}
            />
            {step === "checking" && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2Icon aria-hidden className="size-3.5 animate-spin" />
                {t("checking")}
              </p>
            )}
            {codeError && (
              <p role="alert" className="text-xs text-destructive">
                {codeError}
              </p>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
            {t("notReceived")}
            {waiting ? (
              <span>{t("resendIn", { seconds: secondsLeft })}</span>
            ) : (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                disabled={busy}
                onClick={send}
              >
                {t("resend")}
              </Button>
            )}
          </p>
        </>
      )}
    </div>
  );
}
