"use client"

import { Check, Languages } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useI18n } from "@/lib/i18n/client"
import { LOCALES, LOCALE_LABELS } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

/** Navbar: a globe-style button with a two-item menu (English / ខ្មែរ). */
export function LanguageMenu({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${t("language.switchTo")} (${LOCALE_LABELS[locale]})`}
          title={t("language.switchTo")}
          className={cn("size-11 rounded-full md:size-10", className)}
        >
          <Languages className="size-5 md:size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {LOCALES.map((l) => (
          <DropdownMenuItem
            key={l}
            lang={l}
            onSelect={() => l !== locale && setLocale(l)}
            className="justify-between"
          >
            {LOCALE_LABELS[l]}
            {l === locale ? <Check className="size-4" aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Mobile menu and settings: a segmented English | ខ្មែរ control. */
export function LanguageToggle({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n()
  return (
    <div
      role="radiogroup"
      aria-label={t("language.label")}
      className={cn("inline-flex w-full rounded-full border bg-muted/60 p-1", className)}
    >
      {LOCALES.map((l) => {
        const active = l === locale
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={active}
            lang={l}
            onClick={() => !active && setLocale(l)}
            className={cn(
              "h-9 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {LOCALE_LABELS[l]}
          </button>
        )
      })}
    </div>
  )
}
