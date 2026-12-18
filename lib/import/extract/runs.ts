// Shared by the Word, OpenDocument, PowerPoint and RTF readers: turns formatted text
// runs into lines, marking a line whose text is (almost) all emphasised — bold,
// underlined, highlighted or coloured — as **line**, which the parser reads as "this
// option is marked". Also counts text drawn in legacy Khmer fonts (Limon, ABC…).

import { isLegacyKhmerFont } from "../khmer"

export interface Run {
  text: string
  emphasis: boolean
  font?: string
}

export class FontStats {
  total = 0
  legacy = 0
  legacyName: string | undefined

  add(run: Run) {
    const n = run.text.replace(/\s/g, "").length
    this.total += n
    if (isLegacyKhmerFont(run.font)) {
      this.legacy += n
      this.legacyName ??= run.font
    }
  }

  /** Share of the text drawn in a legacy Khmer font (0–1). */
  get share(): number {
    return this.total ? this.legacy / this.total : 0
  }
}

/** Joins runs into one line; wraps it in ** when ≥ 80% of its letters are emphasised. */
export function runsToLine(runs: readonly Run[], prefix = ""): string {
  const text = runs.map((r) => r.text).join("")
  let all = 0
  let emph = 0
  for (const r of runs) {
    const n = r.text.replace(/[\s.)(:\]-]/g, "").length
    all += n
    if (r.emphasis) emph += n
  }
  const line = `${prefix}${text}`
  if (all > 0 && emph / all >= 0.8 && line.trim() && !line.includes("\n")) return `**${line.trim()}**`
  return line
}

/** A colour that isn't plain text colour (auto, black or near-black). */
export function isAccentColor(hex: string | undefined | null): boolean {
  if (!hex) return false
  const h = hex.replace(/^#/, "").toLowerCase()
  if (h === "auto" || !/^[0-9a-f]{6}$/.test(h)) return false
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
  // Near-black and greys are ordinary text.
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return !(max < 90 || max - min < 40)
}

/** A highlight / shading fill that is visible (not none, auto or white). */
export function isVisibleFill(value: string | undefined | null): boolean {
  if (!value) return false
  const v = value.replace(/^#/, "").toLowerCase()
  return !["none", "auto", "ffffff", "transparent", "clear", "white"].includes(v)
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : m
    }
    return ENTITIES[code] ?? m
  })
}

/** An attribute's value from a tag's attribute string. */
export function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${name.replace(/[:]/g, "\\:")}="([^"]*)"`))
  return m ? decodeXml(m[1]) : undefined
}

/** Numbering formats shared by Word and OpenDocument lists. */
export function formatListNumber(n: number, format: string): string {
  switch (format) {
    case "upperLetter":
    case "A":
      return String.fromCharCode(64 + (((n - 1) % 26) + 1))
    case "lowerLetter":
    case "a":
      return String.fromCharCode(96 + (((n - 1) % 26) + 1))
    case "upperRoman":
    case "I":
      return toRoman(n)
    case "lowerRoman":
    case "i":
      return toRoman(n).toLowerCase()
    case "bullet":
    case "none":
    case "":
      return ""
    default:
      return String(n)
  }
}

export function toRoman(n: number): string {
  const map: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ]
  let out = ""
  for (const [v, s] of map) while (n >= v) { out += s; n -= v }
  return out
}
