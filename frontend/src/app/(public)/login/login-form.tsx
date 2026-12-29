"use client";

import { browserSupportsWebAuthn, WebAuthnAbortService } from "@simplewebauthn/browser";
import { KeyRoundIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { SecondFactorStep } from "@/components/second-factor-step";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { ApiError } from "@/lib/graphql/errors";
import {
  FINISH_PASSKEY_LOGIN_MUTATION,
  SIGN_IN_MUTATION,
  START_PASSKEY_LOGIN_MUTATION,
  VERIFY_SECOND_FACTOR_MUTATION,
} from "@/lib/graphql/operations";
import type { PasskeyRequest, SecondFactorAnswer, SecondFactorChallenge } from "@/lib/graphql/types";
import { forgetPasskey, rememberPasskey } from "@/lib/passkey-memory";
import { signalRemovedPasskeys, signWithPasskey } from "@/lib/passkeys";
import { REMINDER_KEY } from "@/lib/second-factor-reminder";
import { useApiErrorText } from "@/lib/use-api-error";

const noSubscription = () => () => {};

export function LoginForm({ passkeyFirst }: { passkeyFirst: boolean }) {
  const t = useTranslations("login");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<SecondFactorChallenge | null>(null);

  // Known only in the browser. The server assumes so where a key was used
  // before, so that screen does not flash the password form first.
  const passkeys = useSyncExternalStore(noSubscription, browserSupportsWebAuthn, () => passkeyFirst);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  // The key is the default where one was used before (decision 128).
  const [usePassword, setUsePassword] = useState(!passkeyFirst);
  const prompted = useRef(false);

  /** `asked` is false for the prompt the page opens by itself. */
  async function signInWithPasskey(asked = true) {
    setPasskeyBusy(true);
    setPasskeyError(null);
    try {
      const { startPasskeyLogin } = await gql<{ startPasskeyLogin: PasskeyRequest }>(
        START_PASSKEY_LOGIN_MUTATION,
      );
      const passkey = await signWithPasskey(startPasskeyLogin);
      try {
        await gql(FINISH_PASSKEY_LOGIN_MUTATION, { passkey });
      } catch (e) {
        if (e instanceof ApiError && e.code === "PASSKEY_UNKNOWN") {
          forgetPasskey();
          await signalRemovedPasskeys(JSON.parse(startPasskeyLogin.options).rpId, [
            JSON.parse(passkey.response).id,
          ]);
        }
        throw e;
      }
      rememberPasskey();
      enter();
    } catch (e) {
      // Turned down: the password is next. Say why only when it was asked for,
      // or when the API refused: some browsers refuse to open the prompt alone.
      if (e instanceof ApiError) setPasskeyError(errorText(e));
      else if (asked) setPasskeyError(t("passkeyCancelled"));
      setUsePassword(true);
      setPasskeyBusy(false);
    }
  }

  function choosePassword() {
    WebAuthnAbortService.cancelCeremony();
    setUsePassword(true);
  }

  useEffect(() => {
    if (!passkeyFirst || prompted.current || !browserSupportsWebAuthn()) return;
    prompted.current = true;
    void signInWithPasskey(false);
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function enter() {
    router.replace("/");
    router.refresh();
  }

  async function verify(answer: SecondFactorAnswer, trustDevice: boolean) {
    await gql(VERIFY_SECOND_FACTOR_MUTATION, { token: challenge!.token, ...answer, trustDevice });
    if ("passkey" in answer) rememberPasskey();
    enter();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { signIn } = await gql<{
        signIn: {
          viewer: { mfaEnabled: boolean } | null;
          challenge: SecondFactorChallenge | null;
        };
      }>(SIGN_IN_MUTATION, {
        email: String(form.get("email") ?? "").trim(),
        password: String(form.get("password") ?? ""),
      });
      if (signIn.challenge) {
        setChallenge(signIn.challenge);
        setBusy(false);
        return;
      }
      if (!signIn.viewer?.mfaEnabled) sessionStorage.setItem(REMINDER_KEY, "1");
      enter();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  if (challenge) {
    return (
      <SecondFactorStep
        challenge={challenge}
        onSubmit={verify}
        onRestart={() => setChallenge(null)}
        allowRecovery
        offerTrust
        preferApp
      />
    );
  }

  if (passkeys && !usePassword) {
    return (
      <div className="flex flex-col gap-4">
        <Button onClick={() => signInWithPasskey()} loading={passkeyBusy}>
          <KeyRoundIcon />
          {t("passkey")}
        </Button>
        <Button variant="outline" onClick={choosePassword}>
          {t("usePassword")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <FormField id="email" label={tf("email")}>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </FormField>
      <FormField id="password" label={tf("password")} error={error}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={error ? true : undefined}
        />
      </FormField>
      <Button type="submit" loading={busy}>
        {t("submit")}
      </Button>
      {passkeys && (
        <>
          <Button type="button" variant="outline" onClick={() => signInWithPasskey()} loading={passkeyBusy}>
            <KeyRoundIcon />
            {t("passkey")}
          </Button>
          {passkeyError && (
            <p role="alert" className="text-xs text-destructive">
              {passkeyError}
            </p>
          )}
        </>
      )}
      <Link href="/forgot" className="self-center text-sm text-muted-foreground underline underline-offset-4">
        {t("forgot")}
      </Link>
    </form>
  );
}
