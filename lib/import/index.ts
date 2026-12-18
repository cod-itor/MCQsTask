// Forgiving import for pasted text (from an AI, Word, Google Docs) and JSON.
//
//   parseImport(kind, text)            → drafts + warnings, never throws
//   parseParts(kind, [part1, part2…])  → the same across several pastes, plus numbering gaps/duplicates
//   finalizeImport(kind, drafts, t)    → items checked by the app's own validators, ready to import
//
// The drafts are what the preview shows and lets the user fix.

import type { ListeningQuestion, MCQ, ReadingPassage } from "../types"
import { validateMCQs } from "../mcq-validation"
import { validateReadingPassages } from "../reading-validation"
import { validateListeningQuestions } from "../listening-validation"
import { sanitizeParsedJSON } from "../utils"
import { createTranslator, type TFunction } from "../i18n/translate"
import { parseMcqs } from "./mcq"
import { parseReading } from "./reading"
import { parseListening } from "./listening"
import type {
  DraftByKind,
  ImportKind,
  ListeningDraft,
  McqDraft,
  NumberingReport,
  ParseResult,
  ReadingDraft,
  SkippedItem,
  WarningCode,
} from "./types"
import { looseText } from "./text-utils"

export * from "./types"

/** Reads one paste. Never throws. */
export function parseImport<K extends ImportKind>(kind: K, text: string): ParseResult<DraftByKind[K]> {
  try {
    const result =
      kind === "mcq" ? parseMcqs(text) : kind === "reading" ? parseReading(text) : parseListening(text)
    return result as ParseResult<DraftByKind[K]>
  } catch {
    return { items: [], warnings: ["nothingFound"], format: "none" }
  }
}

export interface PartsResult<K extends ImportKind> {
  items: DraftByKind[K][]
  /** Warnings from every part, without repeats. */
  warnings: WarningCode[]
  /** Items found in each part, in order. */
  perPart: number[]
  numbering: NumberingReport
  /** Items whose text exactly repeats an earlier one (e.g. the same part pasted twice). */
  duplicateCount: number
  /** Items that aren't multiple choice, left out (MCQ only). */
  skipped: SkippedItem[]
}

/** Reads several pastes (an AI's answer in parts) as one list. */
export function parseParts<K extends ImportKind>(kind: K, parts: readonly string[]): PartsResult<K> {
  const items: DraftByKind[K][] = []
  const warnings = new Set<WarningCode>()
  const perPart: number[] = []
  const skipped: SkippedItem[] = []
  const filled = parts.filter((p) => p.trim() !== "")
  for (const part of filled) {
    const r = parseImport(kind, part)
    items.push(...r.items)
    perPart.push(r.items.length)
    if (r.skipped) skipped.push(...r.skipped)
    for (const w of r.warnings) warnings.add(w)
  }
  if (filled.length === 0) warnings.add("empty")
  // "Nothing found" in one part doesn't matter when others had items.
  if (items.length > 0) {
    warnings.delete("nothingFound")
    warnings.delete("empty")
  }
  return {
    items,
    warnings: [...warnings],
    perPart,
    numbering: numberingReport(numbersOf(kind, items)),
    duplicateCount: findDuplicates(kind, items).length,
    skipped,
  }
}

function numbersOf(kind: ImportKind, items: readonly unknown[]): (number | undefined)[] {
  if (kind === "reading") return (items as ReadingDraft[]).flatMap((p) => p.questions.map((q) => q.number))
  return (items as (McqDraft | ListeningDraft)[]).map((i) => i.number)
}

/**
 * Finds missing and repeated numbers ("51–60 missing", "12 appears twice").
 * Only when most items are numbered; numbering that restarts at 1 per part or
 * chapter is read as sections, not duplicates.
 */
