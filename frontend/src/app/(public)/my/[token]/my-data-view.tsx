"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { FormField } from "@/components/form-field";
import { LanguageFromLink } from "@/components/language-from-link";
import { PhoneInput } from "@/components/phone-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { LOCALES } from "@/i18n/config";
import { gql } from "@/lib/graphql/client";
import {
  DELETE_MY_DATA_MUTATION,
  OPEN_MY_DATA_MUTATION,
  SET_MY_CONSENT_MUTATION,
  UPDATE_MY_DATA_MUTATION,
} from "@/lib/graphql/operations";
import type { MyData, PublicContactForm } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function MyDataView({
  token,
  lang,
  wording,
}: {
  token: string;
  lang: string | null;
  /** Current texts and who keeps the data; null when not published. */
  wording: PublicContactForm | null;
}) {
  const t = useTranslations("my");
  const errorText = useApiErrorText();
  // Undefined while the link is being checked.
  const [data, setData] = useState<MyData | null | undefined>(undefined);
  const [failed, setFailed] = useState("");
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    let gone = false;
    // Sent by the browser: a scanner that only downloads the page changes nothing.
    gql<{ openMyData: MyData | null }>(OPEN_MY_DATA_MUTATION, { token })
      .then(({ openMyData }) => !gone && setData(openMyData))
      .catch((e) => !gone && setFailed(errorText(e)));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const message = (title: string, text: string, again = false) => (
    <Card>
      <LanguageFromLink lang={lang} />
      <CardHeader>
        <CardTitle className="text-xl" role="status">
          {title}
        </CardTitle>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
      {again && (
        <CardContent>
          <Link href="/my" className={buttonVariants({ variant: "outline" })}>
            {t("newLink")}
          </Link>
        </CardContent>
      )}
    </Card>
  );

  if (deleted) return message(t("deletedTitle"), t("deletedText"));
  if (failed) return message(t("title"), failed);
  if (data === undefined) return message(t("title"), t("loading"));
  if (data === null) return message(t("invalidTitle"), t("invalidText"), true);

  return (
    <div className="flex flex-col gap-4">
      <LanguageFromLink lang={lang} />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          {data.partnerName && (
            <CardDescription>{t("partner", { name: data.partnerName })}</CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <DataForm token={token} data={data} />
        </CardContent>
      </Card>
      {wording && <Consents token={token} data={data} wording={wording} onChange={setData} />}
      <History events={data.events} />
      <DeleteData token={token} onDeleted={() => setDeleted(true)} />
    </div>
  );
}

function DataForm({ token, data }: { token: string; data: MyData }) {
  const t = useTranslations("my");
  const tf = useTranslations("fields");
  const tl = useTranslations("contactSettings.locales");
  const errorText = useApiErrorText();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    setBusy(true);
    setErrors({});
    setResult("");
    try {
      const { updateMyData } = await gql<{ updateMyData: boolean }>(UPDATE_MY_DATA_MUTATION, {
        token,
        input: {
          firstName: value("firstName"),
          lastName: value("lastName"),
          email: value("email"),
          phone: value("phone"),
          locale: value("locale"),
        },
      });
      setResult(t(updateMyData ? "savedNewEmail" : "saved"));
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const input = (name: "firstName" | "lastName" | "email", type: string) => (
    <FormField id={name} label={tf(name)} error={errors[name]}>
      <Input
        id={name}
        name={name}
        type={type}
        defaultValue={data[name]}
        aria-invalid={errors[name] ? true : undefined}
      />
    </FormField>
  );

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      {input("firstName", "text")}
      {input("lastName", "text")}
      {input("email", "email")}
      <FormField id="phone" label={tf("phone")} error={errors.phone}>
        <PhoneInput
          id="phone"
          name="phone"
          defaultValue={data.phone}
          aria-invalid={errors.phone ? true : undefined}
        />
      </FormField>
      <FormField id="locale" label={t("language")}>
        <NativeSelect id="locale" name="locale" defaultValue={data.locale}>
          {LOCALES.map((locale) => (
            <option key={locale} value={locale}>
              {tl(locale)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      {result && (
        <p role="status" className="text-sm">
          {result}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {t("save")}
      </Button>
    </form>
  );
}

function History({ events }: { events: MyData["events"] }) {
  const t = useTranslations("events");
  const format = useFormatter();

  if (events.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y text-sm">
          {events.map((event, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-medium">{event.kind}</span>
              <span className="text-muted-foreground">
                {format.dateTime(new Date(event.happenedOn), {
                  dateStyle: "medium",
                  timeZone: "UTC",
                })}
                {event.partnerName && ` · ${event.partnerName}`}
                {event.testConsent && ` · ${t("testConsent")}`}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Consents({
  token,
  data,
  wording,
  onChange,
}: {
  token: string;
  data: MyData;
  wording: PublicContactForm;
  onChange: (data: MyData) => void;
}) {
  const t = useTranslations("my");
  const tj = useTranslations("join");
  const tk = useTranslations("contactSettings.kinds");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const textOf = (kind: string) =>
    wording.texts.find((x) => x.kind === kind)?.content.find((c) => c.locale === locale)?.text ??
    "";

  async function set(kind: string, given: boolean) {
    // Said here rather than by the server, which would only name the field.
    if (given && data.needsAcceptance && !accepted) {
      setError(t("acceptFirst"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { setMyConsent } = await gql<{ setMyConsent: MyData }>(SET_MY_CONSENT_MUTATION, {
        token,
        kind,
        given,
        accepted,
      });
      onChange(setMyConsent);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const c = wording.controller;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("consentsTitle")}</CardTitle>
        <CardDescription>{t("consentsHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          {tj("controller")}{" "}
          {[c.name, c.street, `${c.postalCode} ${c.city}`, c.country, c.email]
            .filter(Boolean)
            .join(", ")}
        </p>
        {(["DATA_NOTICE", "REGULATIONS"] as const).map((kind) => (
          <details key={kind} className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{tk(kind)}</summary>
            <p className="mt-2 whitespace-pre-line">{textOf(kind)}</p>
          </details>
        ))}
        {data.needsAcceptance && (
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={accepted}
              onCheckedChange={(on) => setAccepted(on === true)}
            />
            <span>
              {tj("age")} {tj("accept")}
            </span>
          </label>
        )}
        {data.consents.map((consent) => (
          <label key={consent.kind} className="flex items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              disabled={busy}
              checked={consent.given}
              onCheckedChange={(on) => set(consent.kind, on === true)}
            />
            <span className="whitespace-pre-line">{textOf(consent.kind)}</span>
          </label>
        ))}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function DeleteData({ token, onDeleted }: { token: string; onDeleted: () => void }) {
  const t = useTranslations("my");
  const tc = useTranslations("contacts");
  const errorText = useApiErrorText();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await gql(DELETE_MY_DATA_MUTATION, { token });
      setOpen(false);
      onDeleted();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" className="self-center" onClick={() => setOpen(true)}>
        {t("delete")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("delete")}</DialogTitle>
            <DialogDescription>{t("deleteText")}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
