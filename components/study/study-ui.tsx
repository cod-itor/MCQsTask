"use client"

/**
 * Shared layout pieces for the study screens (practice, exam, reading, flashcards):
 * a full-screen focus shell with a compact top bar, a scrolling body and a bottom
 * action bar in the thumb zone; answer option cards; expandable explanation cards.
 */
import { useEffect, useRef, type ReactNode, type TouchEvent } from "react"
import { ArrowLeft, Check, ChevronDown, MoreHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SafeHtml } from "@/components/safe-html"
import { useT } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"

// ---------------------------------------------------------------------------
// Focus mode: hides the app navbar while a study screen is open.
// ---------------------------------------------------------------------------

let focusUsers = 0

/** Hides the app navbar (all screen sizes) while the calling screen is mounted. */
export function useFocusMode() {
  useEffect(() => {
    focusUsers += 1
    document.body.classList.add("exam-mode")
    document.documentElement.classList.add("exam-mode")
    window.scrollTo(0, 0)
    return () => {
      focusUsers -= 1
      if (focusUsers === 0) {
        document.body.classList.remove("exam-mode")
        document.documentElement.classList.remove("exam-mode")
      }
    }
  }, [])
}

// ---------------------------------------------------------------------------
// Screen shell
// ---------------------------------------------------------------------------

/** Full-screen study layout: fixed top bar, scrolling body, optional bottom bar. */
export function StudyScreen({
  topBar,
  bottomBar,
  children,
  className,
  bodyRef,
}: {
  topBar: ReactNode
  bottomBar?: ReactNode
  children: ReactNode
  className?: string
  bodyRef?: React.Ref<HTMLDivElement>
}) {
  useFocusMode()
  return (
    <div className={cn("fixed inset-0 z-40 flex flex-col bg-background text-foreground", className)}>
      {topBar}
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
      {bottomBar}
    </div>
  )
}

export interface StudyProgress {
  /** 0..1 */
  value: number
  /** Short counter such as "7 / 30". */
  label: string
  /** Accessible description of the progress. */
  ariaLabel?: string
}

/** Compact top bar: back, title, optional extras (timer), ⋯ menu, thin progress bar. */
export function StudyTopBar({
  onBack,
  backLabel,
  backIcon = "back",
  title,
  subtitle,
  progress,
  extra,
  menu,
  menuLabel,
}: {
  onBack: () => void
  backLabel?: string
  backIcon?: "back" | "close"
  title: ReactNode
  subtitle?: ReactNode
  progress?: StudyProgress
  /** Shown before the menu (e.g. the exam timer). */
  extra?: ReactNode
  /** Dropdown menu items (DropdownMenuItem etc.). */
  menu?: ReactNode
  menuLabel?: string
}) {
  const t = useT()
  const BackIcon = backIcon === "close" ? X : ArrowLeft
  return (
    // data-toast-anchor: toasts appear below this bar (never over the timer or progress).
    <header data-toast-anchor className="shrink-0 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-1.5 px-2 sm:gap-2 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          onClick={onBack}
          aria-label={backLabel ?? t("common.back")}
        >
          <BackIcon className="size-5" aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold sm:text-base">{title}</p>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {progress && (
          <span
            className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold tabular-nums text-secondary-foreground sm:text-sm"
            aria-live="polite"
          >
            {progress.label}
          </span>
        )}
        {extra}
        {menu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-10 shrink-0 rounded-full"
                aria-label={menuLabel ?? t("study.moreActions")}
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {menu}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {progress && (
        <div
          className="h-1 w-full bg-secondary"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.value * 100)}
          aria-label={progress.ariaLabel}
        >
          <div
            className="h-full bg-primary transition-[width] duration-300 ease-out"
            style={{ width: `${Math.min(100, Math.max(0, progress.value * 100))}%` }}
          />
        </div>
      )}
    </header>
  )
}

/**
 * Body layout: one centred reading column, plus a side panel on large screens.
 * The bottom bar sits at the end of the main column and sticks to the bottom of
 * the screen (thumb zone), with room for the phone's home indicator.
 */