export function numberingReport(numbers: readonly (number | undefined)[]): NumberingReport {
  const nums = numbers.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n > 0)
  const empty: NumberingReport = { gaps: [], duplicates: [], highest: nums.length ? Math.max(...nums) : 0 }
  if (nums.length < 2 || nums.length < numbers.length / 2) return empty

  // Numbering restarting at 1 (sections): check each run on its own for gaps.
  const runs: number[][] = []
  for (const n of nums) {
    const run = runs[runs.length - 1]
    if (!run || (n === 1 && run.length > 1 && run[run.length - 1] !== 1)) runs.push([n])
    else run.push(n)
  }
  const sectioned = runs.length > 1 && runs.every((r) => r[0] === 1)

  const gaps: [number, number][] = []
  const duplicates = new Set<number>()
  const check = (list: number[]) => {
    const seen = new Set<number>()
    for (const n of list) {
      if (seen.has(n)) duplicates.add(n)
      seen.add(n)
    }
    const sorted = [...seen].sort((a, b) => a - b)
    let expected = 1
    for (const n of sorted) {
      if (n > expected) gaps.push([expected, n - 1])
      expected = n + 1
    }
  }
  if (sectioned) runs.forEach(check)
  else check(nums)

  return {
    gaps: mergeGaps(gaps),
    duplicates: [...duplicates].sort((a, b) => a - b),
    highest: Math.max(...nums),
  }
}

function mergeGaps(gaps: [number, number][]): [number, number][] {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  for (const g of sorted) {
    const prev = out[out.length - 1]
    if (prev && g[0] <= prev[1] + 1) prev[1] = Math.max(prev[1], g[1])
    else out.push([g[0], g[1]])
  }
  return out
}

/** "51–60, 75" */
export function formatRanges(ranges: readonly [number, number][], max = 5): string {
  const shown = ranges.slice(0, max).map(([a, b]) => (a === b ? String(a) : `${a}–${b}`))
  return ranges.length > max ? `${shown.join(", ")}, …` : shown.join(", ")
}

/** A content signature for an item: equal for exact repeats, stable across re-parses. */
export function draftKey(kind: ImportKind, item: unknown): string {
  if (kind === "mcq") {
    const m = item as McqDraft
    return `${looseText(m.q)}|${m.opts.map(looseText).join("|")}`
  }
  if (kind === "reading") {
    const r = item as ReadingDraft
    return `${looseText(r.title)}|${looseText(r.content).slice(0, 200)}`
  }
  const l = item as ListeningDraft
  return `${looseText(l.q)}|${looseText(l.a ?? "")}`
}

/** Indexes of items that exactly repeat an earlier item. */
export function findDuplicates(kind: ImportKind, items: readonly unknown[]): number[] {
  const seen = new Set<string>()
  const dups: number[] = []
  items.forEach((item, i) => {
    const key = draftKey(kind, item)
    if (key.replace(/\|/g, "") === "") return
    if (seen.has(key)) dups.push(i)
    else seen.add(key)
  })
  return dups
}

/** The items without exact repeats. */
export function removeDuplicates<T>(kind: ImportKind, items: readonly T[]): T[] {
  const dups = new Set(findDuplicates(kind, items))
  return items.filter((_, i) => !dups.has(i))
}

/** True when an item can be imported as it is. */
export function isReady(item: { problems: readonly unknown[] }): boolean {
  return item.problems.length === 0
}

/** Recomputes the problems of an MCQ draft after the user picked an answer. */
export function withMcqAnswer(draft: McqDraft, answer: number): McqDraft {
  return {
    ...draft,
    answer,
    problems: draft.problems.filter(
      (p) => p.code !== "noAnswer" && p.code !== "answerUnmatched" && p.code !== "multipleAnswers" && p.code !== "ambiguousMarks"
    ),
  }
}

/** Sets the answer of one reading question (a chosen option or word-bank word). */
export function withReadingAnswer(draft: ReadingDraft, question: number, answer: string): ReadingDraft {
  return {
    ...draft,
    questions: draft.questions.map((q, i) => (i === question ? { ...q, answer } : q)),
    problems: draft.problems.filter(
      (p) => !(p.question === question && (p.code === "noAnswer" || p.code === "answerUnmatched"))
    ),
  }
}

