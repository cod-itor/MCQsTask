import { z } from "zod"
import { createTranslator, type MessageKey, type TFunction } from "./i18n/translate"

// Server-side check of a practice set's content before saving.
// Kept intentionally loose so existing saved data always passes: only the fields
// the app needs to render a set are checked, extra fields are let through, and
// numbers where text is expected (e.g. {"q": 15}) are turned into text.

const text = z.union([z.string(), z.number()]).transform((value) => String(value))

const mcqItemSchema = z.object({ q: text, opts: z.array(z.unknown()), answer: z.number() }).passthrough()
const readingItemSchema = z.object({ content: text, questions: z.array(z.unknown()) }).passthrough()
const listeningItemSchema = z.object({ q: text }).passthrough()

export const contentSchemaByType = {
  mcq: z.array(mcqItemSchema),
  reading: z.array(readingItemSchema),
  listening: z.array(listeningItemSchema),
} as const

export type PracticeType = keyof typeof contentSchemaByType

const NOUN_KEYS: Record<string, MessageKey> = {
  mcq: "save.noun.mcq",
  reading: "save.noun.reading",
  listening: "save.noun.listening",
}
const FIELD_KEYS: Record<string, MessageKey> = {
  q: "save.field.q",
  opts: "save.field.opts",
  answer: "save.field.answer",
  content: "save.field.content",
  questions: "save.field.questions",
}

/** A specific, user-facing explanation of the first problem, e.g. "Question 3: missing or invalid options." */
export function describeContentError(type: string, error: z.ZodError, t: TFunction = createTranslator("en")): string {
  const issue = error.issues[0]
  const [index, field] = issue?.path ?? []
  if (typeof index !== "number") return t("save.notList")
  return t("save.itemInvalid", {
    item: t(NOUN_KEYS[type] ?? "save.noun.item"),
    n: index + 1,
    field: t((typeof field === "string" && FIELD_KEYS[field]) || "save.field.other"),
  })
}

export type ContentResult = { ok: true; data: unknown[] } | { ok: false; error: string }

/** Validates (and lightly normalizes) a set's content for its type. Unknown legacy types only need an array. */
export function parseContent(type: string, content: unknown, t?: TFunction): ContentResult {
  const schema = (contentSchemaByType as Record<string, z.ZodTypeAny>)[type] ?? z.array(z.unknown())
  const result = schema.safeParse(content)
  return result.success ? { ok: true, data: result.data as unknown[] } : { ok: false, error: describeContentError(type, result.error, t) }
}
