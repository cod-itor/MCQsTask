// Stable question ids inside PracticeSet.content.
// Attempts and review items refer to questions by id, so every question must have
// one that stays the same across saves. Ids that exist are always kept; only a
// missing or duplicate id is replaced.

type Item = Record<string, unknown>

function newId(): string {
  return globalThis.crypto.randomUUID()
}

function withIds(items: unknown[]): unknown[] {
  const used = new Set<string>()
  return items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item
    const current = (item as Item).id
    if (typeof current === "string" && current.trim() !== "" && !used.has(current)) {
      used.add(current)
      return item
    }
    const id = newId()
    used.add(id)
    return { ...(item as Item), id }
  })
}

/** Content with an id on every question (and, for reading, every passage). */
export function ensureQuestionIds(type: string, content: unknown): unknown {
  if (!Array.isArray(content)) return content
  if (type !== "reading") return withIds(content)
  return withIds(content).map((passage) => {
    if (!passage || typeof passage !== "object") return passage
    const questions = (passage as Item).questions
    if (!Array.isArray(questions)) return passage
    return { ...(passage as Item), questions: withIds(questions) }
  })
}

/** An item's own id when it has one (a non-empty string), else a fresh one. Never borrowed by position. */
export function idOrNew(value: unknown): string {
  return typeof value === "string" && value.trim() !== "" ? value : newId()
}
