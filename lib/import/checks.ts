// Plain-language checks on a whole imported document, shown above the preview:
// missing or repeated numbers, a count promised by the title or file name, answer
// bias, and missing explanations. Pure functions; the UI translates the codes.

import type { DraftNote, ImportKind, McqDraft, ListeningDraft, ReadingDraft, SkippedItem } from "./types"
import { draftKey, numberingReport, formatRanges } from "./index"
import type { ExtractNote } from "./extract"
import { khmerTextReport, looksLikeLegacyKhmerText } from "./khmer"

export type CheckCode =
  | "gaps" // numbers missing: {ranges}
  | "repeatedNumbers" // the same number on different questions: {numbers}, {count}
  | "exactRepeats" // identical items: {count}
  | "expectedCount" // the title or file name promises {expected}, {found} found; {where}: "title" | "fileName"
  | "answerBias" // {percent}% of answers are {letter}
  | "noExplanations" // none of the MCQs has an explanation
  | "emptyPages" // {count} PDF pages had no text
  | "missingAnswers" // {count} questions have no answer marked
  | "multipleAnswers" // {count} questions list more than one correct answer
  | "notMcq" // {count} items aren't multiple choice and were skipped: {numbers}
  | "needsPicture" // {count} questions mention a figure or table: {numbers}
  | "sharedStem" // {count} questions share a case description (added to each)
  | "keepOrder" // {count} questions have "All of the above"-type options (kept in place when mixed)
  | "trueFalse" // {count} True/False questions became two options
  | "brokenKhmer" // the Khmer text looks damaged (PDF text layer)
  | "legacyKhmerText" // the text looks like a legacy Khmer font read as Latin
  | "legacyKhmerPart" // part of the file uses a legacy Khmer font {font}
  | "twoColumns" // {count} PDF pages read as two columns
  | "uncertainColumns" // {count} PDF pages may have two columns
  | "rotatedPages" // {count} PDF pages had rotated text
  | "encodingFallback" // read as Windows-1252
  | "headerGuessed" // spreadsheet columns assumed
  | "sheets" // {count} sheets read

export interface DocumentCheck {
  code: CheckCode
  tone: "warn" | "info"
  params: Record<string, string | number>
}

export interface CheckSource {
  /** The file's name, when the text came from a file. */
  name?: string
  text: string
  /** PDF pages without text (scanned pages). */
  emptyPages?: number
  /** How the file was read (columns, encoding, guessed headers…). */
  notes?: readonly ExtractNote[]
}

/** Below this many answered questions the answer spread says nothing. */
const BIAS_MIN_QUESTIONS = 10
const BIAS_SHARE = 0.6

/** "324 MCQs", "180 questions", "Course_Notes_324_MCQs" → 324. */
export function countInTitle(s: string): number | null {
  const m = s.match(/(?:^|[^\d])(\d{2,4})[\s_\-–]*(?:mcqs?|multiple[\s_-]*choice|questions?|qs|items|សំណួរ)(?![a-z])/i)
  return m ? Number(m[1]) : null
}

function numberOf(kind: ImportKind, item: unknown): (number | undefined)[] {
  if (kind === "reading") return (item as ReadingDraft).questions.map((q) => q.number)
  return [(item as McqDraft | ListeningDraft).number]
}

/** Runs every check on the detected items. */
/** "4, 12, 31, …" */
function listNumbers(numbers: (number | undefined)[], positions: number[]): string {
  const shown = numbers.map((n, i) => n ?? positions[i]).slice(0, 8)
  return shown.join(", ") + (numbers.length > 8 ? ", …" : "")
}

