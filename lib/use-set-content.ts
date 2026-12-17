"use client"

import { useCallback, useEffect, useState } from "react"
import { useSubjects } from "./subject-context"
import { isSetContentLoaded, type AnySet } from "./set-meta"
import { OfflineError } from "./offline/require-online"

export interface SetContentState {
  /** The set's content is in the context (also true when there is no set). */
  loaded: boolean
  loading: boolean
  /** Loading failed: a user-facing message when there is one (offline), else true. */
  error: string | true | null
  retry: () => void
}

/**
 * Loads a set's content on demand (sets arrive with metadata only) and reports the
 * progress. Pass null when there's no set: it then counts as loaded.
 */
export function useSetContent(set: AnySet | null): SetContentState {
  const { ensureSetContent, loadingSetIds } = useSubjects()
  const [error, setError] = useState<{ setId: string; value: string | true } | null>(null)
  const setId = set?.id ?? null
  const loaded = !set || isSetContentLoaded(set)
  const loading = setId !== null && loadingSetIds.has(setId)
  const currentError = error && error.setId === setId ? error.value : null

  useEffect(() => {
    if (!setId || loaded || loading || currentError) return
    ensureSetContent(setId).catch((err: unknown) => {
      console.error("Loading the file failed:", err)
      setError({ setId, value: err instanceof OfflineError ? err.message : true })
    })
    // ensureSetContent changes with the data; the flags above decide when to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, loaded, loading, currentError])

  const retry = useCallback(() => setError(null), [])

  return { loaded, loading: !loaded && !currentError, error: currentError, retry }
}
