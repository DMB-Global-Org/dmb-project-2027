"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** A card that starts folded to its title; folded, the title shows how many rows are inside. */
export function CollapsibleCard({
  title,
  count,
  description,
  contentClassName,
  children,
}: {
  title: string;
  count: number;
  description: ReactNode;
  contentClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-controls={contentId}
              className="flex w-full items-center gap-2 rounded text-left"
            >
              <Chevron className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              {open ? title : `${title} (${count})`}
            </button>
          </h2>
        </CardTitle>
        {open && <CardDescription className="pl-6">{description}</CardDescription>}
      </CardHeader>
      <CardContent id={contentId} hidden={!open} className={open ? contentClassName : undefined}>
        {children}
      </CardContent>
    </Card>
  );
}
