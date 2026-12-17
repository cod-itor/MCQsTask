import type React from "react"
import Link from "next/link"
import { Logo } from "@/components/brand/logo"

interface AuthShellProps {
  title: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
  /** Shown under the card, e.g. "Don't have an account? Create one". */
  footer?: React.ReactNode
  /** Accessible name of the logo link (translated by the caller). */
  homeLabel?: string
}

/**
 * Shared frame for sign-in, sign-up, email confirmation and error screens.
 * The background glow is a single static gradient (no blur filters), and the
 * entrance is a short transform-only CSS animation, so the content is in the
 * server HTML and paints immediately.
 */
export function AuthShell({ title, description, children, footer, homeLabel = "fastiMQ" }: AuthShellProps) {
  return (
    <div className="relative isolate flex min-h-screen min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-background px-4 py-10 sm:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(70% 55% at 50% 0%, color-mix(in oklab, var(--brand-from) 20%, transparent), transparent 70%), radial-gradient(45% 40% at 100% 100%, color-mix(in oklab, var(--brand-to) 12%, transparent), transparent 70%)",
        }}
      />
      {/* Slide only (no fade): content stays visible from the first paint. */}
      <div className="w-full max-w-md animate-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
        <Link
          href="/home"
          aria-label={homeLabel}
          className="mx-auto mb-8 flex w-fit rounded-lg p-1 text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Logo markClassName="size-9" />
        </Link>
        <div className="rounded-2xl border bg-card p-6 shadow-xl shadow-slate-900/5 sm:p-8 dark:shadow-black/30">
          <div className="mb-6 space-y-1.5 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
            {description ? (
              <p className="text-sm text-pretty text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {children}
        </div>
        {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
      </div>
    </div>
  )
}
