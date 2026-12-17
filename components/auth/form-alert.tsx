import type React from "react"
import { AlertCircle, CheckCircle2, Info } from "lucide-react"
import { cn } from "@/lib/utils"

type Variant = "error" | "success" | "info"

const styles: Record<Variant, string> = {
  error: "border-destructive/30 bg-destructive/10 text-destructive dark:text-red-300",
  success: "border-success/30 bg-success/10 text-success",
  info: "border-primary/25 bg-primary/10 text-foreground",
}

const icons: Record<Variant, React.ElementType> = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
}

/** An inline message inside a form. Errors are announced immediately; others politely. */
export function FormAlert({
  variant = "error",
  children,
  action,
  className,
}: {
  variant?: Variant
  children: React.ReactNode
  /** Optional follow-up, e.g. a "Resend email" link. */
  action?: React.ReactNode
  className?: string
}) {
  const Icon = icons[variant]
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-3 text-sm", styles[variant], className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-pretty">{children}</p>
        {action ? <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium">{action}</div> : null}
      </div>
    </div>
  )
}
