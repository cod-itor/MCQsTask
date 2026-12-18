// Khmer-specific checks for imported files.
//
// Legacy Khmer fonts (Limon S1/R1/F1…, ABC-TEXT…) draw Khmer letters over ordinary
// ASCII/Latin-1 codes, so the "text" is gibberish without that exact font. We detect
// them by font name (Word, OpenDocument, PowerPoint, Excel, RTF, PDF) and, as a fallback,
// by the text itself. We don't convert them: there's no small, well-tested public-domain
// Limon→Unicode table, and a wrong mapping would silently corrupt questions.
//
// Damaged Khmer: PDFs often store Khmer in visual order or with private glyph codes,
// so the extracted text has vowel signs at the start of words, Private Use Area
// characters, or "�".

/** True for a legacy (non-Unicode) Khmer font name. */
export function isLegacyKhmerFont(name: string | undefined | null): boolean {
  if (!name) return false
  const n = name.replace(/^[A-Z]{6}\+/, "") // PDF subset prefix "ABCDEF+"
  return /limon|^abc[-_ ]?(?:tex|text|kh|khmer|\d)|\babc[-_ ](?:text|khmer)|khmer\s*sys|\bkhsys\b|baphnom|\bkh[-_ ]?(?:moul|ang|bokor)[-_ ]?s?\d\b/i.test(n)
}

const KHMER = /[ក-៿᧠-᧿]/u
/** Dependent vowels and signs (U+17B6–U+17D3): they can't start a word. */
const DEPENDENT = /[ា-៓]/u

export interface KhmerTextReport {
  khmerChars: number
  /** Dependent vowels/signs right after a space, punctuation, a non-Khmer character or a line start. */
  badStarts: number
  /** Private Use Area characters (U+E000–U+F8FF). */
  privateUse: number
  /** Replacement characters "�". */
  replacement: number
  damaged: boolean
}

/** Looks for signs of a damaged Khmer text layer. */
export function khmerTextReport(text: string): KhmerTextReport {
  let khmerChars = 0
  let badStarts = 0
  let privateUse = 0
  let replacement = 0
  let prev = "\n"
  for (const ch of text) {
    if (KHMER.test(ch)) {
      khmerChars++
      if (DEPENDENT.test(ch) && !KHMER.test(prev)) badStarts++
    } else {
      const cp = ch.codePointAt(0)!
      if (cp >= 0xe000 && cp <= 0xf8ff) privateUse++
      else if (cp === 0xfffd) replacement++
    }
    prev = ch
  }
  const base = khmerChars + privateUse
  const damaged =
    base >= 30 &&
    (badStarts / Math.max(1, khmerChars) > 0.04 || privateUse / base > 0.05 || replacement / Math.max(1, base) > 0.02)
  return { khmerChars, badStarts, privateUse, replacement, damaged }
}

/**
 * Text that looks like a legacy Khmer font read as Latin: no Khmer at all, but many
 * Latin-1 symbols and letters (© ¬ ´ Ð þ …) mixed into short ASCII "words".
 */
export function looksLikeLegacyKhmerText(text: string): boolean {
  if (KHMER.test(text)) return false
  // Limon spells Khmer with capitals inside "words" ("etIekasikaeRbI", "mItUkugRdI").
  const words = text.split(/\s+/).filter((w) => w.length >= 4)
  const mixed = words.filter((w) => /[a-z][A-Z]/.test(w) && /[A-Z].*[a-z].*[A-Z]|[a-z][A-Z][a-z]/.test(w)).length
  if (words.length >= 20 && mixed / words.length >= 0.3) return true
  let letters = 0
  let latin1 = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    if (/\s/.test(ch)) continue
    letters++
    if (cp >= 0xa1 && cp <= 0xff && cp !== 0xb7) latin1++
  }
  return letters >= 200 && latin1 / letters > 0.06
}
