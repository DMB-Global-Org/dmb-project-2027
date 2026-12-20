"use client";

import { CheckIcon, CopyIcon, MailIcon, PhoneIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const CONFIRM_MS = 3000;

const KINDS = {
  email: { Icon: MailIcon, scheme: "mailto:", open: "emailWrite", copy: "emailCopy", copied: "emailCopied", failed: "emailCopyFailed" },
  phone: { Icon: PhoneIcon, scheme: "tel:", open: "phoneCall", copy: "phoneCopy", copied: "phoneCopied", failed: "phoneCopyFailed" },
} as const;

/**
 * An e-mail address or phone number with an "open" (mailto/tel) and a "copy to
 * clipboard" icon. The icons are muted so they do not compete with the value;
 * they turn normal on hover.
 */
export function ContactValue({ kind, value }: { kind: "email" | "phone"; value: string }) {
  const { Icon, scheme, open, copy: copyKey, copied: copiedKey, failed } = KINDS[kind];
  const href = scheme + (kind === "phone" ? value.replace(/[^\d+]/g, "") : value);
  const t = useTranslations("account");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t(copiedKey), { duration: CONFIRM_MS });
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), CONFIRM_MS);
    } catch {
      toast.error(t(failed));
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="break-all">{value}</span>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              nativeButton={false}
              render={<a href={href} />}
              className="text-muted-foreground"
              aria-label={t(open)}
            />
          }
        >
          <Icon />
        </TooltipTrigger>
        <TooltipContent>{t(open)}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={copy}
              className="text-muted-foreground"
              aria-label={t(copyKey)}
            />
          }
        >
          {copied ? <CheckIcon className="text-green-600" /> : <CopyIcon />}
        </TooltipTrigger>
        <TooltipContent>{t(copyKey)}</TooltipContent>
      </Tooltip>
    </span>
  );
}
