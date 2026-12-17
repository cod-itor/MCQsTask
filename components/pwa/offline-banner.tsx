"use client"

import { useEffect, useRef, useSyncExternalStore } from "react"
import { WifiOff } from "lucide-react"
import { toast } from "sonner"
import { useT } from "@/lib/i18n/client"

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

/** True when the browser reports no connection (false on the server). */
export function useIsOffline() {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false
  )
}

/** Small pill at the bottom while offline; a toast when the connection comes back. */
export function OfflineBanner() {
  const t = useT()
  const offline = useIsOffline()
  const wasOffline = useRef(false)

  useEffect(() => {
    if (offline) {
      wasOffline.current = true
    } else if (wasOffline.current) {
      wasOffline.current = false
      toast.success(t("offline.backOnline"), { id: "online" })
    }
  }, [offline, t])

  if (!offline) return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4 print:hidden"
    >
      <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border bg-foreground px-4 py-2 text-sm font-medium text-background shadow-lg">
        <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0">{t("offline.banner")}</span>
      </div>
    </div>
  )
}
