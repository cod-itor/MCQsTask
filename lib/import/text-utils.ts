// Small helpers for reading the plain-text formats people and AIs produce.

const KHMER_DIGITS = "០១២៣៤៥៦៧៨៩"

/** Khmer numerals (០–៩) to ASCII digits. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[០-៩]/g, (d) => String(KHMER_DIGITS.indexOf(d)))
}

/** Option letters in order: A–H, and the Khmer letters used for options (ក ខ គ ឃ ង ច). */
const LATIN = "ABCDEFGH"
const KHMER_LETTERS = ["ក", "ខ", "គ", "ឃ", "ង", "ច"]

/** 0-based index for an option letter ("B", "b", "ខ"), or -1. */
export function letterIndex(letter: string): number {
  const up = letter.trim().toUpperCase()
  if (up.length === 1 && LATIN.includes(up)) return LATIN.indexOf(up)
  return KHMER_LETTERS.indexOf(letter.trim())
}

export const LETTER_CLASS = "A-Ha-hកខគឃងច"

/** "A".."H" for an index. */
export function indexLetter(i: number): string {
  return LATIN[i] ?? String(i + 1)
}

const LIGATURES: Record<string, string> = { "\uFB00": "ff", "\uFB01": "fi", "\uFB02": "fl", "\uFB03": "ffi", "\uFB04": "ffl", "\uFB05": "st", "\uFB06": "st" }

/**
 * Tidies the whole paste: line endings, invisible characters (zero-width, BOM, soft
 * hyphens), odd spaces, ligatures (ﬁ ﬂ) and smart quotes.
 */
export function normalizePaste(raw: string): string {
  return (raw ?? "")
    .replace(/\r\n?|[\u2028\u2029\u0085]/g, "\n")
    .replace(/[\u200B\u200C\u200D\u2060\uFEFF\u00AD]/g, "")
    .replace(/[\u00A0\u2007\u202F\u3000\u2000-\u200A]/g, " ")
    .replace(/[\uFB00-\uFB06]/g, (c) => LIGATURES[c] ?? c)
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/\t/g, " ")
}

/**
 * Removes Markdown decoration from one line so labels can be recognised:
 * headings, quotes, bullets, and bold/italic markers. Returns the cleaned line and
 * whether the whole line was bold (AIs often bold the correct option).
 */
export function cleanLine(line: string): { text: string; bold: boolean; bullet: boolean } {
  let s = line.trim()
  s = s.replace(/^#{1,6}\s+/, "") // headings
  s = s.replace(/^>\s?/, "") // quotes
  // Bullets (not "*": it can mark the correct option). Remembered: bulleted lines under a question are options.
  const bullet = /^(?:\*\*)?[-•·▪●◦○■□➢➤►▸‣⁃]\s+/.test(s)
  s = s.replace(/^(\*\*)?[-•·▪●◦○■□➢➤►▸‣⁃]\s+/, "$1")
  const bold = /^(\*\*|__)\S.*\S(\*\*|__)\s*[✓✔✅]?$/.test(s) && !/^_{3,}|_{3,}$/.test(s)
  s = s.replace(/\*\*/g, "").replace(/(^|[\s(])__(?=\S)(.+?)(?<=\S)__(?=$|[\s).,:;!?])/g, "$1$2")
  // Single-asterisk emphasis around the whole line: *text*
  if (/^\*[^*\s].*[^*\s]\*$/.test(s) && !/^\*\s*[A-Ha-h][).]/.test(s)) s = s.slice(1, -1)
  return { text: s.replace(/ {2,}/g, " ").trim(), bold, bullet }
}

/** Removes code fences (```lang … ```) but keeps what's inside. */
export function stripFences(s: string): string {
  return s.replace(/^\s*(```|~~~)[\w-]*\s*$/gm, "")
}

/** Lower-case, trimmed, collapsed spaces, no trailing punctuation — for matching answers to options. */
export function looseText(s: string): string {
  return s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[“”"'‘’`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\s.。!?,;:។]+$/u, "")
    .trim()
}

