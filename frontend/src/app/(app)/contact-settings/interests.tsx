"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { SAVE_INTEREST_MUTATION } from "@/lib/graphql/operations";
import type { Interest } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

export function Interests({ interests }: { interests: Interest[] }) {
  const t = useTranslations("contactSettings");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(input: { id?: string; name: string; active: boolean }) {
    setBusy(true);
    try {
      await gql(SAVE_INTEREST_MUTATION, input);
      toast.success(t("saved"));
      router.refresh();
      return true;
    } catch (e) {
      toast.error(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (name && (await save({ name, active: true }))) form.reset();
  }

  async function rename(event: FormEvent<HTMLFormElement>, item: Interest) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (name && (await save({ id: item.id, name, active: item.active }))) setRenaming(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("interestsTitle")}</CardTitle>
        <CardDescription>{t("interestsHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col divide-y">
          {interests.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              {renaming === item.id ? (
                <form onSubmit={(e) => rename(e, item)} className="flex flex-1 gap-2">
                  <Input
                    name="name"
                    aria-label={t("interestName")}
                    defaultValue={item.name}
                    maxLength={100}
                    autoFocus
                  />
                  <Button type="submit" disabled={busy}>
                    {t("save")}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                    {t("cancel")}
                  </Button>
                </form>
              ) : (
                <>
                  <span className={item.active ? "text-sm" : "text-sm text-muted-foreground"}>
                    {item.name}
                    {!item.active && ` (${t("off")})`}
                  </span>
                  <span className="flex gap-2">
                    <Button variant="outline" onClick={() => setRenaming(item.id)}>
                      {t("rename")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => save({ id: item.id, name: item.name, active: !item.active })}
                    >
                      {t(item.active ? "switchOff" : "switchOn")}
                    </Button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="flex gap-2">
          <Input name="name" aria-label={t("interestName")} placeholder={t("interestName")} maxLength={100} />
          <Button type="submit" disabled={busy}>
            {t("add")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
