// Word (.docx) → plain text, entirely in the browser. A .docx is a zip; the text is in
// word/document.xml. Paragraphs become lines, table cells become lines, and Word's
// automatic list numbering (which isn't in the text) is written back as "1.", "a)", "•".
// A paragraph that is (almost) all bold / underlined / highlighted / coloured is marked
// as **line**, so "the correct option is in bold" works. Text in legacy Khmer fonts
// (Limon, ABC…) is counted. Loaded on demand only (see ./index.ts).

import { unzipSync, strFromU8 } from "fflate"
import { FontStats, attr, decodeXml, formatListNumber, isAccentColor, isVisibleFill, runsToLine, type Run } from "./runs"

export class DocxError extends Error {
  constructor(readonly reason: "notDocx" | "empty") {
    super(reason)
  }
}

export interface DocxText {
  text: string
  /** Share of the text in a legacy Khmer font (0–1), and that font's name. */
  legacyShare: number
  legacyFont?: string
}

/** One list level's format and start, from word/numbering.xml. */
interface Level {
  format: string
  start: number
  text: string
}

/** numId → levels, resolving numId → abstractNumId and start overrides. */
function readNumbering(xml: string | undefined): Map<string, Map<number, Level>> {
  const result = new Map<string, Map<number, Level>>()
  if (!xml) return result
  const abstracts = new Map<string, Map<number, Level>>()
  for (const m of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const levels = new Map<number, Level>()
    for (const lvl of m[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      const body = lvl[2]
      levels.set(Number(lvl[1]), {
        format: body.match(/<w:numFmt\b[^>]*w:val="([^"]+)"/)?.[1] ?? "decimal",
        start: Number(body.match(/<w:start\b[^>]*w:val="(\d+)"/)?.[1] ?? 1),
        text: decodeXml(body.match(/<w:lvlText\b[^>]*w:val="([^"]*)"/)?.[1] ?? `%${Number(lvl[1]) + 1}.`),
      })
    }
    abstracts.set(m[1], levels)
  }
  for (const m of xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const abstractId = m[2].match(/<w:abstractNumId\b[^>]*w:val="(\d+)"/)?.[1]
    const base = abstractId ? abstracts.get(abstractId) : undefined
    if (!base) continue
    const levels = new Map(base)
    for (const o of m[2].matchAll(/<w:lvlOverride\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvlOverride>/g)) {
      const start = o[2].match(/<w:startOverride\b[^>]*w:val="(\d+)"/)?.[1]
      const lvl = levels.get(Number(o[1]))
      if (start && lvl) levels.set(Number(o[1]), { ...lvl, start: Number(start) })
    }
    result.set(m[1], levels)
  }
  return result
}

/** The document's default font (styles.xml docDefaults, then the Normal style). */
function defaultFont(stylesXml: string | undefined): string | undefined {
  if (!stylesXml) return undefined
  const fontsIn = (s: string | undefined) => {
    const f = s?.match(/<w:rFonts\b([^>]*)\/?>/)?.[1]
    return f ? (attr(f, "w:ascii") ?? attr(f, "w:hAnsi") ?? attr(f, "w:cs")) : undefined
  }
  const normal = stylesXml.match(/<w:style\b[^>]*w:styleId="Normal"[^>]*>([\s\S]*?)<\/w:style>/)?.[1]
  return fontsIn(normal) ?? fontsIn(stylesXml.match(/<w:docDefaults>([\s\S]*?)<\/w:docDefaults>/)?.[1])
}

const on = (tag: string | undefined) => {
  if (tag === undefined) return false
  const v = attr(tag, "w:val")
  return v === undefined || !["0", "false", "off", "none"].includes(v.toLowerCase())
}

/** Formatting of one run, from its w:rPr. */
function runFormat(rPr: string, fallbackFont: string | undefined): { emphasis: boolean; font?: string } {
  const bold = on(rPr.match(/<w:b\b[^>]*\/?>/)?.[0]) || on(rPr.match(/<w:bCs\b[^>]*\/?>/)?.[0])
  const u = rPr.match(/<w:u\b[^>]*\/?>/)?.[0]
  const underline = u !== undefined && on(u)
  const highlight = isVisibleFill(attr(rPr.match(/<w:highlight\b[^>]*\/?>/)?.[0] ?? "", "w:val"))
  const shade = isVisibleFill(attr(rPr.match(/<w:shd\b[^>]*\/?>/)?.[0] ?? "", "w:fill"))
  const color = isAccentColor(attr(rPr.match(/<w:color\b[^>]*\/?>/)?.[0] ?? "", "w:val"))
  const style = attr(rPr.match(/<w:rStyle\b[^>]*\/?>/)?.[0] ?? "", "w:val") ?? ""
  const fonts = rPr.match(/<w:rFonts\b([^>]*)\/?>/)?.[1]
  const font = fonts ? (attr(fonts, "w:ascii") ?? attr(fonts, "w:hAnsi") ?? attr(fonts, "w:cs")) : fallbackFont
  return { emphasis: bold || underline || highlight || shade || color || /strong|bold|emphasis/i.test(style), font }
}