const SEP = "[:：៖=\\-–—]"

/**
 * Matches "Label: value" for any of the labels (case-insensitive), allowing a
 * colon, Khmer colon (៖), dash or equals sign. Returns the value or null.
 */
export function matchLabel(line: string, labels: readonly string[]): string | null {
  const m = line.match(labelRegex(labels))
  return m ? m[1].trim() : null
}

const labelCache = new Map<string, RegExp>()
function labelRegex(labels: readonly string[]): RegExp {
  const key = labels.join("|")
  let re = labelCache.get(key)
  if (!re) {
    // Labels are tried in order (longest first in LABELS), so "correct answer" beats "correct".
    re = new RegExp(`^(?:${key})\\s*${SEP}\\s*(.*)$`, "iu")
    labelCache.set(key, re)
  }
  return re
}

/** Label lists, English first then Khmer. Order matters: longer labels first. */
export const LABELS = {
  answer: [
    "correct\\s+answers?",
    "correct\\s+(?:option|choice)",
    "right\\s+answer",
    "answer\\s+key",
    "answers?",
    "ans",
    "correct",
    "key",
    "ចម្លើយត្រឹមត្រូវ",
    "ចម្លើយ",
  ],
  explanation: [
    "explanations?",
    "explain",
    "reasons?",
    "why",
    "rationale",
    "justification",
    "solution",
    "notes?",
    "exp",
    "ការពន្យល់",
    "ពន្យល់",
    "ហេតុផល",
  ],
  tip: ["easy\\s+explanation", "simple\\s+explanation", "tips?", "easy", "hint", "គន្លឹះ"],
  keywords: ["key\\s*words?", "ពាក្យគន្លឹះ"],
  memory: ["memory\\s+tip", "memory\\s+trick", "memory", "mnemonic", "remember", "ចំណាំ"],
} as const

/** Question number at the start of a line: "1.", "1)", "Q1:", "Q.1", "#1", "Question 1 -", "សំណួរទី ១". */
const QUESTION_START = new RegExp(
  [
    // Q1 / Q.1 / Question 1 / No. 1 / Item 1 / #1 / សំណួរទី១, then an optional separator
    "^(?:q|ques|question|no|item|#|សំណួរ(?:ទី)?)\\s*[.#]?\\s*([0-9០-៩]{1,4})\\s*([.)\\]:：៖\\-–—])?\\s*(.*)$",
    // 1. / 1) / (1) / 1: / 1 - / ១.
    "^\\(?([0-9០-៩]{1,4})\\s*([.)\\]:：៖\\-–—])(?!\\d)\\s*(.*)$",
  ].join("|"),
  "iu"
)

/** A numbered question start, or null. `sep` is the character after the number ("." or ")"…), "" for "Q1". */
export function matchQuestionStart(line: string): { number: number; text: string; sep: string } | null {
  const m = line.match(QUESTION_START)
  if (!m) return null
  if (m[1] !== undefined) return { number: Number(toAsciiDigits(m[1])), text: (m[3] ?? "").trim(), sep: "" }
  const sep = m[0].startsWith("(") ? "()" : (m[5] ?? "")
  return { number: Number(toAsciiDigits(m[4])), text: (m[6] ?? "").trim(), sep }
}

/** "1) Berlin" / "(2) Paris" / "3. Rome": a numbered line that may be an option (1–8). */
export function matchNumberedLine(line: string): { n: number; sep: string; text: string } | null {
  const m = line.match(/^(\()?([1-8១-៨])\s*([.)\]])\s+(\S.*)$/u)
  if (!m) return null
  return { n: Number(toAsciiDigits(m[2])), sep: m[1] ? "()" : m[3], text: m[4].trim() }
}

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi"]
/** "i) text", "(ii) text", "iv. text": roman-numbered options. */
export function matchRomanOption(line: string): { index: number; text: string } | null {
  const m = line.match(/^\(?(i{1,3}|iv|v|vi)\s*[).]\s+(\S.*)$/i)
  if (!m) return null
  return { index: ROMAN.indexOf(m[1].toLowerCase()), text: m[2].trim() }
}