export function documentChecks(
  kind: ImportKind,
  items: readonly unknown[],
  sources: readonly CheckSource[] = [],
  skipped: readonly SkippedItem[] = []
): DocumentCheck[] {
  const checks: DocumentCheck[] = []

  // How the files were read: these matter even when nothing was found.
  const text = sources.map((s) => s.text).join("\n")
  const noteCount = (code: ExtractNote["code"]) =>
    sources.flatMap((s) => s.notes ?? []).filter((n) => n.code === code).reduce((n, x) => n + (x.count ?? 1), 0)
  const noteDetail = (code: ExtractNote["code"]) => sources.flatMap((s) => s.notes ?? []).find((n) => n.code === code)?.detail
  if (text && khmerTextReport(text).damaged) checks.push({ code: "brokenKhmer", tone: "warn", params: {} })
  else if (text && !/^\s*[[{]/.test(text) && looksLikeLegacyKhmerText(text)) {
    checks.push({ code: "legacyKhmerText", tone: "warn", params: {} })
  }
  if (noteCount("legacyKhmerPart")) {
    checks.push({ code: "legacyKhmerPart", tone: "warn", params: { font: noteDetail("legacyKhmerPart") ?? "Limon" } })
  }
  if (noteCount("uncertainColumns")) checks.push({ code: "uncertainColumns", tone: "warn", params: { count: noteCount("uncertainColumns") } })
  if (noteCount("twoColumns")) checks.push({ code: "twoColumns", tone: "info", params: { count: noteCount("twoColumns") } })
  if (noteCount("rotatedPages")) checks.push({ code: "rotatedPages", tone: "info", params: { count: noteCount("rotatedPages") } })
  if (noteCount("headerGuessed")) checks.push({ code: "headerGuessed", tone: "warn", params: {} })
  if (noteCount("sheets") > 1) checks.push({ code: "sheets", tone: "info", params: { count: noteCount("sheets") } })
  if (noteCount("encodingFallback")) checks.push({ code: "encodingFallback", tone: "info", params: {} })
  if (skipped.length) {
    checks.push({
      code: "notMcq",
      tone: "warn",
      params: { count: skipped.length, numbers: listNumbers(skipped.map((s) => s.number), skipped.map((_, i) => i + 1)) },
    })
  }
  if (items.length === 0) return checks

  // Numbering: gaps, and numbers used by different questions (exact repeats are counted apart).
  const numbering = numberingReport(items.flatMap((i) => numberOf(kind, i)))
  if (numbering.gaps.length > 0) {
    checks.push({ code: "gaps", tone: "warn", params: { ranges: formatRanges(numbering.gaps) } })
  }
  const keysByNumber = new Map<number, Set<string>>()
  if (kind !== "reading") {
    for (const item of items) {
      const n = (item as McqDraft | ListeningDraft).number
      if (n === undefined || !numbering.duplicates.includes(n)) continue
      const set = keysByNumber.get(n) ?? new Set<string>()
      set.add(draftKey(kind, item))
      keysByNumber.set(n, set)
    }
  }
  const differing =
    kind === "reading" ? numbering.duplicates : numbering.duplicates.filter((n) => (keysByNumber.get(n)?.size ?? 0) > 1)
  if (differing.length > 0) {
    const shown = differing.slice(0, 8).join(", ") + (differing.length > 8 ? ", …" : "")
    checks.push({ code: "repeatedNumbers", tone: "info", params: { numbers: shown, count: differing.length } })
  }

  // Exact repeats (same question text and options).
  const seen = new Set<string>()
  let repeats = 0
  for (const item of items) {
    const key = draftKey(kind, item)
    if (seen.has(key)) repeats++
    else seen.add(key)
  }
  if (repeats > 0) checks.push({ code: "exactRepeats", tone: "warn", params: { count: repeats } })

  // A count promised by the document's title (first lines) or the file name.
  const found = kind === "reading" ? items.reduce<number>((n, p) => n + (p as ReadingDraft).questions.length, 0) : items.length
  for (const source of sources) {
    const head = source.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3).join(" ")
    const fromTitle = countInTitle(head)
    const fromName = source.name ? countInTitle(source.name.replace(/\.[a-z0-9]+$/i, "")) : null
    const expected = fromTitle ?? fromName
    if (expected !== null && expected !== found && sources.length === 1) {
      checks.push({
        code: "expectedCount",
        tone: "warn",
        params: { expected, found, where: fromTitle !== null ? "title" : "fileName" },
      })
    }
    if (source.emptyPages) checks.push({ code: "emptyPages", tone: "warn", params: { count: source.emptyPages } })
  }

  if (kind === "mcq") {
    const mcqs = items as McqDraft[]
    const positions = mcqs.map((_, i) => i + 1)
    const withProblem = (code: string) => mcqs.filter((m) => m.problems.some((p) => p.code === code))
    const missing = mcqs.filter((m) => m.problems.some((p) => p.code === "noAnswer" || p.code === "ambiguousMarks"))
    if (missing.length >= 2) checks.push({ code: "missingAnswers", tone: "warn", params: { count: missing.length } })
    const several = withProblem("multipleAnswers")
    if (several.length) checks.push({ code: "multipleAnswers", tone: "warn", params: { count: several.length } })
    const noted = (note: DraftNote) => {
      const list = mcqs.map((m, i) => ({ m, i })).filter(({ m }) => m.notes?.includes(note))
      return { count: list.length, numbers: listNumbers(list.map(({ m }) => m.number), list.map(({ i }) => positions[i])) }
    }
    const picture = noted("needsPicture")
    if (picture.count) checks.push({ code: "needsPicture", tone: "warn", params: picture })
    const stem = noted("sharedStem")
    if (stem.count) checks.push({ code: "sharedStem", tone: "info", params: { count: stem.count } })
    const order = noted("keepOrder")
    if (order.count) checks.push({ code: "keepOrder", tone: "info", params: { count: order.count } })
    const tf = noted("trueFalse")
    if (tf.count) checks.push({ code: "trueFalse", tone: "info", params: { count: tf.count } })
    const answered = mcqs.filter((m) => m.answer !== null)
    if (answered.length >= BIAS_MIN_QUESTIONS) {
      const counts = new Map<number, number>()
      for (const m of answered) counts.set(m.answer!, (counts.get(m.answer!) ?? 0) + 1)
      const [index, top] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
      const share = top / answered.length
      if (share >= BIAS_SHARE) {
        checks.push({
          code: "answerBias",
          tone: "warn",
          params: { percent: Math.round(share * 100), letter: "ABCDEFGH"[index] ?? String(index + 1) },
        })
      }
    }
    if (mcqs.length >= 5 && mcqs.every((m) => !m.explanation)) {
      checks.push({ code: "noExplanations", tone: "info", params: {} })
    }
  }
  return checks
}
