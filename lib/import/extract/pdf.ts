// PDF → plain text in the browser with pdf.js (no upload, no OCR). Lines are rebuilt
// from the positioned text items, with rotated text turned upright and clear two-column
// pages read column by column; headers, footers and page numbers repeated on most pages
// are removed; words hyphenated across lines are joined. Fonts are checked for legacy
// Khmer fonts (Limon…). Loaded on demand only (see ./index.ts).

import { isLegacyKhmerFont } from "../khmer"

export class PdfError extends Error {
  constructor(readonly reason: "scanned" | "password" | "corrupt" | "cancelled") {
    super(reason)
  }
}

export interface PdfProgress {
  page: number
  pages: number
}

export interface PdfResult {
  text: string
  pages: number
  /** Pages with (almost) no text: scanned pages inside an otherwise text PDF. */
  emptyPages: number
  /** Pages read as two columns (left column first). */
  twoColumnPages: number
  /** Pages that might have two columns but couldn't be split safely. */
  uncertainColumnPages: number
  /** Pages whose text was rotated (turned upright before reading). */
  rotatedPages: number
  /** A legacy Khmer font (Limon…) used by the text, if any, and its share of the checked text (0–1). */
  legacyFont?: string
  legacyShare: number
}

/** The subset of pdf.js this file uses (keeps tests free to pass the Node build). */
type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs")

interface TextItemLike {
  str: string
  transform: number[]
  width: number
  height: number
  hasEOL?: boolean
  fontName?: string
}

interface Positioned {
  str: string
  x: number
  y: number
  w: number
  h: number
}

let worker: Worker | null = null

/** pdf.js with its worker served from this site (bundled by Next, same origin, works offline). */
async function loadPdfJsInBrowser(): Promise<PdfJs> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  if (!worker) {
    worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" })
    pdfjs.GlobalWorkerOptions.workerPort = worker
  }
  return pdfjs
}

export interface PageLayout {
  lines: string[]
  columns: "one" | "two" | "uncertain"
  rotated: boolean
}

/** Positioned items, turned upright when most of the text is rotated (by 90°, 180° or 270°). */
function upright(items: readonly TextItemLike[]): { pos: Positioned[]; rotated: boolean } {
  const angles = new Map<number, number>()
  for (const it of items) {
    if (!it.str) continue
    const a = Math.round((Math.atan2(it.transform[1], it.transform[0]) * 180) / Math.PI / 90) * 90
    const key = ((a % 360) + 360) % 360
    angles.set(key, (angles.get(key) ?? 0) + it.str.length)
  }
  const angle = [...angles.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const rad = (angle * Math.PI) / 180
  const cos = Math.round(Math.cos(rad))
  const sin = Math.round(Math.sin(rad))
  const pos: Positioned[] = []
  for (const it of items) {
    if (typeof it.str !== "string" || it.str === "") continue
    const t = it.transform
    const h = Math.abs(it.height) || Math.hypot(t[2], t[3]) || 10
    // Rotate the point back by `angle` so the text runs left to right.
    const x = t[4] * cos + t[5] * sin
    const y = -t[4] * sin + t[5] * cos
    pos.push({ str: it.str, x, y, w: Math.abs(it.width), h })
  }
  return { pos, rotated: angle !== 0 }
}

/** Groups items into rows (top to bottom) and joins each row's items left to right. */
function rowsToLines(pos: Positioned[]): string[] {
  if (pos.length === 0) return []
  const sorted = [...pos].sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: { y: number; h: number; items: Positioned[] }[] = []
  for (const p of sorted) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row.y - p.y) <= Math.max(2, Math.min(row.h, p.h) * 0.45)) row.items.push(p)
    else rows.push({ y: p.y, h: p.h, items: [p] })
  }
  // Typical distance between lines, to spot paragraph gaps.
  const gaps = rows.slice(1).map((r, i) => rows[i].y - r.y).filter((g) => g > 0).sort((a, b) => a - b)
  const typical = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0
  const lines: string[] = []
  rows.forEach((row, i) => {
    row.items.sort((a, b) => a.x - b.x)
    let line = ""
    let end = -Infinity
    for (const it of row.items) {
      const gap = it.x - end
      if (line && gap > it.h * 0.15 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += gap > it.h * 3 ? "\t" : " "
      line += it.str
      end = Math.max(end, it.x + it.w)
    }
    if (i > 0 && typical > 0 && rows[i - 1].y - row.y > typical * 1.7) lines.push("")
    lines.push(line.replace(/\s+$/, ""))
  })
  return lines
}

/**
 * Finds a vertical gap that splits the page into two columns. "two": a clean gutter
 * with plenty of text on both sides (items crossing it only above or below the columns,
 * like a title); "uncertain": looks like two columns but text crosses the middle.
 */