/**
 * "A, C", "A and C", "B & D", "1,3": more than one correct answer (the app keeps one).
 * Returns the 0-based indexes, or null when the answer names a single option.
 */
export function multipleAnswerIndexes(raw: string, optionCount: number): number[] | null {
  const s = toAsciiDigits(raw.trim()).replace(/[()[\]]/g, "")
  if (!/^[A-Ha-h1-8](?:\s*(?:,|&|\+|\/|;|and|or|និង)\s*[A-Ha-h1-8])+\.?$/u.test(s)) return null
  const parts = s.split(/\s*(?:,|&|\+|\/|;|and|or|និង)\s*/u).map((p) => p.replace(/\.$/, ""))
  const idx = parts.map((p) => (/\d/.test(p) ? Number(p) - 1 : letterIndex(p)))
  if (idx.some((i) => i < 0 || i >= Math.max(optionCount, 2))) return null
  return [...new Set(idx)].length > 1 ? [...new Set(idx)] : null
}

const CORRECT_MARK = /\s*(?:[✓✔✅☑]|\(correct\)|\[correct\]|\(✓\)|←\s*correct|<-+\s*correct|\(ត្រឹមត្រូវ\)|\*)\s*$/iu

const OPTION_LINE = new RegExp(`^[(\\[]?([${LETTER_CLASS}])\\s*(?:[).\\]:：៖]|\\s[-–—])\\s*(.*)$`, "u")

/**
 * An option line: "A) text", "a. text", "(A) text", "A - text", "[A] text", "ក) text".
 * A leading "*" or a trailing ✓ / * / (correct) marks the correct option.
 */
export function matchOption(line: string): { index: number; text: string; marked: boolean } | null {
  let s = line
  let marked = false
  const lead = s.match(/^([*✓✔✅☑])\s*/u)
  if (lead) {
    marked = true
    s = s.slice(lead[0].length)
  }
  const m = s.match(OPTION_LINE)
  if (!m) return null
  let text = m[2].trim()
  if (CORRECT_MARK.test(text)) {
    marked = true
    text = text.replace(CORRECT_MARK, "").trim()
  }
  return { index: letterIndex(m[1]), text, marked }
}

const inlineCache = new Map<string, RegExp>()
function inlineOptionRegex(letter: string): RegExp {
  let re = inlineCache.get(letter)
  if (!re) {
    re = new RegExp(`\\s+[(\\[]?${letter}\\s*[).\\]]\\s+`)
    inlineCache.set(letter, re)
  }
  return re
}

/**
 * Splits options written on one line ("A) Berlin  B) Paris  C) Rome") into
 * separate option lines. Only splits when the letters follow each other.
 */
export function splitInlineOptions(line: string): string[] {
  const first = matchOption(line)
  if (!first) return [line]
  const parts: string[] = []
  let rest = line
  let expected = first.index
  for (;;) {
    const nextLetter = indexLetter(expected + 1)
    const re = inlineOptionRegex(nextLetter)
    const m = rest.match(re)
    if (!m || m.index === undefined) break
    parts.push(rest.slice(0, m.index))
    rest = rest.slice(m.index).trim()
    expected++
  }
  parts.push(rest)
  return parts
}

const ANSWER_LETTER = new RegExp(`^([(\\[])?([${LETTER_CLASS}])(?:(\\s*[).\\]:：៖\\-–—])|\\s|$)\\s*(.*)$`, "u")

/**
 * Works out which option an answer refers to: a letter ("B", "b)", "(B) Paris"),
 * a 1-based number ("2"), or the option text ("Paris"). Returns -1 when unclear.
 */
