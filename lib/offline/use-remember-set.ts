"use client"

import { useEffect } from "react"
import { useSubjects } from "@/lib/subject-context"
import { saveOfflineSet, type OfflineSetKind } from "./store"
import { isSetContentLoaded } from "../set-meta"

/**
 * Keeps an offline copy of the set open on a practice page, so it can still be
 * practised without a connection (see app/offline). Refreshed when the set changes.
 */
export function useRememberOfflineSet(kind: OfflineSetKind) {
  const {
    subjects,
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
  const items: unknown[] | undefined = set
    ? "mcqs" in set
      ? set.mcqs
      : "passages" in set
        ? set.passages
        : set.questions
    : undefined
  const subjectName = subjects.find((s) => s.id === activeSubjectId)?.name ?? ""

  useEffect(() => {
    // Only a loaded set (sets arrive with metadata only until they're opened).
    if (!set || !isSetContentLoaded(set) || !items || items.length === 0) return
    // After the page has painted: never compete with the practice screen.
    const timer = window.setTimeout(() => {
      void saveOfflineSet({
        id: set.id,
        kind,
        subjectId: set.subjectId,
        subjectName,
        name: set.name,
        items,
        openedAt: Date.now(),
      })
    }, 1000)
    return () => window.clearTimeout(timer)
    // Saved again when the set's content or name changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, set?.id, set?.name, set?.contentLoaded, items, subjectName])
}
