"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { BarChart3, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getDueReviewCount } from "@/lib/actions/review"
import { useT } from "@/lib/i18n/client"

/** Dashboard strip: due review count badge, plus links to Review and Progress. */
export function ReviewDueBanner() {
  const t = useT()
  const [due, setDue] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    getDueReviewCount()
      .then((count) => {
        if (!cancelled) setDue(count)
      })
      .catch(() => {
        // Offline or signed out: just hide the badge.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <Button asChild variant={due ? "default" : "outline"} className="h-10 rounded-full px-4">
        <Link href="/review">
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("review.navLabel")}
          {due ? (
            <span className="ml-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-bold text-foreground tabular-nums" aria-label={t("review.dueAria", { count: due })}>
              {due > 99 ? "99+" : due}
            </span>
          ) : null}
        </Link>
      </Button>
      <Button asChild variant="outline" className="h-10 rounded-full px-4">
        <Link href="/progress">
          <BarChart3 className="size-4" aria-hidden="true" />
          {t("nav.progress")}
        </Link>
      </Button>
    </div>
  )
}
