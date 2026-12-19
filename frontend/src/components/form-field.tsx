import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/** A label, its control and the error under it. */
export function FormField({
  id,
  label,
  error,
  hint,
  labelAddon,
  children,
}: {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  /** Next to the label, e.g. an (i) button. */
  labelAddon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {labelAddon ? (
        <div className="flex items-center gap-1">
          <Label htmlFor={id}>{label}</Label>
          {labelAddon}
        </div>
      ) : (
        <Label htmlFor={id}>{label}</Label>
      )}
      {children}
      {hint && !error && (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
