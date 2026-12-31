"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { GuestMode } from "@/lib/graphql/types";
import { JoinForm } from "../join/[code]/join-form";
import { UnlockDialog } from "./unlock-dialog";

export function GuestView({ mode, unavailable }: { mode: GuestMode; unavailable: string }) {
  const t = useTranslations("guest");
  const tj = useTranslations("join");
  const [done, setDone] = useState(false);
  // A new key empties the form for the next person.
  const [turn, setTurn] = useState(0);
  const { form } = mode;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{tj("title")}</CardTitle>
          <CardDescription>
            {!form
              ? unavailable
              : form.partnerName
                ? tj("from", { name: form.partnerName })
                : tj("intro")}
          </CardDescription>
        </CardHeader>
        {form && (
          <CardContent>
            {done ? (
              <div className="flex flex-col gap-4">
                <p role="status" className="text-sm">
                  {t("done")}
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setTurn((n) => n + 1);
                    setDone(false);
                  }}
                >
                  {t("next")}
                </Button>
              </div>
            ) : (
              <JoinForm key={turn} form={form} onDone={() => setDone(true)} />
            )}
          </CardContent>
        )}
      </Card>
      <UnlockDialog passkey={mode.passkey} />
    </div>
  );
}
