// Forgiving reading-passage reader. Text format:
//
//   Title: The Water Cycle
//   Passage:
//   Water moves between the sea and the sky. Heat turns it into vapour through [blank]. …
//
//   Word bank: evaporation | condensation | rain
//   Questions:
//   1. Heat turns it into vapour through [blank].
//   Answer: evaporation
//
//   2. What falls from clouds?
//   A) Rain
//   B) Sand
//   Answer: A
//   Explanation: …
//
// A new "Title:" starts the next passage. JSON in the app's or the "How to import" shape works too.

import type { ParseResult, Problem, ReadingDraft, ReadingQuestionDraft, WarningCode } from "./types"
import { readJson, looksLikeJson } from "./json-repair"
import { parseMcqText } from "./mcq"
import {
  LABELS,
  cleanLine,
  isContinueMarker,
  isRule,
  joinNotes,
  looseText,
  matchLabel,
  matchOption,
  matchQuestionStart,
  normalizeBlanks,
  normalizePaste,
  resolveAnswer,
  splitInlineOptions,
  splitQuestionAndOptions,
  stripFences,
} from "./text-utils"

const TITLE_LABELS = ["passage\\s+title", "title", "heading", "header", "ចំណងជើង"] as const
const PASSAGE_LABELS = ["reading\\s+passage", "passage", "text", "content", "story", "article", "អត្ថបទ"] as const
const BANK_LABELS = ["word\\s+bank", "word\\s+list", "global\\s+options", "words", "choices", "បញ្ជីពាក្យ"] as const
const QUESTIONS_HEADER = /^(?:questions?|quiz|exercises?|សំណួរ)\s*[:：៖]?\s*$/iu

interface QBlock {
  number?: number
  lines: string[]
  opts: { text: string; marked: boolean }[]
  answerRaw?: string
  explanation?: string
  easy?: string
  keywords?: string
  memory?: string
}

interface PBlock {
  title: string
  content: string[]
  bank?: string[]
  questions: QBlock[]
}

type Mode = "start" | "content" | "questions"
type Field = "q" | "opt" | "answer" | "explanation" | "easy" | "keywords" | "memory"

function splitBank(value: string): string[] {
  const sep = value.includes("|") ? "|" : value.includes(";") ? ";" : value.includes("/") ? "/" : ","
  return value
    .split(sep)
    .map((w) => w.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean)
}

function questionDraft(q: QBlock, bank: string[] | undefined, index: number, problems: Problem[]): ReadingQuestionDraft {
  const text = normalizeBlanks(q.lines.join(" ").replace(/\s+/g, " ").trim())
  const options = q.opts.length > 0 ? q.opts.map((o) => o.text) : undefined
  let answer: string | null = null
  const raw = q.answerRaw?.trim()
  if (options) {
    let idx = raw ? resolveAnswer(raw, options) : -1
    if (idx < 0 && !raw) {
      const marked = q.opts.map((o, i) => (o.marked ? i : -1)).filter((i) => i >= 0)
      if (marked.length === 1) idx = marked[0]
    }
    if (idx >= 0) answer = options[idx]
    else if (raw) problems.push({ code: "answerUnmatched", question: index, answer: raw })
  } else if (raw) {
    // Fill-in-the-blank: use the word bank's spelling when it matches.
    const want = looseText(raw)
    answer = bank?.find((w) => looseText(w) === want) ?? raw
  }
  if (!text) problems.push({ code: "noQuestion", question: index })
  if (answer === null && !problems.some((p) => p.question === index && p.code === "answerUnmatched")) {
    problems.push({ code: "noAnswer", question: index })
  }
  const easy = joinNotes(q.explanation, q.easy)
  return {
    ...(q.number !== undefined ? { number: q.number } : {}),
    text,
    ...(options ? { options } : {}),
    answer,
    ...(easy ? { easy } : {}),
    ...(q.keywords ? { keywords: q.keywords } : {}),
    ...(q.memory ? { memory: q.memory } : {}),
  }
}

function passageDraft(p: PBlock, index: number): ReadingDraft {
  const problems: Problem[] = []
  const content = normalizeBlanks(
    p.content
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  )
  const questions = p.questions.map((q, i) => questionDraft(q, p.bank, i, problems))
  if (!content) problems.unshift({ code: "noPassage" })
  if (questions.length === 0) problems.push({ code: "noQuestions" })
  return {
    title: p.title.trim() || `Passage ${index + 1}`,
    content,
    ...(p.bank && p.bank.length > 0 ? { wordBank: p.bank } : {}),
    questions,
    problems,
  }
}

