"use client"

import type React from "react"
import { RotateCw } from "lucide-react"
import { PageSkeleton } from "@/components/page-skeleton"
import { Button } from "@/components/ui/button"
import { useT } from "./i18n/client"
import { useSubjects } from "./subject-context"
import { useSetContent } from "./use-set-content"

export type SetKind = "mcq" | "reading" | "listening"

/**
 * Renders its page once the active set's content is loaded (sets arrive with metadata
 * only), with a skeleton meanwhile. Without an active set the page renders as before
 * and shows its own "choose a file" state.
 */
export function ActiveSetContentGate({ kind, children }: { kind: SetKind; children: React.ReactNode }) {
  const t = useT()
  const {
    activeSubjectId,
    activeMcqSetId,
    activeReadingSetId,
    activeListeningSetId,
    getMcqSet,
    getReadingSet,
    getListeningSet,
  } = useSubjects()
  const set =
    kind === "mcq"
      ? getMcqSet(activeSubjectId, activeMcqSetId)
      : kind === "reading"
        ? getReadingSet(activeSubjectId, activeReadingSetId)
        : getListeningSet(activeSubjectId, activeListeningSetId)
  const { loaded, error, retry } = useSetContent(set)

  if (loaded) return <>{children}</>

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 pt-24 md:pt-20">
        <div role="alert" className="w-full max-w-md rounded-2xl border bg-card p-6 text-center">
          <p className="font-medium text-pretty">{typeof error === "string" ? error : t("setContent.loadFailed")}</p>
          <Button className="mt-4 h-11 rounded-full px-6" onClick={retry}>
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        </div>
      </div>
    )
  }

  return <PageSkeleton label={t("setContent.loading")} />
}
