// Forgiving MCQ reader: the simple A/B/C/D text format (as AIs and Word documents
// write it) and messy JSON. Returns drafts with per-question problems; never throws.

import type { McqDraft, ParseResult, Problem, WarningCode } from "./types"
import { readJson, looksLikeJson } from "./json-repair"
import {
  LABELS,
  cleanLine,
  isContinueMarker,
  isRule,
  letterIndex,
  matchLabel,
  matchOption,
  matchQuestionStart,
  normalizePaste,
  resolveAnswer,
  splitInlineOptions,
  splitQuestionAndOptions,
  stripFences,
  toAsciiDigits,
} from "./text-utils"

interface Option {
  text: string
  marked: boolean
  bold: boolean
}

interface Block {
  number?: number
  qLines: string[]
  opts: Option[]
  answerRaw?: string
  explanation?: string
  easy?: string
  keywords?: string
  memory?: string
}

type Field = "q" | "opt" | "answer" | "explanation" | "easy" | "keywords" | "memory"

const ANSWER_KEY_HEADER = /^(?:answer\s*key|answers|key|ចម្លើយ)\s*[:：៖]?\s*$/iu
/** "1. B", "1-B", "1) b", "១. ខ" — one entry of an answer key. */
const KEY_ENTRY = /([0-9០-៩]{1,4})\s*[.)\]:：៖\-–—=]?\s*\(?([A-Ha-hកខគឃងច])\)?(?![\p{L}])/gu

function newBlock(number: number | undefined, text: string): Block {
  return { number, qLines: text ? [text] : [], opts: [] }
}

/** Drops chatter lines ("Here are your questions:") from the text that becomes an unnumbered question. */
function questionFromPending(pending: string[]): string {
  const kept = pending.length > 1 ? pending.filter((l, i) => i === pending.length - 1 || !/[:：៖]$/.test(l)) : pending
  return kept.join(" ").trim()
}

function toDraft(b: Block): McqDraft {
  const q = b.qLines.join(" ").replace(/\s+/g, " ").trim()
  const opts = b.opts.map((o) => o.text)
  const problems: Problem[] = []
  let answer: number | null = null

  if (b.answerRaw !== undefined && b.answerRaw.trim() !== "") {
    const idx = resolveAnswer(b.answerRaw, opts)
    if (idx >= 0) answer = idx
  }
  if (answer === null) {
    const marked = b.opts.map((o, i) => (o.marked ? i : -1)).filter((i) => i >= 0)
    if (marked.length === 1) answer = marked[0]
  }
  if (answer === null && b.answerRaw === undefined) {
    // Exactly one bold option (and not all of them): the AI bolded the correct one.
    const bold = b.opts.map((o, i) => (o.bold ? i : -1)).filter((i) => i >= 0)
    if (bold.length === 1 && b.opts.length > 1) answer = bold[0]
  }

  if (!q) problems.push({ code: "noQuestion" })
  if (opts.length < 2) problems.push({ code: "fewOptions" })
  else if (answer === null) {
    if (b.answerRaw && b.answerRaw.trim()) problems.push({ code: "answerUnmatched", answer: b.answerRaw.trim() })
    else problems.push({ code: "noAnswer" })
  }

  return {
    ...(b.number !== undefined ? { number: b.number } : {}),
    q,
    opts,
    answer,
    ...(b.explanation ? { explanation: b.explanation } : {}),
    ...(b.easy ? { easy: b.easy } : {}),
    ...(b.keywords ? { keywords: b.keywords } : {}),
    ...(b.memory ? { memory: b.memory } : {}),
    problems,
  }
}

