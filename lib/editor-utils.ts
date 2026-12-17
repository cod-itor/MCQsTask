import { useEffect } from "react"
import { createTranslator, type TFunction } from "./i18n/translate"

/**
 * Vercel Functions reject request bodies over 4.5 MB, so saves are capped a little
 * below that to leave room for the request's own overhead.
 */
export const MAX_SAVE_BYTES = 4_300_000

/**
 * Returns a user-facing error when `data` is too large to save, otherwise null.
 * `hint` defaults to the translated "Remove some items…" sentence; pass the caller's `t` from useT().
 */
export function getPayloadSizeError(
  data: unknown,
  hint?: string,
  t: TFunction = createTranslator("en")
): string | null {
  const size = new Blob([JSON.stringify(data)]).size
  if (size <= MAX_SAVE_BYTES) return null
  const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1)
  return t("editorShared.payloadTooLarge", {
    size: mb(size),
    limit: mb(MAX_SAVE_BYTES),
    hint: hint ?? t("editorShared.payloadHint"),
  })
}

/** Joins error lines for a toast, showing at most `max` of them. */
export function formatErrorList(lines: string[], max = 3, t: TFunction = createTranslator("en")): string {
  if (lines.length <= max) return lines.join("\n")
  return [...lines.slice(0, max), t("editorShared.moreErrors", { count: lines.length - max })].join("\n")
}

/** Toast options that keep the line breaks of a multi-line description. */
export const multilineToast = { classNames: { description: "whitespace-pre-line" } }

/** Asks the browser to confirm before closing or reloading the tab while `active`. */
export function useUnsavedChangesWarning(active: boolean) {
  useEffect(() => {
    if (!active) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [active])
}

/**
 * True when two lists hold the same items. Unchanged items keep their object
 * identity while editing, so only edited items are serialized and compared.
 * This keeps the unsaved-changes check cheap even for sets with large images.
 */
export function areListsEqual<T>(a: T[], b: T[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i] && !sameValue(a[i], b[i])) return false
  }
  return true
}

/**
 * Deep equality for plain JSON data. Key order doesn't matter: the database (jsonb)
 * hands objects back with their keys reordered, and a saved copy must still count as
 * equal to what was edited. Missing and undefined keys count as the same.
 */
function sameValue(x: unknown, y: unknown): boolean {
  if (x === y) return true
  if (typeof x !== "object" || typeof y !== "object" || x === null || y === null) return false
  if (Array.isArray(x) !== Array.isArray(y)) return false
  if (Array.isArray(x)) {
    const ya = y as unknown[]
    return x.length === ya.length && x.every((v, i) => sameValue(v, ya[i]))
  }
  const xo = x as Record<string, unknown>
  const yo = y as Record<string, unknown>
  const keys = new Set([...Object.keys(xo), ...Object.keys(yo)])
  for (const k of keys) if (!sameValue(xo[k], yo[k])) return false
  return true
}
