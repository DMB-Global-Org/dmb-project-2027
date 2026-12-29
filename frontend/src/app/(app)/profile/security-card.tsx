"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasskeyList } from "./passkey-list";
import { TotpSetupForm } from "./totp-setup-form";
import { TrustedDeviceList } from "./trusted-device-list";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { SecondFactorStep } from "@/components/second-factor-step";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { gql } from "@/lib/graphql/client";
import { ApiError } from "@/lib/graphql/errors";
import {
  ADD_PASSKEY_MUTATION,
  DISABLE_SECOND_FACTOR_MUTATION,
  ENABLE_SECOND_FACTOR_MUTATION,
  FORGET_TRUSTED_DEVICE_MUTATION,
  FORGET_TRUSTED_DEVICES_MUTATION,
  REGENERATE_RECOVERY_CODES_MUTATION,
  REMOVE_PASSKEY_MUTATION,
  REMOVE_TOTP_MUTATION,
  SET_EMAIL_CODE_MUTATION,
  START_ENABLE_SECOND_FACTOR_MUTATION,
  START_PASSKEY_REGISTRATION_MUTATION,
  START_SECOND_FACTOR_CHANGE_MUTATION,
  START_TOTP_SETUP_MUTATION,
} from "@/lib/graphql/operations";
import type {
  Passkey,
  PasskeyRequest,
  SecondFactorAnswer,
  SecondFactorChallenge,
  SecondFactorSettings,
  TotpSetup,
} from "@/lib/graphql/types";
import { forgetPasskey, rememberPasskey } from "@/lib/passkey-memory";
import { createPasskey, signalRemovedPasskeys } from "@/lib/passkeys";
import { useApiErrorText } from "@/lib/use-api-error";

type Purpose = "enable" | "disable" | "codes" | "addKey" | "removeKey" | "addApp" | "removeApp" | "emailOff" | "emailOn";

