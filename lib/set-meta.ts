import type { ListeningSet, MCQSet, ReadingSet } from "./types"

export type AnySet = MCQSet | ReadingSet | ListeningSet

/** The set's items (questions, passages or words). Empty until its content is loaded. */
export function getSetItems(set: AnySet): unknown[] {
  if ("mcqs" in set) return set.mcqs
  if ("passages" in set) return set.passages
  return set.questions
}

/** False while the set's content hasn't been loaded yet (only its metadata is known). */
export function isSetContentLoaded(set: AnySet): boolean {
  return set.contentLoaded !== false
}

/** Number of items: the loaded content when there is one, else the server's count. */
export function getSetCount(set: AnySet): number {
  return isSetContentLoaded(set) ? getSetItems(set).length : (set.count ?? 0)
}

/** When the set was last changed (epoch ms), falling back to when it was created. */
export function getSetEditedAt(set: AnySet): number {
  return set.updatedAt ?? set.createdAt
}