function findColumns(pos: Positioned[]): { kind: "one" | "two" | "uncertain"; gutter: number; top: number; bottom: number } {
  const none = { kind: "one" as const, gutter: 0, top: 0, bottom: 0 }
  if (pos.length < 12) return none
  const minX = Math.min(...pos.map((p) => p.x))
  const maxX = Math.max(...pos.map((p) => p.x + p.w))
  const width = maxX - minX
  if (width <= 0) return none
  const chars = (ps: Positioned[]) => ps.reduce((n, p) => n + p.str.length, 0)
  const total = chars(pos)
  let best: { g: number; crossing: Positioned[]; left: Positioned[]; right: Positioned[] } | null = null
  for (let f = 0.3; f <= 0.7; f += 0.01) {
    const g = minX + width * f
    const crossing = pos.filter((p) => p.x < g - 1 && p.x + p.w > g + 1)
    const left = pos.filter((p) => p.x + p.w <= g + 1)
    const right = pos.filter((p) => p.x >= g - 1)
    if (chars(left) < total * 0.2 || chars(right) < total * 0.2) continue
    if (!best || chars(crossing) < chars(best.crossing)) best = { g, crossing, left, right }
  }
  if (!best) return none
  const rowsOf = (ps: Positioned[]) => new Set(ps.map((p) => Math.round(p.y / 2))).size
  if (rowsOf(best.left) < 5 || rowsOf(best.right) < 5) return none
  // Both columns must run side by side for a good part of the page.
  const span = (ps: Positioned[]) => [Math.min(...ps.map((p) => p.y)), Math.max(...ps.map((p) => p.y))]
  const [l0, l1] = span(best.left)
  const [r0, r1] = span(best.right)
  const overlap = Math.min(l1, r1) - Math.max(l0, r0)
  if (overlap < Math.min(l1 - l0, r1 - r0) * 0.5) return none
  const top = Math.max(l1, r1)
  const bottom = Math.min(l0, r0)
  const inside = best.crossing.filter((p) => p.y <= top + 1 && p.y >= bottom - 1)
  if (chars(inside) === 0) return { kind: "two", gutter: best.g, top, bottom }
  if (chars(inside) <= total * 0.15) return { kind: "uncertain", gutter: best.g, top, bottom }
  return none
}

/** One page's text items as lines, top to bottom (columns one after the other). */
export function layoutPage(items: readonly TextItemLike[]): PageLayout {
  const { pos, rotated } = upright(items)
  const cols = findColumns(pos)
  if (cols.kind !== "two") return { lines: rowsToLines(pos), columns: cols.kind, rotated }
  const above = pos.filter((p) => p.y > cols.top + 1)
  const below = pos.filter((p) => p.y < cols.bottom - 1)
  const body = pos.filter((p) => p.y <= cols.top + 1 && p.y >= cols.bottom - 1)
  const left = body.filter((p) => p.x + p.w <= cols.gutter + 1)
  const right = body.filter((p) => p.x + p.w > cols.gutter + 1)
  return {
    lines: [...rowsToLines(above), ...rowsToLines(left), "", ...rowsToLines(right), ...rowsToLines(below)],
    columns: "two",
    rotated,
  }
}

/** Text items of one page as lines, top to bottom. */
export function itemsToLines(items: readonly TextItemLike[]): string[] {
  return layoutPage(items).lines
}

/** Lines that are question content even when they repeat on every page ("A) True", "Answer: A"). */
const CONTENT_LINE = /^(?:[(\[]?[A-Ha-hកខគឃ][).\]]|(?:correct\s+)?answers?\b|ans\b|key\b|explanation\b|ចម្លើយ|\(?\d{1,4}[.)]\s|q(?:uestion)?\s*\.?\d|true\b|false\b)/i

const PAGE_NUMBER = /^(?:page\s*)?[-–—(]?\s*\d{1,4}\s*[-–—)]?(?:\s*(?:of|\/)\s*\d{1,4})?$/i

