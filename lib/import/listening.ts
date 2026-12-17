// Forgiving word-card (listening) reader. Text format:
//
//   1. Word: benevolent
//   Answer: kind and generous
//   Tip: "A benevolent king helped the poor."
//
// Also: "benevolent - kind and generous" one per line, a plain list of words,
// or JSON. Images can't come from text, which is fine (they're optional).

import type { ListeningDraft, ParseResult, Problem, WarningCode } from "./types"
import { readJson, looksLikeJson } from "./json-repair"
import {
  LABELS,
  cleanLine,
  isContinueMarker,
  isRule,
  matchLabel,
  matchQuestionStart,
  normalizePaste,
  stripFences,
} from "./text-utils"

const WORD_LABELS = ["word", "term", "vocabulary", "vocab", "phrase", "front", "q", "ពាក្យ"] as const
const MEANING_LABELS = [
  "meaning",
  "definition",
  "translation",
  "answer",
  "ans",
  "back",
  "a",
  "អត្ថន័យ",
  "និយមន័យ",
  "ការបកប្រែ",
  "ចម្លើយ",
] as const

/** "word - meaning", "word – meaning", "word = meaning", "word: meaning" → [word, meaning]. */
export function splitWordAndMeaning(line: string): [string, string] | null {
  const m = line.match(/^(.+?)\s+[-–—=]\s+(.+)$/) ?? line.match(/^([^:：៖]{1,60})[:：៖]\s+(.+)$/)
  if (!m) return null
  const word = m[1].trim()
  const meaning = m[2].trim()
  if (!word || !meaning) return null
  return [word, meaning]
}

interface Card {
  number?: number
  q: string
  a?: string
  easy?: string
  keywords?: string
  memory?: string
}

type Field = "q" | "a" | "easy" | "keywords" | "memory"

function toDraft(c: Card): ListeningDraft {
  let { q, a } = c
  if (!a && q) {
    const split = splitWordAndMeaning(q)
    if (split) [q, a] = split
  }
  const problems: Problem[] = []
  if (!q.trim()) problems.push({ code: "noWord" })
  return {
    ...(c.number !== undefined ? { number: c.number } : {}),
    q: q.trim(),
    ...(a ? { a: a.trim() } : {}),
    ...(c.easy ? { easy: c.easy } : {}),
    ...(c.keywords ? { keywords: c.keywords } : {}),
    ...(c.memory ? { memory: c.memory } : {}),
    problems,
  }
}