/** Removes one question from a passage (and renumbers the problems after it). */
export function withoutReadingQuestion(draft: ReadingDraft, question: number): ReadingDraft {
  const questions = draft.questions.filter((_, i) => i !== question)
  const problems = draft.problems
    .filter((p) => p.question !== question)
    .map((p) => (p.question !== undefined && p.question > question ? { ...p, question: p.question - 1 } : p))
    .filter((p) => p.code !== "noQuestions")
  if (questions.length === 0) problems.push({ code: "noQuestions" })
  return { ...draft, questions, problems }
}

export type FinalItems = { mcq: MCQ[]; reading: ReadingPassage[]; listening: ListeningQuestion[] }

export interface FinalizeResult<K extends ImportKind> {
  items: FinalItems[K]
  /** Validation messages from the app's own validators (should be empty for ready drafts). */
  errors: string[]
  /** Drafts left out because they still have problems. */
  skipped: number
}

/**
 * Turns the ready drafts into the app's items through the same sanitizing and
 * validators as a JSON file import (ids via idOrNew, answers as indexes, etc.).
 */
export function finalizeImport<K extends ImportKind>(
  kind: K,
  drafts: readonly DraftByKind[K][],
  t: TFunction = createTranslator("en")
): FinalizeResult<K> {
  const ready = drafts.filter(isReady)
  const skipped = drafts.length - ready.length
  if (ready.length === 0) return { items: [] as unknown as FinalItems[K], errors: [], skipped }

  if (kind === "mcq") {
    const raw = (ready as McqDraft[]).map((d) => ({
      q: d.q,
      opts: d.opts,
      answer: d.answer,
      explanation: d.explanation ?? "",
      ...(d.easy ? { easy: d.easy } : {}),
      ...(d.keywords ? { keywords: d.keywords } : {}),
      ...(d.memory ? { memory: d.memory } : {}),
    }))
    const r = validateMCQs(sanitizeParsedJSON(raw), {}, t)
    return {
      items: (r.mcqs ?? []) as FinalItems[K],
      errors: r.errors.map((e) => `${e.mcqIndex + 1}: ${e.message}`),
      skipped,
    }
  }

  if (kind === "reading") {
    const raw = (ready as ReadingDraft[]).map((p) => ({
      title: p.title,
      content: p.content,
      ...(p.wordBank ? { globalOptions: p.wordBank } : {}),
      questions: p.questions.map((q, i) => ({
        id: `q${i + 1}`,
        text: q.text,
        answer: q.answer ?? "",
        ...(q.options ? { options: q.options } : {}),
        ...(q.easy ? { easy: q.easy } : {}),
        ...(q.keywords ? { keywords: q.keywords } : {}),
        ...(q.memory ? { memory: q.memory } : {}),
      })),
    }))
    const r = validateReadingPassages(sanitizeParsedJSON(raw), { allowImportAliases: true }, t)
    return {
      items: (r.passages ?? []) as FinalItems[K],
      errors: r.errors.map((e) => `${e.passageIndex + 1}: ${e.message}`),
      skipped,
    }
  }

  const raw = (ready as ListeningDraft[]).map((d) => ({
    q: d.q,
    ...(d.a ? { a: d.a } : {}),
    ...(d.easy ? { easy: d.easy } : {}),
    ...(d.keywords ? { keywords: d.keywords } : {}),
    ...(d.memory ? { memory: d.memory } : {}),
  }))
  const r = validateListeningQuestions(sanitizeParsedJSON(raw), t)
  return {
    items: (r.questions ?? []) as FinalItems[K],
    errors: r.errors.map((e) => `${e.questionIndex + 1}: ${e.message}`),
    skipped,
  }
}

/** Number of questions in a list of drafts (reading counts the questions inside passages). */
export function questionCount(kind: ImportKind, items: readonly unknown[]): number {
  if (kind === "reading") return (items as ReadingDraft[]).reduce((n, p) => n + p.questions.length, 0)
  return items.length
}

/**
 * Wraps validated items as a JSON file, so they go through the editors' existing
 * import path (wrong-type checks, replace / add / new file choices, ids, saving).
 */
export function itemsToFile(items: readonly unknown[], name = "pasted-questions.json"): File {
  return new File([JSON.stringify(items)], name, { type: "application/json" })
}