export function StudyBody({
  children,
  aside,
  bottomBar,
  wide = false,
}: {
  children: ReactNode
  aside?: ReactNode
  bottomBar?: ReactNode
  /** Wider main column (results lists, reading). */
  wide?: boolean
}) {
  return (
    <div
      className={cn(
        "mx-auto grid min-h-full w-full gap-8 px-4 sm:px-6",
        aside ? "max-w-5xl lg:grid-cols-[minmax(0,1fr)_17rem]" : wide ? "max-w-4xl" : "max-w-2xl"
      )}
    >
      <div className="flex min-w-0 flex-col">
        <div className="flex-1 py-5 md:py-8">{children}</div>
        {bottomBar}
      </div>
      {aside && (
        <aside className="hidden py-8 lg:block">
          <div className="sticky top-8 space-y-4">{aside}</div>
        </aside>
      )}
    </div>
  )
}

/** Sticky action bar at the bottom of the main column. */
export function StudyBottomBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/85 sm:-mx-6 sm:px-6 md:mx-0 md:mb-4 md:rounded-2xl md:border md:px-3 md:pb-3 md:shadow-sm",
        className
      )}
    >
      <div className="flex items-center gap-2 sm:gap-3">{children}</div>
    </div>
  )
}

/** Side panel card (desktop). */
export function SideCard({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-4">
      {title && <h2 className="mb-3 text-sm font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

/** Small stat row used in side panels and summaries. */
export function StatRow({ label, value, tone }: { label: ReactNode; value: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-semibold tabular-nums",
          tone === "good" && "text-emerald-600 dark:text-emerald-400",
          tone === "bad" && "text-red-600 dark:text-red-400"
        )}
      >
        {value}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Question + answer options
// ---------------------------------------------------------------------------

/** Big, readable question text. */
export function QuestionText({ html, className }: { html: string; className?: string }) {
  return (
    <SafeHtml
      as="div"
      html={html}
      className={cn(
        "text-lg font-semibold break-words whitespace-pre-wrap text-foreground sm:text-xl",
        className
      )}
    />
  )
}

export type OptionState = "idle" | "selected" | "correct" | "wrong" | "dim" | "missed"

/** One answer option: full-width tap card (≥ 56 px) with an A–D badge. */
export function OptionCard({
  letter,
  html,
  state,
  disabled,
  onClick,
  srStatus,
}: {
  letter: string
  html: string
  state: OptionState
  disabled?: boolean
  onClick?: () => void
  /** Screen-reader text for the result state ("Correct answer", "Your answer, incorrect"). */
  srStatus?: string
}) {
  const showCheck = state === "correct" || state === "missed"
  return (
    <button
      type="button"
      data-option={letter}
      disabled={disabled}
      aria-pressed={state === "selected" || undefined}
      onClick={onClick}
      className={cn(
        "group flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition-[background-color,border-color,opacity,transform] duration-150 sm:px-4 sm:py-3",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-default",
        "motion-safe:active:scale-[0.99]",
        state === "idle" && "border-border bg-card hover:border-primary/40 hover:bg-accent/60",
        state === "selected" && "border-primary bg-primary/5 dark:bg-primary/15",
        state === "correct" && "study-pop border-emerald-500 bg-emerald-500/10",
        state === "missed" && "border-emerald-500/60 border-dashed bg-emerald-500/5",
        state === "wrong" && "study-shake border-red-500 bg-red-500/10",
        state === "dim" && "border-border bg-card opacity-60"
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition-colors",
          state === "idle" && "bg-secondary text-secondary-foreground",
          state === "dim" && "bg-secondary text-muted-foreground",
          state === "selected" && "bg-primary text-primary-foreground",
          showCheck && "bg-emerald-600 text-white",
          state === "wrong" && "bg-red-600 text-white"
        )}
        aria-hidden="true"
      >
        {showCheck ? <Check className="size-5" /> : state === "wrong" ? <X className="size-5" /> : letter}
      </span>
      <span className="sr-only">{letter}.</span>
      <SafeHtml
        html={html}
        className="min-w-0 flex-1 text-base break-words whitespace-pre-wrap text-foreground"
      />
      {srStatus && <span className="sr-only">{srStatus}</span>}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Feedback after checking
// ---------------------------------------------------------------------------

/** Correct / incorrect banner shown once an answer is checked. */
export function ResultBanner({
  correct,
  title,
  children,
}: {
  correct: boolean
  title: ReactNode
  children?: ReactNode
}) {
  const Icon = correct ? Check : X
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-3.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1",
        correct
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100"
          : "border-red-500/30 bg-red-500/10 text-red-900 dark:text-red-100"
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full text-white",
          correct ? "bg-emerald-600" : "bg-red-600"
        )}
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 break-words opacity-90">{children}</div>}
      </div>
    </div>
  )
}

/** Expandable card (native <details>): closed by default unless `defaultOpen`. */
export function ExpandCard({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: ReactNode
  icon?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <details open={defaultOpen} className="group/expand rounded-2xl border bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold select-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        {icon}
        <span className="flex-1">{title}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open/expand:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t px-4 py-3 text-sm">{children}</div>
    </details>
  )
}

/** Study tips (easy tip, key words, memory aid), shared by every practice mode. */
export function StudyTips({ easy, keywords, memory }: { easy?: string; keywords?: string; memory?: string }) {
  const t = useT()
  const rows = [
    { key: "easy", html: easy, label: t("practice.tipEasy"), emoji: "🟢", tone: "text-emerald-700 dark:text-emerald-400" },
    { key: "keywords", html: keywords, label: t("practice.tipKeywords"), emoji: "🔑", tone: "text-amber-700 dark:text-amber-400" },
    { key: "memory", html: memory, label: t("practice.tipMemory"), emoji: "🧠", tone: "text-blue-700 dark:text-blue-400" },
  ].filter((r) => r.html)
  if (rows.length === 0) return null
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.key} className="space-y-1">
          <p className={cn("flex items-center gap-1.5 text-xs font-bold", r.tone)}>
            <span aria-hidden="true">{r.emoji}</span> {r.label}
          </p>
          <SafeHtml as="div" html={r.html!} className="break-words whitespace-pre-wrap text-foreground/90" />
        </div>
      ))}
    </div>
  )
}

