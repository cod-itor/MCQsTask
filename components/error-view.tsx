"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { RotateCw, WifiOff } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n/client"

/** Shared screen for route errors: explains what happened and offers a retry. */
export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT()
  const router = useRouter()
  const [isRetrying, startRetry] = useTransition()
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    console.error(error)
    setOffline(typeof navigator !== "undefined" && navigator.onLine === false)
  }, [error])

  const retry = () => {
    startRetry(() => {
      // Re-fetch server data, then re-render the part of the page that failed.
      router.refresh()
      reset()
    })
  }

  return (
    <AuthShell
      title={offline ? t("errors.offlineTitle") : t("errors.title")}
      description={offline ? t("errors.offlineDescription") : t("errors.description")}
      footer={
        error.digest ? <span className="text-xs">{t("errors.reference", { digest: error.digest })}</span> : undefined
      }
      homeLabel={t("nav.brandHome")}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          size="lg"
          className="h-11 flex-1"
          onClick={retry}
          pending={isRetrying}
          pendingText={t("errors.retrying")}
        >
          {offline ? <WifiOff aria-hidden="true" /> : <RotateCw aria-hidden="true" />}
          {t("common.retry")}
        </Button>
        <Button asChild size="lg" variant="outline" className="h-11 flex-1">
          <Link href="/home">{t("errors.goHome")}</Link>
        </Button>
      </div>
    </AuthShell>
  )
}
