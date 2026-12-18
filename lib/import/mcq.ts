// Forgiving MCQ reader: the simple A/B/C/D text format (as AIs, Word documents, PDFs
// and spreadsheets write it) and messy JSON. Returns drafts with per-question problems
// and notes; items that aren't multiple choice are listed as skipped. Never throws.

import type { DraftNote, McqDraft, ParseResult, Problem, SkippedItem, WarningCode } from "./types"
import { readJson, looksLikeJson } from "./json-repair"
import { isAnchoredOption } from "../shuffle"
import {
  LABELS,
  cleanLine,
  isContinueMarker,
  isRule,
  letterIndex,
  matchLabel,
  matchNumberedLine,
  matchOption,
  matchQuestionStart,
  matchRomanOption,
  multipleAnswerIndexes,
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
  /** The character after the question number ("." or ")"), to tell question and option numbers apart. */
  sep?: string
  /** Numbering restarts (or SECTION headers) seen before this question, for sectioned answer keys. */
  section: number
  qLines: string[]
  opts: Option[]
  /** How the options are numbered, when they use 1) 2) 3) instead of letters. */
  optSep?: string
  answerRaw?: string
  explanation?: string
  easy?: string
  keywords?: string
  memory?: string
  stem?: string
}

type Field = "q" | "opt" | "answer" | "explanation" | "easy" | "keywords" | "memory"

/** "SECTION 2: NEMATODES", "Part II", "Chapter 3 – Kidney", "ផ្នែកទី ២": a break between questions. */
const SECTION_HEADER = /^(?:section|part|chapter|unit|topic|lesson|module|ផ្នែក(?:ទី)?|ជំពូក(?:ទី)?|មេរៀន(?:ទី)?)\s*(?:[0-9០-៩]{1,3}|[ivxlc]{1,6})\b\s*(?:[:.)\-–—]\s*.*)?$/iu
/** "II. CELL BIOLOGY", "IV - GENETICS": a roman-numbered title in capitals. */
const ROMAN_TITLE = /^(?:[IVX]{1,4})\s*[.)\-–—:]\s*[^a-z]{3,}$/u
/** Instructions, headings and form fields that must never become part of a question. */
const NOISE_LINE =
  /^(?:(?:name|student(?:'s)?\s+name|date|class|section|score|marks?|id|roll\s*no|teacher|time(?:\s+allowed)?|duration|ឈ្មោះ|ថ្ងៃទី|ថ្នាក់|ពិន្ទុ)\s*[:：៖]?\s*(?:_{2,}|\.{3,}|…)\s*$|(?:general\s+)?(?:instructions?|directions?)\s*[:：៖]|(?:choose|select|circle|tick|pick|mark)\s+(?:the\s+)?(?:best|correct|right|one)\s+(?:answer|option|choice)s?\s+(?:for|to|in)\s+(?:each|all|every|the following)\b|answer\s+all\s+(?:the\s+)?questions\b|read\s+(?:each|all)\s+questions?\s+carefully\b|(?:សូម|ចូរ)(?:ជ្រើសរើស|គូស)(?:ចម្លើយ)?.*(?:ខាងក្រោម|នីមួយៗ|ទាំងអស់))/iu
/** "Questions 5–7 refer to the following case:" — a stem shared by several questions. */
const CASE_INTRO =
  /^(?:[^0-9០-៩]*?\b)?(?:questions?|items?|q\.?|nos?\.?|សំណួរ(?:ទី)?)\s*\(?([0-9០-៩]{1,4})\)?\s*(?:-|–|—|to|through|and|&|ដល់)\s*\(?([0-9០-៩]{1,4})\)?(?![0-9០-៩])(.*)$/iu
/** Words that say a range of questions shares a description. */
const CASE_WORDS = /\b(?:refer|based on|use|read|following|case|passage|scenario|vignette|stem|below|above|information|data)\b|ផ្អែក|ខាងក្រោម|អត្ថបទ|ករណី/iu
/** "Explanation:" written on the answer line: "Answer: C) Proglottid Explanation: …". */
const INLINE_EXPLANATION = /\s+(?:explanation|explain|rationale|reason|solution|ការពន្យល់|ពន្យល់)\s*[:：៖]\s*/iu
/** A question line that ends with option A: "… differs from H. nana by having: A) Larger size". */
const QUESTION_THEN_A = /^(.*?[?:：…])\s+([(\[]?A\s*[).\]]\s+.+)$/u

/** "Answer key", "Answers:", "Key – Section 2", "ចម្លើយ": the start of an answer key. */
const ANSWER_KEY_HEADER =
  /^(?:answer\s*keys?|answers?|keys?|correct\s+answers|solutions?|ចម្លើយ(?:ត្រឹមត្រូវ)?)(?:\s*(?:for|to|of|[-–—])?\s*(?:the\s+)?(?:section|part|chapter|test|quiz|exam)\s*[0-9IVX០-៩]*)?\s*[:：៖]?\s*(.*)$/iu
/** "1. B", "1-B", "1) b", "១. ខ" — one entry of an answer key. */
const KEY_ENTRY = /([0-9០-៩]{1,4})\s*[.)\]:：៖\-–—=]?\s*\(?([A-Ha-hកខគឃងច])\)?(?![\p{L}])/gu
const ONLY_NUMBER = /^\(?([0-9០-៩]{1,4})[.)]?$/u
const ONLY_LETTER = /^\(?([A-Ha-hកខគឃងច])[.)]?$/u
/** A line made only of answer-key entries ("1.C 2.B 3.D"): an answer key even without a header. */
const KEY_LINE = /^(?:\s*[0-9០-៩]{1,4}\s*[.)\]:：៖\-–—=]?\s*\(?[A-Ha-hកខគឃងច]\)?[,;]?){3,}\s*$/u

