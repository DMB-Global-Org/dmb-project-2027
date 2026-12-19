import { InfoIcon } from "lucide-react"
import * as React from "react"
import { cn } from "cn"

/** A highlighted hint: bordered, softly tinted, with an info icon. */
function Callout({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="callout"
      role="note"
      className={cn(
        "flex items-start gap-2.5 rounded-lg border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground",
        className
      )}
      {...props}
    >
      <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export { Callout }
