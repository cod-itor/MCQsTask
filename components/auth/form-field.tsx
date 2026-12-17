"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n/client"

interface FormFieldProps extends React.ComponentProps<typeof Input> {
  id: string
  label: string
  error?: string
  hint?: string
  icon?: React.ElementType
  /** Shown at the end of the label row, e.g. a "Forgot password?" link. */
  labelAction?: React.ReactNode
}

/** Label + input + inline error, wired up with aria-invalid and aria-describedby. */
export const FormField = React.forwardRef<HTMLInputElement, FormFieldProps>(function FormField(
  { id, label, error, hint, icon: Icon, labelAction, className, type, ...props },
  ref
) {
  const t = useT()
  const [showPassword, setShowPassword] = React.useState(false)
  const isPassword = type === "password"
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined

  return (
    <div className="space-y-2">
      {labelAction ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <Label htmlFor={id}>{label}</Label>
          {labelAction}
        </div>
      ) : (
        <Label htmlFor={id}>{label}</Label>
      )}
      <div className="relative">
        {Icon ? (
          <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        ) : null}
        <Input
          ref={ref}
          id={id}
          type={isPassword && showPassword ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn("h-11 text-base sm:text-sm", Icon && "pl-10", isPassword && "pr-11", className)}
          {...props}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        ) : null}
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  )
})