/** Reads the plain-text MCQ format. */
export function parseMcqText(text: string): McqDraft[] {
  const lines = stripFences(normalizePaste(text)).split("\n")
  const blocks: Block[] = []
  let cur: Block | null = null
  let last: Field | null = null
  let blank = false
  let pending: string[] = []
  let keyMode = false
  const key = new Map<number, string>()

  const finish = () => {
    if (cur && (cur.number !== undefined || cur.opts.length > 0 || cur.qLines.length > 0)) blocks.push(cur)
    cur = null
    last = null
  }

  const addOption = (o: { index: number; text: string; marked: boolean }, bold: boolean) => {
    if (!cur) return
    cur.opts.push({ text: o.text, marked: o.marked, bold })
    last = "opt"
  }

  for (const raw of lines) {
    if (isContinueMarker(raw)) {
      blank = true
      continue
    }
    const { text, bold } = cleanLine(raw)
    if (!text || isRule(text)) {
      blank = true
      continue
    }

    // An answer key at the end: "Answer key" then "1. B  2. C …" or "1-B, 2-C".
    if (ANSWER_KEY_HEADER.test(text) && blocks.length + (cur ? 1 : 0) > 0) {
      finish()
      keyMode = true
      continue
    }
    if (keyMode) {
      const entries = [...toAsciiDigits(text).matchAll(KEY_ENTRY)]
      if (entries.length > 0) {
        for (const m of entries) key.set(Number(toAsciiDigits(m[1])), m[2])
        continue
      }
      keyMode = false
    }

    const start = matchQuestionStart(text)
    if (start) {
      finish()
      const { question, options } = splitQuestionAndOptions(start.text)
      cur = newBlock(start.number, question)
      last = "q"
      blank = false
      pending = []
      for (const optLine of options) {
        const o = matchOption(optLine)
        if (o) addOption(o, false)
      }
      continue
    }

    // "Q: What is …" / "Question: …" without a number.
    const unnumbered = matchLabel(text, ["question", "q", "សំណួរ"])
    if (unnumbered) {
      finish()
      const { question, options } = splitQuestionAndOptions(unnumbered)
      cur = newBlock(undefined, question)
      last = "q"
      blank = false
      pending = []
      for (const optLine of options) {
        const o = matchOption(optLine)
        if (o) addOption(o, false)
      }
      continue
    }

    if (cur) {
      const answer = matchLabel(text, LABELS.answer)
      if (answer !== null && (cur.opts.length > 0 || answer.length <= 3)) {
        cur.answerRaw = answer
        last = "answer"
        blank = false
        continue
      }
      const fields: [Field, readonly string[]][] = [
        ["keywords", LABELS.keywords],
        ["memory", LABELS.memory],
        ["easy", LABELS.tip],
        ["explanation", LABELS.explanation],
      ]
      let matched = false
      for (const [field, labels] of fields) {
        const value = matchLabel(text, labels)
        if (value !== null && cur.opts.length > 0) {
          ;(cur as unknown as Record<string, string>)[field] = value
          last = field
          matched = true
          break
        }
      }
      if (matched) {
        blank = false
        continue
      }
    }

    const optionLines = splitInlineOptions(text)
    const first = matchOption(optionLines[0])
    if (first) {
      const expected = cur ? cur.opts.length : 0
      const startsNew =
        first.index === 0 &&
        (!cur || cur.opts.length > 0) &&
        (pending.length > 0 || !cur || cur.answerRaw !== undefined || cur.opts.length >= 2)
      if (startsNew) {
        finish()
        cur = newBlock(undefined, questionFromPending(pending))
        pending = []
      }
      if (cur && (startsNew || first.index === expected)) {
        for (const line of optionLines) {
          const o = matchOption(line)
          if (o && o.index === cur.opts.length) addOption(o, bold)
        }
        blank = false
        continue
      }
    }

    // Plain text.
    if (cur && last === "q" && cur.opts.length === 0) {
      cur.qLines.push(text)
    } else if (cur && !blank && last && last !== "q" && last !== "opt") {
      const field = last === "answer" ? "answerRaw" : last
      const record = cur as unknown as Record<string, string>
      record[field] = `${record[field] ?? ""} ${text}`.trim()
    } else {
      if (blank) pending = []
      pending.push(text)
    }
    blank = false
  }
  finish()

  // Apply an answer key to questions that have no answer of their own.
  if (key.size > 0) {
    for (const b of blocks) {
      if (b.number !== undefined && b.answerRaw === undefined && !b.opts.some((o) => o.marked) && key.has(b.number)) {
        b.answerRaw = key.get(b.number)
      }
    }
  }

  return blocks.map(toDraft)
}

const str = (v: unknown): string | undefined => {
  if (typeof v === "string") return v.trim() || undefined
  if (typeof v === "number") return String(v)
  return undefined
}