/** "Figure 2", "the table below", "the image above", "រូបភាព": the question needs a picture. */
const NEEDS_PICTURE =
  /\b(?:fig(?:ure|\.)?\s*\d|(?:the|this|following|above|below|given|attached)\s+(?:figure|diagram|image|picture|graph|chart|table|photo|illustration|x-?ray|ecg|map)|(?:figure|diagram|image|picture|graph|chart|table|photo|illustration)\s+(?:above|below|shown|given)|shown\s+(?:above|below|in the))\b|រូបភាព|តារាងខាងក្រោម|ក្រាហ្វ/iu

/** True/False answers and the two options they become. */
const TF_ANSWER = /^\(?(t|f|true|false|ត្រូវ|ខុស|ពិត|មិនពិត)\)?\.?$/iu
const TF_HINT = /\b(?:true\s*(?:or|\/)\s*false|t\s*\/\s*f)\b|ត្រូវ\s*(?:ឬ|\/)\s*ខុស|ពិត\s*(?:ឬ|\/)\s*មិនពិត/iu

function newBlock(number: number | undefined, text: string, section: number, sep?: string): Block {
  return { number, sep, section, qLines: text ? [text] : [], opts: [] }
}

/** Drops chatter lines ("Here are your questions:") from the text that becomes an unnumbered question. */
function questionFromPending(pending: string[]): string {
  const kept = pending.length > 1 ? pending.filter((l, i) => i === pending.length - 1 || !/[:：៖]$/.test(l)) : pending
  return kept.join(" ").trim()
}

const isKhmer = (s: string) => /[ក-៿]/.test(s)

/** A block with no options but a True/False answer or hint becomes a two-option question. */
function trueFalseOptions(b: Block): boolean {
  if (b.opts.length > 0) return false
  const q = b.qLines.join(" ")
  const ans = b.answerRaw?.trim() ?? ""
  if (!TF_ANSWER.test(ans) && !TF_HINT.test(q)) return false
  const khmer = isKhmer(q)
  b.opts = (khmer ? ["ត្រូវ", "ខុស"] : ["True", "False"]).map((text) => ({ text, marked: false, bold: false }))
  if (ans) {
    const isTrue = /^\(?(t|true|ត្រូវ|ពិត)\)?\.?$/iu.test(ans)
    b.answerRaw = isTrue ? "A" : "B"
  }
  b.qLines = b.qLines.map((l) => l.replace(/\s*\(?\b(?:true\s*(?:or|\/)\s*false|t\s*\/\s*f)\b\)?\s*[:.]?\s*$/i, "").trim())
  return true
}