/** Removes lines repeated at the top or bottom of most pages, and page numbers. */
export function removeHeadersAndFooters(pages: string[][]): string[][] {
  const EDGE = 2
  const edgeIndexes = (lines: string[]) => {
    const filled = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0)
    return new Set([...filled.slice(0, EDGE), ...filled.slice(-EDGE)])
  }
  const counts = new Map<string, number>()
  if (pages.length >= 3) {
    for (const lines of pages) {
      const seen = new Set<string>()
      for (const i of edgeIndexes(lines)) seen.add(lines[i].trim())
      for (const key of seen) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const repeated = (key: string) => (counts.get(key) ?? 0) >= Math.max(3, pages.length * 0.6) && !CONTENT_LINE.test(key)
  return pages.map((lines) => {
    const edges = edgeIndexes(lines)
    return lines.filter((l, i) => !edges.has(i) || !(repeated(l.trim()) || PAGE_NUMBER.test(l.trim())))
  })
}

/** Joins words split by a hyphen at the end of a line: "para-\nsite" → "parasite". */
export function joinHyphenated(text: string): string {
  return text.replace(/([a-zÀ-ɏ])-\n([a-zÀ-ɏ])/g, "$1$2")
}

const MIN_PAGE_CHARS = 20
/** Pages checked for legacy Khmer fonts (font names need pdf.js's operator list). */
const FONT_CHECK_PAGES = 3

/** Reads a PDF's text. Throws PdfError("scanned") when there's no text layer to read. */
export async function extractPdf(
  data: ArrayBuffer,
  {
    onProgress,
    signal,
    loadPdfJs = loadPdfJsInBrowser,
  }: { onProgress?: (p: PdfProgress) => void; signal?: AbortSignal; loadPdfJs?: () => Promise<PdfJs> } = {}
): Promise<PdfResult> {
  const pdfjs = await loadPdfJs()
  if (signal?.aborted) throw new PdfError("cancelled")
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    disableFontFace: true,
    useWasm: false,
    useWorkerFetch: false,
    disableRange: true,
    disableAutoFetch: true,
    disableStream: true,
    // Nothing is fetched: no CMaps, fonts or other files from any server.
    useSystemFonts: false,
    stopAtErrors: false,
  })
  const abort = () => void task.destroy()
  signal?.addEventListener("abort", abort, { once: true })
  try {
    let doc
    try {
      doc = await task.promise
    } catch (err) {
      if (signal?.aborted) throw new PdfError("cancelled")
      const name = (err as { name?: string })?.name
      throw new PdfError(name === "PasswordException" ? "password" : "corrupt")
    }
    const pages: string[][] = []
    let emptyPages = 0
    let twoColumnPages = 0
    let uncertainColumnPages = 0
    let rotatedPages = 0
    let fontChecks = 0
    let legacyFont: string | undefined
    let checkedChars = 0
    let legacyChars = 0
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) throw new PdfError("cancelled")
      onProgress?.({ page: n, pages: doc.numPages })
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const layout = layoutPage(content.items as TextItemLike[])
      const chars = layout.lines.join("").replace(/\s/g, "").length
      if (chars < MIN_PAGE_CHARS) emptyPages++
      if (layout.columns === "two") twoColumnPages++
      if (layout.columns === "uncertain") uncertainColumnPages++
      if (layout.rotated) rotatedPages++
      // Font names (for Limon detection) on the first few text pages.
      if (chars >= MIN_PAGE_CHARS && fontChecks < FONT_CHECK_PAGES) {
        fontChecks++
        try {
          await page.getOperatorList()
          const legacyKeys = new Set<string>()
          for (const key of Object.keys(content.styles ?? {})) {
            const font = page.commonObjs.has(key) ? (page.commonObjs.get(key) as { name?: string } | undefined) : undefined
            if (isLegacyKhmerFont(font?.name)) {
              legacyKeys.add(key)
              legacyFont ??= font!.name!.replace(/^[A-Z]{6}\+/, "")
            }
          }
          for (const it of content.items as TextItemLike[]) {
            const n = (it.str ?? "").replace(/\s/g, "").length
            checkedChars += n
            if (it.fontName && legacyKeys.has(it.fontName)) legacyChars += n
          }
        } catch {
          // Font names are only a hint.
        }
      }
      pages.push(layout.lines)
      page.cleanup()
      // Let the page repaint (progress, typing) between pages of a long PDF.
      if (n % 5 === 0) await new Promise((r) => setTimeout(r, 0))
    }
    if (pages.length === 0 || emptyPages === pages.length) throw new PdfError("scanned")
    const text = joinHyphenated(
      removeHeadersAndFooters(pages)
        .map((lines) => lines.join("\n"))
        .join("\n")
    )
    if (text.replace(/\s/g, "").length < MIN_PAGE_CHARS) throw new PdfError("scanned")
    return {
      text,
      pages: pages.length,
      emptyPages,
      twoColumnPages,
      uncertainColumnPages,
      rotatedPages,
      legacyShare: checkedChars ? legacyChars / checkedChars : 0,
      ...(legacyFont ? { legacyFont } : {}),
    }
  } catch (err) {
    if (signal?.aborted) throw new PdfError("cancelled")
    throw err
  } finally {
    signal?.removeEventListener("abort", abort)
    void task.destroy()
  }
}
