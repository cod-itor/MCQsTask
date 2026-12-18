// Spreadsheets → rows of cells, in the browser.
// CSV / TSV: RFC 4180 quoting, comma / semicolon / tab detected from the data.
// XLSX: a zip of XML; cell text comes from xl/sharedStrings.xml or inline strings.
// Every sheet is read (question banks are often split per chapter), in workbook order.

import { unzipSync, strFromU8 } from "fflate"
import { attr, decodeXml } from "./runs"
import { isLegacyKhmerFont } from "../khmer"

/** Parses CSV/TSV text into rows. The delimiter is guessed from the first lines. */
export function parseDelimited(text: string, delimiter?: string): string[][] {
  const sample = text.split(/\r?\n/).slice(0, 10).join("\n")
  const count = (d: string) => sample.split(d).length - 1
  const delim = delimiter ?? (count("\t") >= 1 ? "\t" : count(";") > count(",") ? ";" : ",")
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
    } else if (c === '"' && cell === "") quoted = true
    else if (c === delim) {
      row.push(cell)
      cell = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  if (cell !== "" || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

/** "BC" → 54 (0-based column index). */
function columnIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? "A"
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const textOf = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => decodeXml(m[1])).join("")

export interface Workbook {
  sheets: { name: string; rows: string[][] }[]
  legacyShare: number
  legacyFont?: string
}

export function readXlsx(data: ArrayBuffer): Workbook {
  const files = unzipSync(new Uint8Array(data), {
    filter: (f) => f.name.startsWith("xl/") && (f.name.endsWith(".xml") || f.name.endsWith(".rels")),
  })
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "")
  if (!read("xl/workbook.xml")) throw new Error("notXlsx")

  // Shared strings (rich text runs joined), and which use a legacy Khmer font.
  const shared: string[] = []
  const sharedLegacy: boolean[] = []
  for (const si of read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    shared.push(textOf(si[1]))
    const font = si[1].match(/<rFont\b[^>]*val="([^"]+)"/)?.[1]
    sharedLegacy.push(isLegacyKhmerFont(font))
  }
  // Cell styles → fonts, for legacy Khmer fonts set on cells.
  const styles = read("xl/styles.xml")
  const fontNames = [...(styles.match(/<fonts\b[^>]*>([\s\S]*?)<\/fonts>/)?.[1] ?? "").matchAll(/<font\b[^>]*>([\s\S]*?)<\/font>/g)].map(
    (f) => f[1].match(/<name\b[^>]*val="([^"]+)"/)?.[1] ?? ""
  )
  const xfFonts = [...(styles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? "").matchAll(/<xf\b([^>]*)/g)].map((x) =>
    Number(attr(x[1], "fontId") ?? 0)
  )

  // Sheets in workbook order, via the relationships file.
  const rels = new Map<string, string>()
  for (const r of read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(r[1], "Id")
    const target = attr(r[1], "Target")
    if (id && target) rels.set(id, target.replace(/^\/?xl\//, "").replace(/^\//, ""))
  }
  let total = 0
  let legacy = 0
  let legacyFont: string | undefined
  const sheets: Workbook["sheets"] = []
  for (const s of read("xl/workbook.xml").matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = attr(s[1], "name") ?? `Sheet ${sheets.length + 1}`
    const rid = attr(s[1], "r:id")
    const target = rid ? rels.get(rid) : undefined
    const xml = read(`xl/${target ?? `worksheets/sheet${sheets.length + 1}.xml`}`)
    if (!xml) continue
    const rows: string[][] = []
    for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rowIndex = Number(attr(r[1], "r") ?? rows.length + 1) - 1
      const cells: string[] = []
      for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1], "r")
        const col = ref ? columnIndex(ref) : cells.length
        const type = attr(c[1], "t")
        const inner = c[2] ?? ""
        const v = inner.match(/<v>([^<]*)<\/v>/)?.[1]
        let value = ""
        let isLegacy = false
        if (type === "s" && v !== undefined) {
          value = shared[Number(v)] ?? ""
          isLegacy = sharedLegacy[Number(v)] ?? false
        } else if (type === "inlineStr") value = textOf(inner)
        else if (type === "b") value = v === "1" ? "TRUE" : "FALSE"
        else if (v !== undefined) value = decodeXml(v)
        const fontName = fontNames[xfFonts[Number(attr(c[1], "s") ?? 0)] ?? 0]
        isLegacy ||= isLegacyKhmerFont(fontName)
        const n = value.replace(/\s/g, "").length
        total += n
        if (isLegacy && /[A-Za-z -ÿ]/.test(value)) {
          legacy += n
          legacyFont ??= fontName || "Limon"
        }
        cells[col] = value
      }
      rows[rowIndex] = Array.from(cells, (x) => x ?? "")
    }
    sheets.push({ name, rows: Array.from(rows, (r) => r ?? []) })
  }
  return { sheets, legacyShare: total ? legacy / total : 0, ...(legacyFont ? { legacyFont } : {}) }
}
