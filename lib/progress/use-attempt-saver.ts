"use client"

import { useCallback } from "react"
import { toast } from "sonner"
import { recordAttempt, type AttemptInput } from "@/lib/actions/attempts"
import { useT } from "@/lib/i18n/client"

/**
 * Saves a finished session to Progress in the background. It never blocks or
 * breaks studying: a failure only shows a quiet toast.
 */
export function useAttemptSaver() {
  const t = useT()
  return useCallback(
    (input: AttemptInput) => {
      if (input.total <= 0) return
      // Offline (e.g. practising from the offline copy): skip quietly.
      if (typeof navigator !== "undefined" && navigator.onLine === false) return
      const warn = () => toast(t("progress.saveFailed"), { duration: 3000 })
      try {
        recordAttempt(input)
          .then((result) => {
            if (!result?.ok) warn()
          })
          .catch(warn)
      } catch {
        warn()
      }
    },
    [t]
  )
}