/** Two-factor authentication of one's own account (decision 124). */
export function SecurityCard({ settings }: { settings: SecondFactorSettings }) {
  const t = useTranslations("security");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [challenge, setChallenge] = useState<SecondFactorChallenge | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Passkey | null>(null);
  // A confirmed request to create a key, waiting for its name.
  const [ceremony, setCeremony] = useState<PasskeyRequest | null>(null);
  // The secret of a new app, waiting for its first code.
  const [appSetup, setAppSetup] = useState<TotpSetup | null>(null);
  // A key or an app can stand in for the e-mailed code.
  const hasStrongMethod = settings.passkeys.length > 0 || settings.totpApp !== null;

  function reset() {
    setPurpose(null);
    setChallenge(null);
    setRemoving(null);
    setCeremony(null);
    setAppSetup(null);
    setError(null);
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("securityPassword") ?? "");
    setBusy(true);
    setError(null);
    try {
      const data = await gql<Record<string, SecondFactorChallenge>>(
        purpose === "enable" ? START_ENABLE_SECOND_FACTOR_MUTATION : START_SECOND_FACTOR_CHANGE_MUTATION,
        { password },
      );
      setChallenge(Object.values(data)[0]!);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const dropPasskeys = (keys: Passkey[]) =>
    signalRemovedPasskeys(settings.passkeyRpId, keys.map((key) => key.credentialId));

  /** Where the browser cannot drop a removed key itself, its holder has to. */
  const keyHint = (removed: boolean) =>
    removed ? { description: t("passkeyLeftover"), duration: 10_000 } : undefined;

  async function confirm(answer: SecondFactorAnswer) {
    const variables = { token: challenge!.token, ...answer };
    if (purpose === "addKey") {
      const data = await gql<{ startPasskeyRegistration: PasskeyRequest }>(
        START_PASSKEY_REGISTRATION_MUTATION,
        variables,
      );
      // The key is created on the next click: browsers want a fresh one.
      setCeremony(data.startPasskeyRegistration);
      setChallenge(null);
      return;
    }
    if (purpose === "addApp") {
      const data = await gql<{ startTotpSetup: TotpSetup }>(START_TOTP_SETUP_MUTATION, variables);
      setAppSetup(data.startTotpSetup);
      setChallenge(null);
      return;
    }
    if (purpose === "disable") {
      await gql(DISABLE_SECOND_FACTOR_MUTATION, variables);
      forgetPasskey();
      await dropPasskeys(settings.passkeys);
      toast.success(t("disabled"), keyHint(settings.passkeys.length > 0));
    } else if (purpose === "removeKey") {
      await gql(REMOVE_PASSKEY_MUTATION, { ...variables, id: removing!.id });
      if (settings.passkeys.length === 1) forgetPasskey();
      await dropPasskeys([removing!]);
      toast.success(t("passkeyRemoved"), keyHint(true));
    } else if (purpose === "removeApp") {
      await gql(REMOVE_TOTP_MUTATION, variables);
      toast.success(t("appRemoved"));
    } else if (purpose === "emailOff" || purpose === "emailOn") {
      const enabled = purpose === "emailOn";
      await gql(SET_EMAIL_CODE_MUTATION, { ...variables, enabled });
      toast.success(t(enabled ? "emailTurnedOn" : "emailTurnedOff"));
    } else {
      const data = await gql<Record<string, string[]>>(
        purpose === "enable" ? ENABLE_SECOND_FACTOR_MUTATION : REGENERATE_RECOVERY_CODES_MUTATION,
        variables,
      );
      setCodes(Object.values(data)[0]!);
      if (purpose === "enable") toast.success(t("enabled"));
    }
    reset();
    router.refresh();
  }

  async function addKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("passkeyName") ?? "").trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      const passkey = await createPasskey(ceremony!);
      await gql(ADD_PASSKEY_MUTATION, { passkey, name });
      rememberPasskey();
      toast.success(t("passkeyCreated"));
      reset();
      router.refresh();
    } catch (e) {
      // The request is used up either way: confirm again for another try.
      const text = e instanceof ApiError ? errorText(e) : t("passkeyCancelled");
      reset();
      setError(text);
    } finally {
      setBusy(false);
    }
  }

  function appDone(added: boolean) {
    reset();
    if (added) {
      toast.success(t("appAdded"));
      router.refresh();
    } else {
      setError(t("appExpired"));
    }
  }

  /** One device, or all of them without `id`. */
  async function forget(id?: string) {
    setError(null);
    try {
      await (id
        ? gql(FORGET_TRUSTED_DEVICE_MUTATION, { id })
        : gql(FORGET_TRUSTED_DEVICES_MUTATION));
      toast.success(t(id ? "deviceForgotten" : "devicesForgotten"));
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(codes!.join("\n"));
    toast.success(t("copied"));
  }

  return (
    <Card id="security">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* The switch shows what is in force; turning it asks for confirmation below. */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="twoFactor">{t("twoFactor")}</Label>
            <p id="twoFactorHint" className="text-xs text-muted-foreground">
              {t("description")}
            </p>
          </div>
          <Switch
            id="twoFactor"
            aria-describedby="twoFactorHint"
            checked={settings.enabled}
            disabled={purpose !== null || codes !== null}
            onCheckedChange={(checked) => {
              setError(null);
              setPurpose(checked ? "enable" : "disable");
            }}
          />
        </div>
        {codes ? (
          <>
            <p className="font-medium">{t("codesTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("codesText")}</p>
            <ul className="grid grid-cols-2 gap-1 rounded-lg border bg-muted/50 p-3 font-mono text-sm">
              {codes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copy}>
                {t("copy")}
              </Button>
              <Button onClick={() => setCodes(null)}>{t("codesDone")}</Button>
            </div>
          </>
        ) : challenge ? (
          <SecondFactorStep
            challenge={challenge}
            onSubmit={confirm}
            onRestart={reset}
            allowRecovery={purpose !== "enable"}
          />
        ) : appSetup ? (
          <TotpSetupForm setup={appSetup} onDone={appDone} onCancel={reset} />
        ) : ceremony ? (
          <form onSubmit={addKey} className="flex flex-col gap-3" noValidate>
            <FormField id="passkeyName" label={t("passkeyName")}>
              <Input id="passkeyName" name="passkeyName" maxLength={60} autoFocus required />
            </FormField>
            <p className="text-sm text-muted-foreground">{t("passkeyNameHint")}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy}>
                {t("passkeyCreate")}
              </Button>
              <Button type="button" variant="outline" onClick={reset}>
                {t("cancel")}
              </Button>
            </div>
          </form>
        ) : purpose ? (
          <form onSubmit={start} className="flex flex-col gap-3" noValidate>
            {removing && <p className="font-medium">{t("passkeyRemoving", { name: removing.name })}</p>}
            <FormField id="securityPassword" label={t("password")} error={error}>
              <Input
                id="securityPassword"
                name="securityPassword"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy}>
                {t("continue")}
              </Button>
              <Button type="button" variant="outline" onClick={reset}>
                {t("cancel")}
              </Button>
            </div>
          </form>
        ) : settings.enabled ? (
          <>
            <hr className="my-1" />
            <div className="flex flex-col gap-1">
              <p className="font-medium">{t("passkeys")}</p>
              <p className="text-xs text-muted-foreground">{t("passkeysText")}</p>
            </div>
            {settings.passkeys.length > 0 ? (
              <PasskeyList
                passkeys={settings.passkeys}
                onRemove={(passkey) => {
                  setError(null);
                  setRemoving(passkey);
                  setPurpose("removeKey");
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t("passkeyNone")}</p>
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => { setError(null); setPurpose("addKey"); }}>
                {t("passkeyAdd")}
              </Button>
            </div>
            {(settings.totpAvailable || settings.totpApp) && (
              <>
                <hr className="my-1" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium">{t("app")}</p>
                  <p className="text-xs text-muted-foreground">{t("appText")}</p>
                </div>
                {/* One app only: to change it, remove it and add the new one. */}
                {settings.totpApp ? (
                  <PasskeyList
                    passkeys={[
                      {
                        id: "app",
                        name: settings.totpApp.name ?? t("app"),
                        createdAt: settings.totpApp.addedAt,
                        lastUsedAt: settings.totpApp.lastUsedAt,
                      },
                    ]}
                    onRemove={() => {
                      setError(null);
                      setPurpose("removeApp");
                    }}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                    <p className="text-sm text-muted-foreground">{t("appNone")}</p>
                    <Button variant="outline" size="sm" onClick={() => { setError(null); setPurpose("addApp"); }}>
                      {t("appAdd")}
                    </Button>
                  </div>
                )}
              </>
            )}
            <hr className="my-1" />
            <p className="font-medium">{t("codes")}</p>
            <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">
                {t("codesLeft", { count: settings.recoveryCodesLeft })}
              </p>
              <Button variant="outline" size="sm" onClick={() => setPurpose("codes")}>
                {t("newCodes")}
              </Button>
            </div>
            <hr className="my-1" />
            {/* Only a key or an app can stand in for the e-mailed code. */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor="emailCode">{t("emailCode")}</Label>
                <p id="emailCodeHint" className="text-xs text-muted-foreground">
                  {!settings.emailCodeEnabled
                    ? t("emailOff")
                    : hasStrongMethod
                      ? t("emailOn")
                      : t("emailOnly")}
                </p>
              </div>
              <Switch
                id="emailCode"
                aria-describedby="emailCodeHint"
                checked={settings.emailCodeEnabled}
                disabled={settings.emailCodeEnabled && !hasStrongMethod}
                onCheckedChange={(checked) => {
                  setError(null);
                  setPurpose(checked ? "emailOn" : "emailOff");
                }}
              />
            </div>
            <hr className="my-1" />
            <div className="flex flex-col gap-1">
              <p className="font-medium">{t("devices", { count: settings.trustedDevices })}</p>
              <p className="text-xs text-muted-foreground">{t("devicesText")}</p>
            </div>
            {settings.trustedDeviceList.length > 0 ? (
              <TrustedDeviceList
                devices={settings.trustedDeviceList}
                onRemove={(device) => forget(device.id)}
              />
            ) : (
              <p className="rounded-lg border p-3 text-sm text-muted-foreground">{t("devicesNone")}</p>
            )}
            {settings.trustedDevices > 1 && (
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => forget()}>
                  {t("forgetDevices")}
                </Button>
              </div>
            )}
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
