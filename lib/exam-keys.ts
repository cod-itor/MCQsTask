/**
 * Maps a key press to an answer letter index (A = 0), or null.
 * Only plain single letters count: named keys like "ArrowDown", "Control" or
 * "Backspace", and shortcuts like Cmd+C, must never pick an answer.
 */
export function getAnswerIndexForKey(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">
): number | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  if (!/^[a-z]$/i.test(e.key)) return null
  return e.key.toUpperCase().charCodeAt(0) - 65
}