export function parseListeningText(text: string): ListeningDraft[] {
  const lines = stripFences(normalizePaste(text)).split("\n")
  const cards: Card[] = []
  let cur: Card | null = null
  let last: Field | null = null
  let blank = false
  let pending: string[] = []
  let sawLabels = false

  const finish = () => {
    if (cur && (cur.q || cur.a)) cards.push(cur)
    cur = null
    last = null
  }

  for (const raw of lines) {
    if (isContinueMarker(raw)) {
      blank = true
      continue
    }
    const { text } = cleanLine(raw)
    if (!text || isRule(text)) {
      blank = true
      continue
    }

    const start = matchQuestionStart(text)
    if (start) {
      finish()
      const word = matchLabel(start.text, WORD_LABELS)
      cur = { number: start.number, q: word ?? start.text }
      last = "q"
      blank = false
      pending = []
      continue
    }

    const word = matchLabel(text, WORD_LABELS)
    if (word !== null) {
      sawLabels = true
      // "Word:" right after a bare number line ("1.") fills that card.
      if (cur && !cur.q) cur.q = word
      else {
        finish()
        cur = { q: word }
      }
      last = "q"
      blank = false
      pending = []
      continue
    }

    const meaning = matchLabel(text, MEANING_LABELS)
    if (meaning !== null && (cur || pending.length > 0)) {
      sawLabels = true
      if (!cur || cur.a !== undefined) {
        finish()
        cur = { q: pending.join(" ") }
        pending = []
      }
      cur.a = meaning
      last = "a"
      blank = false
      continue
    }

    if (cur) {
      let matched = false
      for (const [field, labels] of [
        ["keywords", LABELS.keywords],
        ["memory", LABELS.memory],
        ["easy", LABELS.tip],
        ["easy", LABELS.explanation],
      ] as const) {
        const value = matchLabel(text, labels)
        if (value !== null) {
          cur[field] = cur[field] ? `${cur[field]}<br>${value}` : value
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

    // Plain text.
    if (cur && !blank && last === "q" && cur.a === undefined && cur.q) {
      // "1. benevolent" then the meaning on the next line.
      cur.a = text
      last = "a"
    } else if (cur && !blank && last && last !== "q") {
      cur[last] = `${cur[last] ?? ""} ${text}`.trim()
    } else if (splitWordAndMeaning(text)) {
      finish()
      const [q, a] = splitWordAndMeaning(text)!
      cards.push({ q, a })
    } else {
      finish()
      if (blank) pending = []
      pending.push(text)
    }
    blank = false
  }
  finish()

  // A plain list of words, one per line, with nothing else: each line is a card.
  if (cards.length === 0 && !sawLabels) {
    const words = lines.map((l) => cleanLine(l).text).filter((l) => l && !isRule(l) && !isContinueMarker(l))
    if (words.length > 0 && words.every((w) => w.length <= 60 && !/[:：៖]$/.test(w))) {
      return words.map((q) => toDraft({ q }))
    }
  }
  return cards.map(toDraft)
}

const str = (v: unknown): string | undefined => {
  if (typeof v === "string") return v.trim() || undefined
  if (typeof v === "number") return String(v)
  return undefined
}

export function listeningFromJson(item: unknown): ListeningDraft {
  const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
  const q = str(o.q ?? o.word ?? o.term ?? o.question ?? o.front) ?? ""
  const a = str(o.a ?? o.answer ?? o.meaning ?? o.definition ?? o.translation ?? o.back)
  const easy = str(o.easy ?? o.tip ?? o.example ?? o.hint)
  const keywords = Array.isArray(o.keywords) ? o.keywords.map(String).join(", ") : str(o.keywords)
  const memory = str(o.memory ?? o.mnemonic)
  const num = typeof o.number === "number" ? o.number : undefined
  return {
    ...(num !== undefined ? { number: num } : {}),
    q,
    ...(a ? { a } : {}),
    ...(easy ? { easy } : {}),
    ...(keywords ? { keywords } : {}),
    ...(memory ? { memory } : {}),
    problems: q ? [] : [{ code: "noWord" }],
  }
}

export function parseListening(text: string): ParseResult<ListeningDraft> {
  const warnings: WarningCode[] = []
  if (!text || !text.trim()) return { items: [], warnings: ["empty"], format: "none" }

  if (looksLikeJson(text)) {
    const json = readJson(text)
    if (json.items) {
      const objects = json.items.filter((x) => x && typeof x === "object") as Record<string, unknown>[]
      if (objects.length > 0 && objects.every((x) => "content" in x || "passage" in x)) {
        return { items: [], warnings: ["looksLikeReading"], format: "json" }
      }
      if (objects.length > 0 && objects.every((x) => Array.isArray(x.opts ?? x.options ?? x.choices))) {
        return { items: [], warnings: ["looksLikeMcq"], format: "json" }
      }
      if (json.repaired) warnings.push("jsonRepaired")
      const items = objects.map(listeningFromJson)
      if (items.length === 0) warnings.push("nothingFound")
      return { items, warnings, format: "json" }
    }
  }

  // Text that is clearly A/B/C/D questions doesn't belong here.
  const optionLines = (text.match(/^\s*[(\[]?[A-D]\s*[).\]]\s+\S/gm) ?? []).length
  if (optionLines >= 4 && /^\s*(?:\*\*)?(?:correct\s+)?answer\s*[:：]\s*\(?[A-D]\b/im.test(text)) {
    return { items: [], warnings: ["looksLikeMcq"], format: "text" }
  }

  const items = parseListeningText(text)
  if (items.length === 0) warnings.push("nothingFound")
  return { items, warnings, format: items.length > 0 ? "text" : "none" }
}