export function parseReadingText(text: string): ReadingDraft[] {
  const lines = stripFences(normalizePaste(text)).split("\n")
  const passages: PBlock[] = []
  let p: PBlock | null = null
  let q: QBlock | null = null
  let mode: Mode = "start"
  let last: Field | null = null
  let blank = false

  const finishQ = () => {
    if (p && q && (q.lines.length > 0 || q.opts.length > 0 || q.answerRaw !== undefined)) p.questions.push(q)
    q = null
    last = null
  }
  const finishP = () => {
    finishQ()
    if (p && (p.content.length > 0 || p.questions.length > 0)) passages.push(p)
    p = null
  }
  const ensureP = (): PBlock => {
    if (!p) p = { title: "", content: [], questions: [] }
    return p
  }

  for (const raw of lines) {
    if (isContinueMarker(raw)) {
      blank = true
      continue
    }
    const { text } = cleanLine(raw)
    if (!text || isRule(text)) {
      if (mode === "content" && p && p.content.length > 0) p.content.push("")
      blank = true
      continue
    }

    const title = matchLabel(text, TITLE_LABELS)
    if (title !== null) {
      finishP()
      p = { title, content: [], questions: [] }
      mode = "start"
      blank = false
      continue
    }

    const passage = matchLabel(text, PASSAGE_LABELS)
    if (passage !== null && mode !== "questions") {
      const cur = ensureP()
      if (passage) cur.content.push(passage)
      mode = "content"
      blank = false
      continue
    }
    if (passage !== null && mode === "questions") {
      // "Passage:" again after questions: a new passage without a title.
      finishP()
      p = { title: "", content: passage ? [passage] : [], questions: [] }
      mode = "content"
      continue
    }

    const bank = matchLabel(text, BANK_LABELS)
    if (bank !== null && (mode !== "questions" || !q)) {
      ensureP().bank = splitBank(bank)
      blank = false
      continue
    }

    if (QUESTIONS_HEADER.test(text)) {
      ensureP()
      finishQ()
      mode = "questions"
      blank = false
      continue
    }

    const start = matchQuestionStart(text)
    if (start && (mode === "questions" || (p && p.content.length > 0))) {
      ensureP()
      finishQ()
      mode = "questions"
      const { question, options } = splitQuestionAndOptions(start.text)
      q = { number: start.number, lines: question ? [question] : [], opts: [] }
      for (const line of options) {
        const o = matchOption(line)
        if (o) q.opts.push({ text: o.text, marked: o.marked })
      }
      last = "q"
      blank = false
      continue
    }

    if (mode === "questions" && q) {
      const block: QBlock = q
      const answer = matchLabel(text, LABELS.answer)
      if (answer !== null) {
        block.answerRaw = answer
        last = "answer"
        blank = false
        continue
      }
      let matched = false
      for (const [field, labels] of [
        ["keywords", LABELS.keywords],
        ["memory", LABELS.memory],
        ["easy", LABELS.tip],
        ["explanation", LABELS.explanation],
      ] as const) {
        const value = matchLabel(text, labels)
        if (value !== null) {
          block[field] = value
          last = field
          matched = true
          break
        }
      }
      if (matched) {
        blank = false
        continue
      }
      const optionLines = splitInlineOptions(text)
      const first = matchOption(optionLines[0])
      if (first && first.index === block.opts.length) {
        for (const line of optionLines) {
          const o = matchOption(line)
          if (o && o.index === block.opts.length) block.opts.push({ text: o.text, marked: o.marked })
        }
        last = "opt"
        blank = false
        continue
      }
      if (last === "q" && block.opts.length === 0) block.lines.push(text)
      else if (!blank && last && last !== "q" && last !== "opt") {
        const key = last === "answer" ? "answerRaw" : last
        block[key] = `${block[key] ?? ""} ${text}`.trim()
      }
      blank = false
      continue
    }

    if (mode === "questions") {
      // Text after "Questions:" but before the first number: an unnumbered question.
      q = { lines: [text], opts: [] }
      last = "q"
      blank = false
      continue
    }

    // Anything else before the questions is passage text.
    const cur = ensureP()
    if (mode === "start" && cur.content.length === 0 && !cur.title && passages.length === 0 && /[:：]$/.test(text)) {
      // Chatter such as "Here is your reading exercise:".
      blank = false
      continue
    }
    mode = "content"
    if (blank && cur.content.length > 0 && cur.content[cur.content.length - 1] !== "") cur.content.push("")
    cur.content.push(text)
    blank = false
  }
  finishP()

  return passages.map(passageDraft)
}

const str = (v: unknown): string | undefined => {
  if (typeof v === "string") return v.trim() || undefined
  if (typeof v === "number") return String(v)
  return undefined
}

