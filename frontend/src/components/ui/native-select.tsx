import * as React from "react"
import { cn } from "cn"

/** A plain <select> in the look of the other inputs. */
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "h-11 w-full min-w-0 cursor-pointer md:h-8 rounded-lg border border-input bg-transparent px-2 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm dark:bg-input/30 dark:[&>option]:bg-card",
        className
      )}
      {...props}
    />
  )
}

export { NativeSelect }
