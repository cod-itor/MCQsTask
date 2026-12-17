"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Download, Share, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LogoMark } from "@/components/brand/logo"
import { useT } from "@/lib/i18n/client"
import { rich } from "@/lib/i18n/rich"
import { useIsOffline } from "./offline-banner"

/** Chromium's install event (not in the DOM typings). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const DISMISSED_KEY = "fastimq:install-dismissed"
/** Wait a little before suggesting an install, so it never greets a first-time visitor. */
const SHOW_DELAY_MS = 20_000
/** Pages where a prompt would get in the way: sign-in, the editors, every study screen, offline. */
const HIDDEN_ON = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/offline",
  "/mcqs/input",
  "/mcqs/reading-input",
  "/mcqs/listening-input",
  "/mcqs/practice",
  "/mcqs/reading-practice",
  "/mcqs/listening-practice",
  "/mcqs/exam",
  "/mcqs/results",
]
/** Bars pinned to the bottom of the screen that the banner must sit above. */
const BOTTOM_BARS = ".sticky.bottom-0, .fixed.bottom-0, .editor-bottom-bar, [data-bottom-bar]"

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosSafari() {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
}

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1"
  } catch {
    return false
  }
}

/** True while any dialog, sheet or bottom sheet is open. */
const overlayOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"], [data-slot="sheet-content"]') !== null

/** How far up the banner must sit to clear the bars pinned to the bottom (px). */
function bottomBarsHeight() {
  let height = 0
  const vh = window.innerHeight
  document.querySelectorAll<HTMLElement>(BOTTOM_BARS).forEach((el) => {
    if (el.closest("[data-install-prompt]")) return
    const r = el.getBoundingClientRect()
    if (r.height === 0 || r.height > vh * 0.4 || r.bottom < vh - 1 || r.top >= vh) return
    height = Math.max(height, vh - r.top)
  })
  return Math.round(height)
}

/**
 * A small "Install app" banner. Chromium: uses the browser's install prompt.
 * iOS Safari (no install API): shows the "Add to Home Screen" steps.
 * Never covers controls: hidden on the editors, study screens and while a dialog or
 * sheet is open; elsewhere it sits above any bottom bar and the safe area.
 * Dismissing it hides it for good on this browser.
 */
export function InstallPrompt() {
  const t = useT()
  const pathname = usePathname()
  const offline = useIsOffline()
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState(true)
  const [showIosSteps, setShowIosSteps] = useState(false)
  const [covered, setCovered] = useState(false)
  const [lift, setLift] = useState(0)

  useEffect(() => {
    if (isStandalone() || wasDismissed()) return
    setHidden(false)

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setHidden(true)
      setDeferred(null)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    setIos(isIosSafari())
    const timer = window.setTimeout(() => setReady(true), SHOW_DELAY_MS)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
      window.clearTimeout(timer)
    }
  }, [])

  // Watch for dialogs and sheets opening, and for bottom bars to sit above.
  useEffect(() => {
    if (hidden || !ready) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        setCovered(overlayOpen())
        setLift(bottomBarsHeight())
      })
    }
    measure()
    const observer = new MutationObserver(measure)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-state"] })
    window.addEventListener("resize", measure)
    window.addEventListener("scroll", measure, { passive: true, capture: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener("resize", measure)
      window.removeEventListener("scroll", measure, { capture: true })
    }
  }, [hidden, ready, pathname])

  const dismiss = () => {
    setHidden(true)
    try {
      localStorage.setItem(DISMISSED_KEY, "1")
    } catch {
      // Blocked storage: hidden for this visit only.
    }
  }

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice.catch(() => ({ outcome: "dismissed" as const }))
    setDeferred(null)
    if (outcome === "accepted") setHidden(true)
    else dismiss()
  }

  const blockedHere = HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (hidden || !ready || offline || blockedHere || covered || (!deferred && !ios)) return null

  return (
    <aside
      data-install-prompt
      aria-label={t("pwa.installTitle")}
      style={{ bottom: `calc(${lift}px + max(0.75rem, env(safe-area-inset-bottom)))` }}
      className="fixed inset-x-3 z-[55] mx-auto max-w-sm animate-in slide-in-from-bottom-2 fade-in rounded-xl border bg-card px-3 py-2 text-card-foreground shadow-lg duration-300 motion-reduce:animate-none sm:right-4 sm:left-auto sm:mx-0 print:hidden"
    >
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-7 shrink-0" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{ios ? t("pwa.iosTitle") : t("pwa.installTitle")}</p>
        {ios ? (
          showIosSteps ? null : (
            <Button size="sm" className="h-9 shrink-0" onClick={() => setShowIosSteps(true)}>
              {t("pwa.howToInstall")}
            </Button>
          )
        ) : (
          <Button size="sm" className="h-9 shrink-0" onClick={install}>
            <Download aria-hidden="true" />
            {t("pwa.install")}
          </Button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("common.dismiss")}
          title={t("pwa.notNow")}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      {ios && showIosSteps ? (
        <ol className="mt-2 mb-1 list-decimal space-y-1 pl-9 text-sm">
          <li>
            {rich(t("pwa.iosStep1"), {
              icon: <Share className="inline size-4 align-text-bottom" aria-label={t("pwa.share")} />,
            })}
          </li>
          <li>{t("pwa.iosStep2")}</li>
          <li>{t("pwa.iosStep3")}</li>
        </ol>
      ) : null}
    </aside>
  )
}
