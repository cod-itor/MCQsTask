"use client"

import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { useT } from "@/lib/i18n/client"
import { InstallPrompt } from "./install-prompt"
import { OfflineBanner } from "./offline-banner"

/**
 * App-wide PWA pieces, mounted once in the root layout:
 * - registers the service worker (production builds only)
 * - "New version available – Reload" when an update is waiting
 * - the install prompt and the offline banner
 */
export function PwaClient() {
  const t = useT()
  // The latest translator: the toast is created later than the first render, which
  // may still be in English before the language cookie is read after hydration.
  const tRef = useRef(t)
  useEffect(() => {
    tRef.current = t
  }, [t])

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return

    let reloading = false
    const onControllerChange = () => {
      if (reloading) return
      reloading = true
      window.location.reload()
    }

    const offerUpdate = (worker: ServiceWorker) => {
      const t = tRef.current
      toast(t("pwa.updateAvailable"), {
        id: "sw-update",
        duration: Infinity,
        action: {
          label: t("pwa.updateReload"),
          onClick: () => {
            navigator.serviceWorker.addEventListener("controllerchange", onControllerChange)
            worker.postMessage({ type: "SKIP_WAITING" })
          },
        },
      })
    }

    let registration: ServiceWorkerRegistration | null = null
    const onVisible = () => {
      if (document.visibilityState === "visible") registration?.update().catch(() => undefined)
    }

    const register = async () => {
      try {
        const version = process.env.NEXT_PUBLIC_APP_VERSION || "dev"
        const reg = await navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(version)}`, {
          scope: "/",
          updateViaCache: "none",
        })
        registration = reg
        // Only offer an update when this page is already controlled (not on first install).
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting)
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing
          if (!installing) return
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              offerUpdate(installing)
            }
          })
        })
        document.addEventListener("visibilitychange", onVisible)
      } catch {
        // No service worker (private mode, blocked): the app works as a normal site.
      }
    }

    if (document.readyState === "complete") void register()
    else window.addEventListener("load", register, { once: true })

    return () => {
      window.removeEventListener("load", register)
      document.removeEventListener("visibilitychange", onVisible)
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange)
    }
  }, [])

  return (
    <>
      <OfflineBanner />
      <InstallPrompt />
    </>
  )
}