export function resolveAnswer(raw: string, options: string[]): number {
  const answer = toAsciiDigits(raw.trim()).replace(/^[*✓✔✅]\s*/u, "")
  if (!answer || options.length === 0) return -1

  // An option whose whole text is the answer wins ("A cat" is an option, not letter A).
  const wanted = looseText(answer)
  const exactText = options.findIndex((o) => looseText(o) === wanted)
  if (exactText >= 0) return exactText

  // Letter, alone or followed by a separator and/or the option text: "B", "b)", "(B) Paris".
  const letter = answer.match(ANSWER_LETTER)
  if (letter) {
    const idx = letterIndex(letter[2])
    if (idx >= 0 && idx < options.length) return idx
  }

  // 1-based number ("Answer: 2").
  const num = answer.match(/^(\d{1,2})(?:[).]|\s|$)/)
  if (num) {
    const byText = matchOptionText(answer, options)
    if (byText >= 0) return byText
    const n = Number(num[1])
    if (n >= 1 && n <= options.length) return n - 1
  }

  return matchOptionText(answer, options)
}

/** Index of the option whose text matches, exactly first, then by containment when unique. */
export function matchOptionText(answer: string, options: string[]): number {
  const want = looseText(answer)
  if (!want) return -1
  const exact = options.findIndex((o) => looseText(o) === want)
  if (exact >= 0) return exact
  const contains = options
    .map((o, i) => ({ i, o: looseText(o) }))
    .filter(({ o }) => o.length > 0 && (want.includes(o) || o.includes(want)))
  if (contains.length === 1) return contains[0].i
  // Prefer the longest option contained in the answer ("Paris, the capital" → "Paris").
  const inside = contains.filter(({ o }) => want.includes(o)).sort((a, b) => b.o.length - a.o.length)
  if (inside.length > 0 && (inside.length === 1 || inside[0].o.length > inside[1].o.length)) return inside[0].i
  return -1
}

/**
 * The marker the prompt asks the AI to print between batches ("--- continue? ---"),
 * and the usual variants ("(continued)", "Type continue for more").
 */
export function isContinueMarker(line: string): boolean {
  const s = line.replace(/[*_`]/g, "").trim()
  if (!s) return false
  return (
    /^[-=~—–.\s]*\(?\s*(?:continue\??|continued|to be continued|more to come|end|the end|end of (?:part|batch)\s*\d*)\s*\)?[-=~—–.\s]*$/i.test(s) ||
    /^[-=~—–]{2,}.*continue.*[-=~—–]{0,}$/i.test(s) ||
    /^(?:reply|type|say|write)\s+["“']?continue["”']?\b/i.test(s)
  )
}

/** A horizontal rule ("---", "***", "___"). */
export function isRule(line: string): boolean {
  return /^[-=_*~—–\s]{3,}$/.test(line) && !/\w/.test(line)
}

/**
 * Splits "What is the capital? A) Berlin B) Paris C) Rome" into the question and
 * its option lines. Only when "A" is followed later by "B".
 */
export function splitQuestionAndOptions(text: string): { question: string; options: string[] } {
  const m = text.match(/\s[(\[]?A\s*[).\]]\s+/)
  if (!m || m.index === undefined) return { question: text, options: [] }
  const rest = text.slice(m.index).trim()
  const options = splitInlineOptions(rest)
  if (options.length < 2) return { question: text, options: [] }
  return { question: text.slice(0, m.index).trim(), options }
}

/** Turns runs of underscores or "(blank)" into the app's "[blank]" marker. */
export function normalizeBlanks(s: string): string {
  return s
    .replace(/_{3,}/g, "[blank]")
    .replace(/\[\s*blank\s*\]|\(\s*blank\s*\)|\{\s*blank\s*\}/gi, "[blank]")
    .replace(/\.{5,}/g, "[blank]")
}

/** Joins optional texts with a line break (HTML, as the app shows these as rich text). */
export function joinNotes(...parts: (string | undefined)[]): string | undefined {
  const kept = parts.map((p) => p?.trim()).filter((p): p is string => Boolean(p))
  return kept.length > 0 ? kept.join("<br>") : undefined
}
