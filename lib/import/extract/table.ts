// Spreadsheet question banks (Excel, Google Sheets, CSV/TSV, Kahoot and Quizizz
// templates) → the simple text format the parser reads, so they share the same preview,
// fixes and checks. Columns are found by their header in any order (English and Khmer
// names); without a header, a 6+ column layout (Question, A, B, C, D, Answer…) is assumed
// and the preview says so.

import type { ImportKind } from "../types"
import { matchOption, letterIndex } from "../text-utils"

export type TableFailure = "tableNotUnderstood" | "readingTable"

export interface TableText {
  text: string
  /** True when there was no header row and the columns were guessed. */
  guessed: boolean
  rows: number
}

type Role =
  | { kind: "question" }
  | { kind: "option"; index: number }
  | { kind: "options" }
  | { kind: "answer" }
  | { kind: "explanation" }
  | { kind: "tip" }
  | { kind: "keywords" }
  | { kind: "memory" }
  | { kind: "number" }
  | { kind: "word" }
  | { kind: "meaning" }

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    .replace(/\s+[-–—]\s+.*$/, "") // "Question - max 120 characters", "Correct answer(s) - choose at least one"
    .replace(/\(.*?\)|\s+/g, (m) => (m.trim() ? "" : " "))
    .replace(/[:*#.]/g, (m) => (m === "#" ? "#" : ""))
    .trim()

const KHMER_LETTERS = ["ក", "ខ", "គ", "ឃ", "ង", "ច"]

/** What a header cell means, or null. */
export function headerRole(cell: string): Role | null {
  const h = norm(cell)
  if (!h) return null
  if (/^(?:no|#|number|num|n°|q ?no|item ?no|sl|s\/n|ល\.?រ|លេខ|លេខរៀង)$/.test(h)) return { kind: "number" }
  if (/^(?:q|question|questions|question text|stem|prompt|item|statement|problem|សំណួរ|សំនួរ)$/.test(h) || /^question\b/.test(h)) return { kind: "question" }
  if (/^(?:options|choices|answers? list|alternatives|ជម្រើស|ចម្លើយជម្រើស)$/.test(h)) return { kind: "options" }
  // "A", "Option A", "Choice 1", "Answer 1" (Kahoot), "Opt. b", "ជម្រើស ក"
  const opt = h.match(/^(?:option|opt|choice|answer|ans|alternative|alt|distractor|ជម្រើស|ចម្លើយ)?\s*[-_ ]?([a-h]|[1-8]|[កខគឃងច])$/u)
  if (opt) {
    const v = opt[1]
    const index = /\d/.test(v) ? Number(v) - 1 : letterIndex(v) >= 0 ? letterIndex(v) : KHMER_LETTERS.indexOf(v)
    if (index >= 0) return { kind: "option", index }
  }
  if (/^(?:answer|answers|correct|correct answers?|correct option|correct choice|right answer|key|answer key|ans|solution|correct answer\(s\)|ចម្លើយ|ចម្លើយត្រឹមត្រូវ|ចម្លើយពិត)$/.test(h)) return { kind: "answer" }
  if (/^(?:explanation|explanations|rationale|reason|feedback|note|notes|justification|ការពន្យល់|ពន្យល់|ហេតុផល)$/.test(h)) return { kind: "explanation" }
  if (/^(?:tip|tips|hint|easy|simple explanation|គន្លឹះ)$/.test(h)) return { kind: "tip" }
  if (/^(?:keywords?|key words?|ពាក្យគន្លឹះ)$/.test(h)) return { kind: "keywords" }
  if (/^(?:memory|memory tip|mnemonic|ចំណាំ)$/.test(h)) return { kind: "memory" }
  if (/^(?:word|term|vocabulary|vocab|front|ពាក្យ|វាក្យសព្ទ)$/.test(h)) return { kind: "word" }
  if (/^(?:meaning|definition|translation|back|អត្ថន័យ|និយមន័យ|ការបកប្រែ)$/.test(h)) return { kind: "meaning" }
  return null
}

const clean = (s: string | undefined) => (s ?? "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim()

/** Splits an "Options" cell: "Paris; London; Rome", "A) Paris B) London", or one per line. */
function splitOptionsCell(cell: string): string[] {
  const lines = cell.split(/\r?\n|;|\|/).map((s) => s.trim()).filter(Boolean)
  if (lines.length > 1) return lines.map((l) => matchOption(l)?.text ?? l)
  const inline = cell.split(/\s+(?=[(\[]?[A-H][).\]]\s)/).map((s) => s.trim()).filter(Boolean)
  return inline.length > 1 ? inline.map((l) => matchOption(l)?.text ?? l) : [cell.trim()].filter(Boolean)
}

/** A plausible answer cell: a letter, a number 1–8, "A, C", T/F, or text. */
const ANSWER_LIKE = /^\(?(?:[A-Ha-h]|[1-8]|[កខគឃងច]|true|false|t|f)\)?\.?(?:\s*(?:,|&|and)\s*\(?[A-Ha-h1-8]\)?)*$/u

/**
 * Turns rows of cells into question text. Returns null when the columns can't be
 * understood (no question/word column found and no recognisable headerless layout).
 */
export function tableToText(rows: string[][], kind: ImportKind): TableText | TableFailure {
  if (kind === "reading") return "readingTable"
  const filled = rows.filter((r) => r.some((c) => c && c.trim()))
  if (filled.length === 0) return "tableNotUnderstood"

  // Header: the first of the top 5 rows with a question (or word) column and another known column.
  let headerAt = -1
  let roles: (Role | null)[] = []
  for (let i = 0; i < Math.min(5, filled.length); i++) {
    const r = filled[i].map(headerRole)
    const has = (k: Role["kind"]) => r.some((x) => x?.kind === k)
    const known = r.filter(Boolean).length
    if (kind === "listening" ? (has("word") || has("question")) && known >= 2 : has("question") && known >= 2) {
      headerAt = i
      roles = r
      break
    }
  }

  let guessed = false
  if (headerAt < 0) {
    if (kind === "listening") {
      // Word | meaning lists (Quizlet exports have no header).
      if (filled.every((r) => r.filter((c) => c?.trim()).length <= 3)) {
        roles = [{ kind: "word" }, { kind: "meaning" }, { kind: "tip" }]
        guessed = true
      } else return "tableNotUnderstood"
    } else {
      const wide = filled.filter((r) => r.filter((c) => c?.trim()).length >= 6)
      // Question | A | B | C | D | Answer [| Explanation]: the answer column must look like answers.
      const answerCol = 5
      const answerish = wide.filter((r) => ANSWER_LIKE.test(clean(r[answerCol])) || r.slice(1, 5).some((o) => clean(o) && clean(o) === clean(r[answerCol])))
      if (wide.length >= Math.max(1, filled.length * 0.7) && answerish.length >= wide.length * 0.7) {
        roles = [{ kind: "question" }, ...[0, 1, 2, 3].map((index) => ({ kind: "option" as const, index })), { kind: "answer" }, { kind: "explanation" }]
        guessed = true
      } else return "tableNotUnderstood"
    }
  }

  const body = headerAt >= 0 ? filled.slice(headerAt + 1) : filled
  const out: string[] = []
  let n = 0
  for (const row of body) {
    const get = (k: Role["kind"]) => {
      const i = roles.findIndex((r) => r?.kind === k)
      return i >= 0 ? clean(row[i]) : ""
    }
    if (kind === "listening") {
      const word = get("word") || get("question")
      if (!word) continue
      n++
      out.push(`${n}. Word: ${word}`)
      const meaning = get("meaning") || get("answer")
      if (meaning) out.push(`Answer: ${meaning}`)
      const tip = get("tip") || get("explanation")
      if (tip) out.push(`Tip: ${tip}`)
      out.push("")
      continue
    }
    const question = get("question")
    if (!question) continue
    const options: string[] = []
    roles.forEach((r, i) => {
      if (r?.kind === "option" && clean(row[i])) options[r.index] = matchOption(clean(row[i]))?.text ?? clean(row[i])
    })
    const optionsCell = roles.findIndex((r) => r?.kind === "options")
    const opts = optionsCell >= 0 && options.length === 0 ? splitOptionsCell(row[optionsCell] ?? "") : options.filter((o) => o !== undefined)
    const numberCell = get("number")
    n = /^\d+$/.test(numberCell) ? Number(numberCell) : n + 1
    out.push(`${n}. ${question}`)
    opts.forEach((o, i) => out.push(`${"ABCDEFGH"[i]}) ${o}`))
    const answer = get("answer")
    if (answer) out.push(`Answer: ${answer}`)
    for (const [k, label] of [["explanation", "Explanation"], ["tip", "Tip"], ["keywords", "Keywords"], ["memory", "Memory"]] as const) {
      const v = get(k)
      if (v) out.push(`${label}: ${v}`)
    }
    out.push("")
  }
  if (out.length === 0) return "tableNotUnderstood"
  return { text: out.join("\n").trim(), guessed, rows: body.length }
}