function toDraft(b: Block): McqDraft {
  const notes: DraftNote[] = []
  if (trueFalseOptions(b)) notes.push("trueFalse")
  let q = b.qLines.join(" ").replace(/\s+/g, " ").trim()
  if (b.stem) {
    q = `${b.stem}<br><br>${q}`
    notes.push("sharedStem")
  }
  const opts = b.opts.map((o) => o.text)
  const problems: Problem[] = []
  let answer: number | null = null
  const raw = b.answerRaw?.trim() ?? ""

  const several = raw ? multipleAnswerIndexes(raw, opts.length) : null
  if (raw && !several) {
    const idx = resolveAnswer(raw, opts)
    if (idx >= 0) answer = idx
  }
  if (answer === null && !raw) {
    // ✓, * or (correct) on exactly one option.
    const marked = b.opts.map((o, i) => (o.marked ? i : -1)).filter((i) => i >= 0)
    if (marked.length === 1) answer = marked[0]
  }
  let ambiguous = false
  if (answer === null && !raw) {
    // Bold (or underlined / highlighted / coloured, from Word) on exactly one option.
    const bold = b.opts.map((o, i) => (o.bold ? i : -1)).filter((i) => i >= 0)
    if (bold.length === 1 && b.opts.length > 1) answer = bold[0]
    else if (bold.length > 1 && bold.length < b.opts.length) ambiguous = true
    const marked = b.opts.filter((o) => o.marked).length
    if (marked > 1) ambiguous = true
  }

  if (!q) problems.push({ code: "noQuestion" })
  if (opts.length < 2) problems.push({ code: "fewOptions" })
  else if (answer === null) {
    if (several) problems.push({ code: "multipleAnswers", answer: raw })
    else if (raw) problems.push({ code: "answerUnmatched", answer: raw })
    else if (ambiguous) problems.push({ code: "ambiguousMarks" })
    else problems.push({ code: "noAnswer" })
  }
  if (NEEDS_PICTURE.test(q)) notes.push("needsPicture")
  if (opts.some(isAnchoredOption)) notes.push("keepOrder")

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
    ...(notes.length ? { notes } : {}),
  }
}