export function readingFromJson(item: unknown, index: number): ReadingDraft {
  const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
  const problems: Problem[] = []
  const bankRaw = o.globalOptions ?? o.wordBank ?? o.word_bank ?? o.words
  const wordBank = Array.isArray(bankRaw) ? bankRaw.map((w) => str(w)).filter((w): w is string => Boolean(w)) : undefined
  const rawQuestions = Array.isArray(o.questions) ? o.questions : []
  const questions: ReadingQuestionDraft[] = rawQuestions.map((rq, i) => {
    const r = (rq && typeof rq === "object" ? rq : {}) as Record<string, unknown>
    const text = normalizeBlanks(str(r.text ?? r.q ?? r.question) ?? "")
    const options = Array.isArray(r.options ?? r.opts)
      ? ((r.options ?? r.opts) as unknown[]).map((x) => str(x) ?? "").filter(Boolean)
      : undefined
    let answer: string | null = null
    const rawAnswer = r.answer ?? r.correctAnswer ?? r.correct
    if (options && options.length > 0) {
      const idx =
        typeof rawAnswer === "number" ? (rawAnswer >= 0 && rawAnswer < options.length ? rawAnswer : -1)
        : typeof rawAnswer === "string" ? resolveAnswer(rawAnswer, options)
        : -1
      if (idx >= 0) answer = options[idx]
      else if (rawAnswer !== undefined && rawAnswer !== "") {
        problems.push({ code: "answerUnmatched", question: i, answer: String(rawAnswer) })
      }
    } else {
      answer = str(rawAnswer) ?? null
    }
    if (!text) problems.push({ code: "noQuestion", question: i })
    if (answer === null && !problems.some((p) => p.question === i)) problems.push({ code: "noAnswer", question: i })
    const easy = joinNotes(str(r.explanation), str(r.easy ?? r.tip))
    return {
      text,
      ...(options && options.length > 0 ? { options } : {}),
      answer,
      ...(easy ? { easy } : {}),
      ...(str(r.keywords) ? { keywords: str(r.keywords) } : {}),
      ...(str(r.memory) ? { memory: str(r.memory) } : {}),
    }
  })
  const content = normalizeBlanks(str(o.content ?? o.passage ?? o.text) ?? "")
  if (!content) problems.unshift({ code: "noPassage" })
  if (questions.length === 0) problems.push({ code: "noQuestions" })
  return {
    title: str(o.header ?? o.title ?? o.heading) ?? `Passage ${index + 1}`,
    content,
    ...(wordBank && wordBank.length > 0 ? { wordBank } : {}),
    questions,
    problems,
  }
}

export function parseReading(text: string): ParseResult<ReadingDraft> {
  const warnings: WarningCode[] = []
  if (!text || !text.trim()) return { items: [], warnings: ["empty"], format: "none" }

  if (looksLikeJson(text)) {
    const json = readJson(text)
    if (json.items) {
      const objects = json.items.filter((x) => x && typeof x === "object") as Record<string, unknown>[]
      const isPassage = (x: Record<string, unknown>) => "content" in x || "passage" in x || Array.isArray(x.questions)
      if (objects.length > 0 && !objects.some(isPassage)) {
        const mcq = objects.every((x) => Array.isArray(x.opts ?? x.options ?? x.choices))
        return { items: [], warnings: [mcq ? "looksLikeMcq" : "looksLikeListening"], format: "json" }
      }
      if (json.repaired) warnings.push("jsonRepaired")
      const items = objects.filter(isPassage).map(readingFromJson)
      if (items.length === 0) warnings.push("nothingFound")
      return { items, warnings, format: "json" }
    }
  }

  // A/B/C/D questions with no passage at all belong in the MCQ editor.
  if (!/^\s*(?:[*#>\s]*)(?:title|passage|reading passage|text|content|word bank|questions?|ចំណងជើង|អត្ថបទ)\s*[:：៖]/imu.test(text)) {
    const asMcq = parseMcqText(text)
    if (asMcq.length > 0 && asMcq.filter((m) => m.problems.length === 0).length >= asMcq.length / 2) {
      return { items: [], warnings: ["looksLikeMcq"], format: "text" }
    }
  }

  const items = parseReadingText(text)
  if (items.length === 0) warnings.push("nothingFound")
  else if (items.every((p) => !p.content && p.questions.length > 0 && p.questions.every((q) => q.options))) {
    // Only A/B/C/D questions and no passage at all: these are MCQs.
    return { items: [], warnings: ["looksLikeMcq"], format: "text" }
  }
  return { items, warnings, format: items.length > 0 ? "text" : "none" }
}