/** Runs of one paragraph: text, tabs and breaks in order (deleted tracked changes skipped). */
function paragraphRuns(p: string, fallbackFont: string | undefined): Run[] {
  const runs: Run[] = []
  for (const r of p.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)) {
    const body = r[1]
    const fmt = runFormat(body.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? "", fallbackFont)
    let text = ""
    for (const m of body.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>|<w:(noBreakHyphen)\b[^>]*\/>/g)) {
      if (m[1] !== undefined) text += decodeXml(m[1])
      else if (m[2] === "tab") text += "\t"
      else if (m[2] === "br" || m[2] === "cr") text += "\n"
      else if (m[3]) text += "-"
    }
    if (text) runs.push({ text, ...fmt })
  }
  return runs
}

/** Paragraphs of document.xml as lines, with list numbers written back in and marked emphasis. */
export function docxToText(documentXml: string, numberingXml?: string, stylesXml?: string): DocxText {
  const numbering = readNumbering(numberingXml)
  const fallbackFont = defaultFont(stylesXml)
  // Text boxes are stored twice (new + fallback format): drop the fallback copy.
  const body = documentXml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "")
  const counters = new Map<string, number[]>()
  const fonts = new FontStats()
  const lines: string[] = []

  for (const m of body.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    const p = m[1] ?? ""
    const runs = paragraphRuns(p, fallbackFont)
    runs.forEach((r) => fonts.add(r))
    const plain = runs.map((r) => r.text).join("")
    let prefix = ""

    const numPr = p.match(/<w:numPr>([\s\S]*?)<\/w:numPr>/)
    if (numPr && plain.trim()) {
      const numId = numPr[1].match(/<w:numId\b[^>]*w:val="(\d+)"/)?.[1]
      const ilvl = Number(numPr[1].match(/<w:ilvl\b[^>]*w:val="(\d+)"/)?.[1] ?? 0)
      const levels = numId ? numbering.get(numId) : undefined
      if (numId && numId !== "0" && levels) {
        const counts = counters.get(numId) ?? []
        const level = levels.get(ilvl) ?? { format: "decimal", start: 1, text: `%${ilvl + 1}.` }
        counts[ilvl] = counts[ilvl] === undefined ? level.start : counts[ilvl] + 1
        // A higher level restarts the levels below it.
        counts.length = ilvl + 1
        counters.set(numId, counts)
        if (level.format === "bullet") prefix = "• "
        else if (level.format !== "none") {
          const label = level.text.replace(/%(\d)/g, (_, d: string) => {
            const li = Number(d) - 1
            const lv = levels.get(li) ?? level
            return formatListNumber(counts[li] ?? lv.start, lv.format)
          })
          if (label.trim()) prefix = `${label} `
        }
      }
    }

    // A paragraph with line breaks is several lines (no emphasis marking then).
    if (plain.includes("\n")) lines.push(...`${prefix}${plain.trimStart()}`.split("\n"))
    else lines.push(runsToLine(trimRunsStart(runs), prefix))
  }
  return {
    text: lines.map((l) => l.replace(/[ \t]+$/g, "")).join("\n"),
    legacyShare: fonts.share,
    ...(fonts.legacyName ? { legacyFont: fonts.legacyName } : {}),
  }
}

function trimRunsStart(runs: Run[]): Run[] {
  const out = [...runs]
  while (out.length && !out[0].text.trim()) out.shift()
  if (out.length) out[0] = { ...out[0], text: out[0].text.trimStart() }
  return out
}

/** Paragraphs of document.xml as lines (kept for callers that only need the text). */
export function documentXmlToText(documentXml: string, numberingXml?: string, stylesXml?: string): string {
  return docxToText(documentXml, numberingXml, stylesXml).text
}

/** Reads a .docx file. Throws DocxError when it isn't a Word document. */
export async function extractDocx(data: ArrayBuffer): Promise<DocxText> {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(new Uint8Array(data), {
      filter: (f) => f.name === "word/document.xml" || f.name === "word/numbering.xml" || f.name === "word/styles.xml",
    })
  } catch {
    throw new DocxError("notDocx")
  }
  const doc = files["word/document.xml"]
  if (!doc) throw new DocxError("notDocx")
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : undefined)
  const result = docxToText(strFromU8(doc), read("word/numbering.xml"), read("word/styles.xml"))
  if (!result.text.replace(/\*\*/g, "").trim()) throw new DocxError("empty")
  return result
}
