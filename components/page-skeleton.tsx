"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { useT } from "@/lib/i18n/client"

/**
 * Placeholder shown while a page or a file's content is loading: the rough shape of
 * a page (title, a few cards) so a click gets instant feedback.
 */
export function PageSkeleton({ label }: { label?: string }) {
  const t = useT()
  return (
    <div className="min-h-screen pt-24 md:pt-20" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label ?? t("common.loading")}</span>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-10" aria-hidden="true">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-3 h-9 w-2/3 max-w-sm" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="hidden h-40 rounded-2xl sm:block" />
          <Skeleton className="hidden h-40 rounded-2xl sm:block" />
        </div>
      </div>
    </div>
  )
}