/** One MCQ from a JSON object, accepting the usual key names. */
export function mcqFromJson(item: unknown): McqDraft {
  const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
  const q = str(o.q ?? o.question ?? o.text ?? o.prompt ?? o.stem) ?? ""
  let rawOpts = o.opts ?? o.options ?? o.choices ?? o.answers
  // { "A": "Berlin", "B": "Paris" } → ["Berlin", "Paris"]
  if (rawOpts && typeof rawOpts === "object" && !Array.isArray(rawOpts)) {
    const entries = Object.entries(rawOpts as Record<string, unknown>)
    entries.sort(([a], [b]) => letterIndex(a) - letterIndex(b))
    rawOpts = entries.map(([, v]) => v)
  }
  const opts = Array.isArray(rawOpts)
    ? rawOpts
        .map((x) => (typeof x === "object" && x ? str((x as Record<string, unknown>).text) : str(x)) ?? "")
        // Options written as "A) Berlin" lose the letter.
        .map((t) => matchOption(t)?.text ?? t)
        .filter((t) => t !== "")
    : []
  const rawAnswer = o.answer ?? o.correctAnswer ?? o.correct_answer ?? o.correct ?? o.ans ?? o.key
  let answer: number | null = null
  let answerText: string | undefined
  if (typeof rawAnswer === "number" && Number.isInteger(rawAnswer)) {
    // The app's own format: a 0-based index.
    answer = rawAnswer >= 0 && rawAnswer < opts.length ? rawAnswer : null
    answerText = String(rawAnswer)
  } else if (typeof rawAnswer === "string" && rawAnswer.trim()) {
    answerText = rawAnswer
    const idx = resolveAnswer(rawAnswer, opts)
    answer = idx >= 0 ? idx : null
  }
  const problems: Problem[] = []
  if (!q) problems.push({ code: "noQuestion" })
  if (opts.length < 2) problems.push({ code: "fewOptions" })
  else if (answer === null) {
    problems.push(answerText ? { code: "answerUnmatched", answer: answerText } : { code: "noAnswer" })
  }
  const explanation = str(o.explanation ?? o.explain ?? o.reason ?? o.rationale)
  const easy = str(o.easy ?? o.tip ?? o.hint)
  const keywords = Array.isArray(o.keywords) ? o.keywords.map(String).join(", ") : str(o.keywords)
  const memory = str(o.memory ?? o.mnemonic)
  const num = typeof o.number === "number" ? o.number : typeof o.id === "number" ? o.id : undefined
  return {
    ...(num !== undefined ? { number: num } : {}),
    q,
    opts,
    answer,
    ...(explanation ? { explanation } : {}),
    ...(easy ? { easy } : {}),
    ...(keywords ? { keywords } : {}),
    ...(memory ? { memory } : {}),
    problems,
  }
}

/** Reads MCQs from anything pasted: JSON (repaired when needed) or the text format. */
export function parseMcqs(text: string): ParseResult<McqDraft> {
  const warnings: WarningCode[] = []
  if (!text || !text.trim()) return { items: [], warnings: ["empty"], format: "none" }

  if (looksLikeJson(text)) {
    const json = readJson(text)
    if (json.items) {
      const objects = json.items.filter((x) => x && typeof x === "object") as Record<string, unknown>[]
      if (objects.length > 0 && objects.every((x) => "content" in x || "passage" in x)) {
        return { items: [], warnings: ["looksLikeReading"], format: "json" }
      }
      if (
        objects.length > 0 &&
        objects.every((x) => !("opts" in x || "options" in x || "choices" in x) && ("word" in x || "a" in x || "meaning" in x))
      ) {
        return { items: [], warnings: ["looksLikeListening"], format: "json" }
      }
      if (json.repaired) warnings.push("jsonRepaired")
      const items = objects.map(mcqFromJson)
      if (items.length === 0) warnings.push("nothingFound")
      return { items, warnings, format: "json" }
    }
  }

  const items = parseMcqText(text)
  if (items.length === 0) {
    warnings.push(/^\s*(?:\*\*)?(?:title|passage)\s*[:：]/im.test(text) ? "looksLikeReading" : "nothingFound")
  }
  return { items, warnings, format: items.length > 0 ? "text" : "none" }
}