export const hasStudyTips = (q: { easy?: string; keywords?: string; memory?: string } | undefined) =>
  !!(q && (q.easy || q.keywords || q.memory))

// ---------------------------------------------------------------------------
// Segmented control
// ---------------------------------------------------------------------------

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
  size?: "sm" | "md"
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full rounded-xl bg-secondary p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-10 flex-1 rounded-lg px-1.5 py-1 font-medium transition-colors",
            size === "sm" ? "text-xs" : "text-sm",
            " focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            value === o.value
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Swipe + keyboard helpers
// ---------------------------------------------------------------------------

/**
 * Horizontal swipe on touch screens. Returns touch handlers for the swipe area.
 * Ignores mostly-vertical moves (scrolling) and swipes that start on form fields.
 */
export function useSwipe({ onLeft, onRight, threshold = 60 }: { onLeft?: () => void; onRight?: () => void; threshold?: number }) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      const target = e.target as HTMLElement
      if (e.touches.length !== 1 || target.closest("input,textarea,select,[contenteditable=true],[data-no-swipe]")) {
        start.current = null
        return
      }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const touch = e.changedTouches[0]
      const dx = touch.clientX - s.x
      const dy = touch.clientY - s.y
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx < 0) onLeft?.()
      else onRight?.()
    },
  }
}

/** True when a key press is aimed at a form field (keyboard shortcuts should ignore it). */
export const isTypingTarget = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null
  return !!el?.closest?.("input,textarea,select,[contenteditable=true],[role=dialog],[role=menu],[role=listbox]")
}

/** Keyboard shortcut hint row for desktop side panels. */
export function KeyHint({ keys, label }: { keys: string[]; label: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-xs text-muted-foreground">
      <span>{label}</span>
      <span className="flex gap-1">
        {keys.map((k) => (
          <kbd key={k} className="rounded-md border bg-secondary px-1.5 py-0.5 font-sans text-[11px] font-semibold text-secondary-foreground">
            {k}
          </kbd>
        ))}
      </span>
    </div>
  )
}
