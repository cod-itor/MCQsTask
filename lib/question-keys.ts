/**
 * Older sets were saved from pasted JSON as-is, so some questions have no id and
 * some share an id. An id can only identify a question when it is non-empty and
 * appears once; everything else must be matched by position.
 */

/** The ids that identify exactly one item (non-empty and not repeated). */
export function uniqueIds(items: readonly unknown[]): Set<string> {
  const seen = new Map<string, number>()
  for (const item of items) {
    const id = (item as { id?: unknown } | null)?.id
    if (typeof id === "string" && id.trim() !== "") seen.set(id, (seen.get(id) ?? 0) + 1)
  }
  return new Set([...seen].filter(([, count]) => count === 1).map(([id]) => id))
}

/** True when every item has its own non-empty id. */
export function hasUniqueIds(items: readonly unknown[]): boolean {
  return uniqueIds(items).size === items.length
}

/** Keeps only per-question results whose id identifies one question of the set. */
export function resultsWithUniqueIds<T extends { questionId: unknown }>(
  results: readonly T[],
  items: readonly unknown[]
): (T & { questionId: string })[] {
  const ids = uniqueIds(items)
  return results.filter((r): r is T & { questionId: string } => typeof r.questionId === "string" && ids.has(r.questionId))
}
