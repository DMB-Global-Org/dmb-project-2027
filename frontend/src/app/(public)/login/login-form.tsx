"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { SecondFactorStep } from "@/components/second-factor-step";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { SIGN_IN_MUTATION, VERIFY_SECOND_FACTOR_MUTATION } from "@/lib/graphql/operations";
import type { SecondFactorChallenge } from "@/lib/graphql/types";
import { REMINDER_KEY } from "@/lib/second-factor-reminder";
import { useApiErrorText } from "@/lib/use-api-error";

export function LoginForm() {
  const t = useTranslations("login");
  const tf = useTranslations("fields");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<SecondFactorChallenge | null>(null);

  function enter() {
    router.replace("/");
    router.refresh();
  }

  async function verify(code: string, trustDevice: boolean) {
    await gql(VERIFY_SECOND_FACTOR_MUTATION, { token: challenge!.token, code, trustDevice });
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
      />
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
      <Link href="/forgot" className="self-center text-sm text-muted-foreground underline underline-offset-4">
        {t("forgot")}
      </Link>
    </form>
  );
}