/** Reads the plain-text MCQ format. Items without options are returned in `skipped`. */
export function parseMcqTextDetailed(text: string): { items: McqDraft[]; skipped: SkippedItem[] } {
  const lines = stripFences(normalizePaste(text)).split("\n")
  const blocks: Block[] = []
  let cur: Block | null = null
  let last: Field | null = null
  let blank = false
  let pending: string[] = []
  let section = 0
  let lastNumber = 0
  // Answer keys: entries by section (a new section when the key's numbering restarts).
  let keyMode = false
  let keySection = 0
  let keyLast = 0
  let keyPendingNumber: number | null = null
  const key = new Map<string, string>()
  // Case stems shared by a range of questions.
  let caseStem: { from: number; to: number; lines: string[] } | null = null
  let collectingCase = false

  const finish = () => {
    if (cur && (cur.number !== undefined || cur.opts.length > 0 || cur.qLines.length > 0)) blocks.push(cur)
    cur = null
    last = null
  }

  const addOption = (o: { text: string; marked: boolean }, bold: boolean) => {
    if (!cur) return
    cur.opts.push({ text: o.text, marked: o.marked, bold })
    last = "opt"
  }

  const addKeyEntry = (n: number, letter: string) => {
    if (n <= keyLast && n === 1) keySection++
    keyLast = n
    key.set(`${keySection}:${n}`, letter)
  }

  const startQuestion = (number: number | undefined, qText: string, sep?: string) => {
    finish()
    if (number !== undefined) {
      if (number === 1 && lastNumber > 1) section++
      lastNumber = number
    }
    const { question, options } = splitQuestionAndOptions(qText)
    cur = newBlock(number, question, section, sep)
    if (caseStem && number !== undefined && number >= caseStem.from && number <= caseStem.to) {
      cur.stem = caseStem.lines.join(" ").trim()
    }
    collectingCase = false
    last = "q"
    blank = false
    pending = []
    for (const optLine of options) {
      const o = matchOption(optLine)
      if (o) addOption(o, false)
    }
  }

  for (const raw of lines) {
    if (isContinueMarker(raw)) {
      blank = true
      continue
    }
    const { text, bold, bullet } = cleanLine(raw)
    if (!text || isRule(text)) {
      blank = true
      continue
    }

    // Headings and instructions end the current question and are never part of one.
    if (SECTION_HEADER.test(text) || (ROMAN_TITLE.test(text) && !(cur && cur.opts.length === 0 && last === "q"))) {
      finish()
      if (blocks.length > 0) section++
      lastNumber = 0
      pending = []
      blank = true
      continue
    }
    if (NOISE_LINE.test(text) && !(cur && last === "q" && cur.opts.length === 0 && cur.qLines.length === 0)) {
      if (cur && last !== "q") finish()
      pending = []
      blank = true
      continue
    }

    // An answer key: "Answer key" then "1. B  2. C …", "1-B, 2-C", or a table (1 / B / 2 / C …).
    const keyHeader = text.match(ANSWER_KEY_HEADER)
    // A bare "Answer:" (value on the next line) inside a question is that question's answer, not a key.
    const bareAnswerLabel = /^(?:answer|ans|ចម្លើយ)\s*[:：៖]?\s*$/iu.test(text) && cur !== null && cur.opts.length > 0 && cur.answerRaw === undefined
    const keyHeaderOk =
      keyHeader !== null &&
      !bareAnswerLabel &&
      (keyHeader[1] === "" ||
        KEY_LINE.test(toAsciiDigits(keyHeader[1])) ||
        ([...toAsciiDigits(keyHeader[1]).matchAll(KEY_ENTRY)].length > 1 && !/[a-z]{3,}/i.test(keyHeader[1].replace(KEY_ENTRY, ""))))
    if (keyHeaderOk && blocks.length + (cur ? 1 : 0) > 0) {
      finish()
      if (keyMode || key.size > 0) {
        keySection++
        keyLast = 0
      }
      keyMode = true
      keyPendingNumber = null
      for (const m of toAsciiDigits(keyHeader[1]).matchAll(KEY_ENTRY)) addKeyEntry(Number(m[1]), m[2])
      continue
    }
    if (!keyMode && KEY_LINE.test(toAsciiDigits(text)) && blocks.length + (cur ? 1 : 0) > 0 && !(cur && cur.opts.length === 0)) {
      finish()
      keyMode = true
    }
    if (keyMode) {
      const t = toAsciiDigits(text)
      const num = t.match(ONLY_NUMBER)
      const letter = t.match(ONLY_LETTER)
      if (num) {
        keyPendingNumber = Number(num[1])
        continue
      }
      if (letter && keyPendingNumber !== null) {
        addKeyEntry(keyPendingNumber, letter[1])
        keyPendingNumber = null
        continue
      }
      const entries = [...t.matchAll(KEY_ENTRY)]
      if (entries.length > 0 && !/[a-z]{4,}/i.test(t.replace(KEY_ENTRY, ""))) {
        for (const m of entries) addKeyEntry(Number(m[1]), m[2])
        continue
      }
      keyMode = false
      keyPendingNumber = null
    }

    // "Questions 5–7 refer to the following case:" — collect the case until the next question.
    const caseIntro = text.match(CASE_INTRO)
    if (caseIntro && CASE_WORDS.test(text) && !matchLabel(text, LABELS.answer)) {
      finish()
      const from = Number(toAsciiDigits(caseIntro[1]))
      const to = Number(toAsciiDigits(caseIntro[2]))
      if (to >= from && to - from < 50) {
        const rest = (caseIntro[3] ?? "").replace(/^[^:：៖]*[:：៖]\s*/, "").trim()
        caseStem = { from, to, lines: rest ? [rest] : [] }
        collectingCase = true
        pending = []
        continue
      }
    }

    const start = matchQuestionStart(text)
    // "1) Berlin" under a question can be an option numbered 1–8 rather than question 1.
    const numbered = matchNumberedLine(text)
    if (start && numbered && cur && cur.answerRaw === undefined && (last === "q" || last === "opt") && cur.qLines.length > 0) {
      const numericCount = cur.optSep !== undefined ? cur.opts.length : 0
      const continuesOptions =
        cur.optSep !== undefined
          ? numbered.sep === cur.optSep && numbered.n === numericCount + 1
          : cur.opts.length === 0 && numbered.n === 1
      if (continuesOptions && !/[?:：]\s*$/.test(numbered.text)) {
        cur.optSep = numbered.sep
        addOption({ text: numbered.text, marked: false }, bold)
        blank = false
        continue
      }
    }
    if (start) {
      startQuestion(start.number, start.text, start.sep)
      continue
    }

    // "Q: What is …" / "Question: …" without a number.
    const unnumbered = matchLabel(text, ["question", "q", "សំណួរ"])
    if (unnumbered) {
      startQuestion(undefined, unnumbered)
      continue
    }

    if (cur) {
      const answer = matchLabel(text, LABELS.answer)
      if (answer !== null && (cur.opts.length > 0 || answer.length <= 6 || TF_ANSWER.test(answer))) {
        const inline = answer.match(INLINE_EXPLANATION)
        if (inline && inline.index !== undefined) {
          cur.answerRaw = answer.slice(0, inline.index).trim()
          cur.explanation = answer.slice(inline.index + inline[0].length).trim()
          last = "explanation"
        } else {
          cur.answerRaw = answer
          last = "answer"
        }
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
          // "Solution: (b)" is the answer, not an explanation.
          if (field === "explanation" && cur.answerRaw === undefined && /^\(?[A-Ha-h]\)?\.?$/.test(value)) {
            cur.answerRaw = value
            last = "answer"
          } else {
            ;(cur as unknown as Record<string, string>)[field] = value
            last = field
          }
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
        const q = questionFromPending(pending)
        finish()
        cur = newBlock(undefined, q, section)
        if (caseStem && collectingCase) collectingCase = false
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

    // i) ii) iii) iv) options.
    const roman = matchRomanOption(text)
    if (roman && cur && cur.qLines.length > 0 && cur.answerRaw === undefined && roman.index === cur.opts.length) {
      addOption({ text: roman.text, marked: false }, bold)
      blank = false
      continue
    }

    // Bulleted lines under a question (Word or PowerPoint lists) are its options.
    if (bullet && cur && cur.qLines.length > 0 && cur.answerRaw === undefined && (last === "q" || last === "opt")) {
      const marked = /\s*(?:[✓✔✅☑]|\(correct\)|\*)\s*$/u.test(text)
      addOption({ text: text.replace(/\s*(?:[✓✔✅☑]|\(correct\)|\*)\s*$/u, "").trim(), marked }, bold)
      blank = false
      continue
    }

    // Plain text.
    if (collectingCase && caseStem) {
      caseStem.lines.push(text)
    } else if (cur && last === "q" && cur.opts.length === 0) {
      const split = text.match(QUESTION_THEN_A)
      if (split) {
        // Option A written at the end of the question's last line.
        cur.qLines.push(split[1])
        for (const line of splitInlineOptions(split[2])) {
          const o = matchOption(line)
          if (o && o.index === cur.opts.length) addOption(o, false)
        }
      } else cur.qLines.push(text)
    } else if (cur && last === "opt" && !blank && cur.number !== undefined && cur.answerRaw === undefined) {
      // A long option wrapped onto the next line (numbered documents, e.g. PDFs).
      const opt = cur.opts[cur.opts.length - 1]
      opt.text = `${opt.text} ${text}`.trim()
    } else if (cur && !blank && last && last !== "q" && last !== "opt") {
      const record = cur as unknown as Record<string, string>
      const inline = last === "answer" ? text.match(INLINE_EXPLANATION) : null
      if (inline && inline.index !== undefined) {
        // A wrapped answer with "Explanation:" in the middle of the next line.
        cur.answerRaw = `${cur.answerRaw ?? ""} ${text.slice(0, inline.index)}`.trim()
        cur.explanation = text.slice(inline.index + inline[0].length).trim()
        last = "explanation"
      } else {
        const field = last === "answer" ? "answerRaw" : last
        record[field] = `${record[field] ?? ""} ${text}`.trim()
      }
    } else {
      if (blank) pending = []
      pending.push(text)
    }
    blank = false
  }
  finish()

  // Apply an answer key to questions that have no answer of their own.
  if (key.size > 0) {
    const keySections = new Set([...key.keys()].map((k) => k.split(":")[0])).size
    const blockSections = new Set(blocks.map((b) => b.section)).size
    for (const b of blocks) {
      if (b.number === undefined || b.answerRaw !== undefined || b.opts.some((o) => o.marked)) continue
      const sectionKey = keySections > 1 && keySections === blockSections ? b.section : 0
      const letter = key.get(`${sectionKey}:${b.number}`)
      if (letter) b.answerRaw = letter
    }
  }

  const items: McqDraft[] = []
  const skipped: SkippedItem[] = []
  for (const b of blocks) {
    const draft = toDraft(b)
    if (draft.opts.length === 0) {
      // Essay, matching or fill-in items: not multiple choice.
      if (draft.q) skipped.push({ ...(draft.number !== undefined ? { number: draft.number } : {}), text: draft.q })
      continue
    }
    items.push(draft)
  }
  return { items, skipped }
}

/** Reads the plain-text MCQ format (multiple-choice items only). */
export function parseMcqText(text: string): McqDraft[] {
  return parseMcqTextDetailed(text).items
}

const str = (v: unknown): string | undefined => {
  if (typeof v === "string") return v.trim() || undefined
  if (typeof v === "number") return String(v)
  return undefined
}

const get = (o: unknown, path: string[]): unknown =>
  path.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o)

const OPTION_TEXT_KEYS = ["text", "answer", "option", "value", "label", "content", "title", "choice"]
const CORRECT_KEYS = ["correct", "isCorrect", "is_correct", "isAnswer", "right", "correctAnswer", "is_right"]

/**
 * Google Forms (API / Apps Script exports): { title, questionItem: { question: { choiceQuestion:
 * { options: [{ value }] }, grading: { correctAnswers: { answers: [{ value }] } } } } }.
 */
function fromGoogleForms(o: Record<string, unknown>): Record<string, unknown> | null {
  const question = get(o, ["questionItem", "question"]) as Record<string, unknown> | undefined
  const options = get(question, ["choiceQuestion", "options"]) ?? get(o, ["choices"])
  if (!question || !Array.isArray(options)) return null
  const correct = get(question, ["grading", "correctAnswers", "answers"])
  const answers = Array.isArray(correct) ? correct.map((a) => str(get(a, ["value"]))).filter(Boolean) : []
  return {
    question: o.title ?? o.description,
    options: options.map((x) => get(x, ["value"]) ?? x),
    ...(answers.length === 1 ? { answer: answers[0] } : answers.length > 1 ? { answer: answers.join(", "), __multiple: true } : {}),
    explanation: get(question, ["grading", "whenRight", "text"]) ?? get(question, ["grading", "generalFeedback", "text"]),
  }
}

/** One MCQ from a JSON object, accepting the usual key names and Kahoot / Google Forms shapes. */
export function mcqFromJson(item: unknown): McqDraft {
  let o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
  o = fromGoogleForms(o) ?? o
  const q = str(o.q ?? o.question ?? o.text ?? o.prompt ?? o.stem ?? o.title) ?? ""
  let rawOpts = o.opts ?? o.options ?? o.choices ?? o.answers ?? o.alternatives
  // { "A": "Berlin", "B": "Paris" } → ["Berlin", "Paris"]
  if (rawOpts && typeof rawOpts === "object" && !Array.isArray(rawOpts)) {
    const entries = Object.entries(rawOpts as Record<string, unknown>)
    entries.sort(([a], [b]) => letterIndex(a) - letterIndex(b))
    rawOpts = entries.map(([, v]) => v)
  }
  // Kahoot-like: [{ answer: "Paris", correct: true }]
  const flagged: number[] = []
  const opts = Array.isArray(rawOpts)
    ? rawOpts
        .map((x, i) => {
          if (x && typeof x === "object") {
            const r = x as Record<string, unknown>
            if (CORRECT_KEYS.some((k) => r[k] === true || r[k] === 1 || r[k] === "true")) flagged.push(i)
            return str(OPTION_TEXT_KEYS.map((k) => r[k]).find((v) => typeof v === "string" || typeof v === "number")) ?? ""
          }
          return str(x) ?? ""
        })
        // Options written as "A) Berlin" lose the letter.
        .map((t) => matchOption(t)?.text ?? t)
    : []
  // Keep indexes aligned with the flags before dropping empty options.
  const keep = opts.map((t, i) => (t !== "" ? i : -1)).filter((i) => i >= 0)
  const cleanOpts = keep.map((i) => opts[i])
  const flaggedClean = flagged.map((i) => keep.indexOf(i)).filter((i) => i >= 0)

  const rawAnswer = o.answer ?? o.correctAnswer ?? o.correct_answer ?? o.correct ?? o.ans ?? o.key ?? o.solution
  let answer: number | null = null
  let answerText: string | undefined
  let several = Boolean(o.__multiple) || flaggedClean.length > 1
  if (flaggedClean.length === 1) answer = flaggedClean[0]
  else if (typeof rawAnswer === "number" && Number.isInteger(rawAnswer)) {
    // The app's own format: a 0-based index.
    answer = rawAnswer >= 0 && rawAnswer < cleanOpts.length ? rawAnswer : null
    answerText = String(rawAnswer)
  } else if (Array.isArray(rawAnswer) && rawAnswer.length > 1) {
    several = true
    answerText = rawAnswer.map(String).join(", ")
  } else if (typeof rawAnswer === "string" && rawAnswer.trim()) {
    answerText = rawAnswer
    if (multipleAnswerIndexes(rawAnswer, cleanOpts.length)) several = true
    else {
      const idx = resolveAnswer(rawAnswer, cleanOpts)
      answer = idx >= 0 ? idx : null
    }
  } else if (Array.isArray(rawAnswer) && rawAnswer.length === 1) {
    const only = rawAnswer[0]
    answerText = String(only)
    const idx = typeof only === "number" ? (only >= 0 && only < cleanOpts.length ? only : -1) : resolveAnswer(String(only), cleanOpts)
    answer = idx >= 0 ? idx : null
  }
  const problems: Problem[] = []
  if (!q) problems.push({ code: "noQuestion" })
  if (cleanOpts.length < 2) problems.push({ code: "fewOptions" })
  else if (answer === null) {
    if (several) problems.push({ code: "multipleAnswers", answer: answerText ?? flaggedClean.map((i) => "ABCDEFGH"[i]).join(", ") })
    else problems.push(answerText ? { code: "answerUnmatched", answer: answerText } : { code: "noAnswer" })
  }
  const explanation = str(o.explanation ?? o.explain ?? o.reason ?? o.rationale ?? o.feedback)
  const easy = str(o.easy ?? o.tip ?? o.hint)
  const keywords = Array.isArray(o.keywords) ? o.keywords.map(String).join(", ") : str(o.keywords)
  const memory = str(o.memory ?? o.mnemonic)
  const num = typeof o.number === "number" ? o.number : typeof o.id === "number" ? o.id : undefined
  const notes: DraftNote[] = []
  if (NEEDS_PICTURE.test(q)) notes.push("needsPicture")
  if (cleanOpts.some(isAnchoredOption)) notes.push("keepOrder")
  return {
    ...(num !== undefined ? { number: num } : {}),
    q,
    opts: cleanOpts,
    answer,
    ...(explanation ? { explanation } : {}),
    ...(easy ? { easy } : {}),
    ...(keywords ? { keywords } : {}),
    ...(memory ? { memory } : {}),
    problems,
    ...(notes.length ? { notes } : {}),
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
        objects.every(
          (x) =>
            !("opts" in x || "options" in x || "choices" in x || "answers" in x || "questionItem" in x) &&
            ("word" in x || "a" in x || "meaning" in x || "term" in x || "definition" in x)
        )
      ) {
        return { items: [], warnings: ["looksLikeListening"], format: "json" }
      }
      if (json.repaired) warnings.push("jsonRepaired")
      const items = objects.map(mcqFromJson)
      if (items.length === 0) warnings.push("nothingFound")
      return { items, warnings, format: "json" }
    }
  }

  const { items, skipped } = parseMcqTextDetailed(text)
  if (items.length === 0) {
    warnings.push(/^\s*(?:\*\*)?(?:title|passage)\s*[:：]/im.test(text) ? "looksLikeReading" : "nothingFound")
  }
  return { items, warnings, format: items.length > 0 ? "text" : "none", ...(skipped.length ? { skipped } : {}) }
}
