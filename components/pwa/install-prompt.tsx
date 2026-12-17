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
/** Pages where a prompt would get in the way. */
const HIDDEN_ON = ["/mcqs/exam", "/login", "/register", "/verify-email", "/offline"]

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

/**
 * A subtle "Install app" card. Chromium: uses the browser's install prompt.
 * iOS Safari (no install API): shows the "Add to Home Screen" steps.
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
  if (hidden || !ready || offline || blockedHere || (!deferred && !ios)) return null

  return (
    <aside
      aria-label={t("pwa.installTitle")}
      className="fixed inset-x-4 bottom-4 z-[55] mx-auto max-w-sm animate-in slide-in-from-bottom-2 fade-in rounded-2xl border bg-card p-4 text-card-foreground shadow-xl duration-300 motion-reduce:animate-none sm:right-4 sm:left-auto sm:mx-0 print:hidden"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("common.dismiss")}
        className="absolute top-2 right-2 inline-flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <div className="flex gap-3 pr-8">
        <LogoMark className="size-10" />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">{ios ? t("pwa.iosTitle") : t("pwa.installTitle")}</p>
          <p className="text-sm text-pretty text-muted-foreground">{t("pwa.installBody")}</p>
        </div>
      </div>

      {ios ? (
        showIosSteps ? (
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li>
              {rich(t("pwa.iosStep1"), {
                icon: <Share className="inline size-4 align-text-bottom" aria-label={t("pwa.share")} />,
              })}
            </li>
            <li>{t("pwa.iosStep2")}</li>
            <li>{t("pwa.iosStep3")}</li>
          </ol>
        ) : (
          <div className="mt-3 flex gap-2">
            <Button size="sm" className="h-10 flex-1" onClick={() => setShowIosSteps(true)}>
              {t("pwa.howToInstall")}
            </Button>
            <Button size="sm" variant="ghost" className="h-10" onClick={dismiss}>
              {t("pwa.notNow")}
            </Button>
          </div>
        )
      ) : (
        <div className="mt-3 flex gap-2">
          <Button size="sm" className="h-10 flex-1" onClick={install}>
            <Download aria-hidden="true" />
            {t("pwa.install")}
          </Button>
          <Button size="sm" variant="ghost" className="h-10" onClick={dismiss}>
            {t("pwa.notNow")}
          </Button>
        </div>
      )}
    </aside>
  )
}
