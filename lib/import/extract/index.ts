// Turns a chosen file into text for the import parser, entirely in the browser: the
// file is never uploaded. Readers for PDF, Word, OpenDocument, RTF, PowerPoint and
// spreadsheets are loaded only when such a file is chosen (dynamic import), so no page
// pays for them otherwise.

import type { ImportKind } from "../types"
import { decodeText } from "./encoding"

export type FileKind =
  | "pdf"
  | "docx"
  | "odt"
  | "rtf"
  | "pptx"
  | "xlsx"
  | "csv"
  | "text"
  | "json"
  | "doc" // Word 97–2003
  | "xls" // Excel 97–2003
  | "ppt" // PowerPoint 97–2003
  | "apple" // Pages / Numbers / Keynote
  | "image"
  | "unsupported"

/** Files above this size are refused before reading (about 30 MB). */
export const MAX_FILE_BYTES = 30 * 1024 * 1024
/** Above this share of text in a legacy Khmer font, the file can't be read as Khmer. */
const LEGACY_FONT_LIMIT = 0.3

export type ExtractFailure =
  | "tooLarge" // over MAX_FILE_BYTES
  | "oldDoc" // .doc: save as .docx or PDF first
  | "oldXls" // .xls: save as .xlsx or CSV first
  | "oldPpt" // .ppt: save as .pptx or PDF first
  | "apple" // Pages / Numbers / Keynote: export first
  | "image" // a photo or screenshot: use Create with AI
  | "unsupported" // anything else
  | "scanned" // a PDF with no text layer (images only)
  | "password" // a password-protected PDF
  | "legacyKhmer" // text in a legacy Khmer font (Limon…): convert to Unicode first
  | "tableNotUnderstood" // a spreadsheet without a recognisable header
  | "readingTable" // a spreadsheet chosen in the reading editor
  | "corrupt" // can't be opened
  | "empty" // opened, but has no text
  | "cancelled"

/** Things the preview should mention about how the file was read. */
export type ExtractNoteCode =
  | "emptyPages" // {count} PDF pages had no text
  | "twoColumns" // {count} PDF pages were read as two columns
  | "uncertainColumns" // {count} PDF pages may have two columns
  | "rotatedPages" // {count} PDF pages had rotated text
  | "legacyKhmerPart" // part of the text uses a legacy Khmer font {font}
  | "encodingFallback" // decoded as Windows-1252
  | "headerGuessed" // a spreadsheet without a header row; columns assumed
  | "sheets" // {count} sheets were read
  | "slides" // {count} slides were read

export interface ExtractNote {
  code: ExtractNoteCode
  count?: number
  detail?: string
}

export type ExtractResult =
  | { ok: true; text: string; kind: FileKind; pages?: number; emptyPages?: number; notes: ExtractNote[] }
  | { ok: false; reason: ExtractFailure; detail?: string }

export interface ExtractProgress {
  page: number
  pages: number
}

/** The kind of a file, by its name (and type as a fallback). */
export function fileKind(file: { name: string; type?: string }): FileKind {
  const name = file.name.toLowerCase()
  const type = file.type ?? ""
  const ext = name.match(/\.([a-z0-9]+)$/)?.[1] ?? ""
  if (ext === "pdf" || type === "application/pdf") return "pdf"
  if (ext === "docx" || ext === "docm" || ext === "dotx" || type.includes("wordprocessingml")) return "docx"
  if (ext === "odt" || ext === "ott" || type === "application/vnd.oasis.opendocument.text") return "odt"
  if (ext === "rtf" || type === "application/rtf" || type === "text/rtf") return "rtf"
  if (ext === "pptx" || ext === "ppsx" || type.includes("presentationml")) return "pptx"
  if (ext === "xlsx" || ext === "xlsm" || type.includes("spreadsheetml")) return "xlsx"
  if (ext === "csv" || ext === "tsv" || type === "text/csv" || type === "text/tab-separated-values") return "csv"
  if (ext === "json" || type === "application/json") return "json"
  if (ext === "doc" || ext === "dot" || type === "application/msword") return "doc"
  if (ext === "xls" || type === "application/vnd.ms-excel") return "xls"
  if (ext === "ppt" || ext === "pps" || type === "application/vnd.ms-powerpoint") return "ppt"
  if (ext === "pages" || ext === "numbers" || ext === "key") return "apple"
  if (/^(?:jpe?g|png|gif|webp|heic|heif|bmp|tiff?|avif)$/.test(ext) || type.startsWith("image/")) return "image"
  if (/^(?:txt|md|markdown|text)$/.test(ext) || type.startsWith("text/")) return "text"
  return "unsupported"
}

/** The file picker's accept list: everything the import can read. */
export const ACCEPT_FILES = [
  ".pdf", ".docx", ".odt", ".rtf", ".pptx", ".xlsx", ".csv", ".tsv", ".json", ".txt", ".md", ".markdown",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/rtf", "text/csv", "application/json", "text/plain", "text/markdown",
].join(",")

const REFUSED: Partial<Record<FileKind, ExtractFailure>> = {
  doc: "oldDoc",
  xls: "oldXls",
  ppt: "oldPpt",
  apple: "apple",
  image: "image",
  unsupported: "unsupported",
}

/** Reads a supported file as question text. Never throws. */
export async function extractFile(
  file: File,
  {
    onProgress,
    signal,
    importKind = "mcq",
    loadPdfJs,
  }: {
    onProgress?: (p: ExtractProgress) => void
    signal?: AbortSignal
    importKind?: ImportKind
    /** Tests pass pdf.js's Node build here; the browser loads it with its own worker. */
    loadPdfJs?: () => Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")>
  } = {}
): Promise<ExtractResult> {
  const kind = fileKind(file)
  const refused = REFUSED[kind]
  if (refused) return { ok: false, reason: refused }
  if (file.size > MAX_FILE_BYTES) return { ok: false, reason: "tooLarge" }

  try {
    const data = await file.arrayBuffer()
    if (signal?.aborted) return { ok: false, reason: "cancelled" }
    const notes: ExtractNote[] = []
    const ok = (text: string, extra: Partial<Extract<ExtractResult, { ok: true }>> = {}): ExtractResult =>
      text.replace(/\*\*/g, "").trim() ? { ok: true, text, kind, notes, ...extra } : { ok: false, reason: "empty" }
    /** Text from a document with font information: refuse or note legacy Khmer fonts. */
    const withFonts = (r: { text: string; legacyShare: number; legacyFont?: string }): ExtractResult => {
      if (r.legacyShare >= LEGACY_FONT_LIMIT) return { ok: false, reason: "legacyKhmer", detail: r.legacyFont }
      if (r.legacyShare > 0) notes.push({ code: "legacyKhmerPart", detail: r.legacyFont })
      return ok(r.text)
    }

    if (kind === "text" || kind === "json") {
      const decoded = decodeText(data)
      if (decoded.encoding === "windows-1252") notes.push({ code: "encodingFallback" })
      return ok(decoded.text)
    }
    if (kind === "csv") {
      const { parseDelimited } = await import("./sheets")
      const { tableToText } = await import("./table")
      const decoded = decodeText(data)
      if (decoded.encoding === "windows-1252") notes.push({ code: "encodingFallback" })
      const delimiter = file.name.toLowerCase().endsWith(".tsv") ? "\t" : undefined
      const table = tableToText(parseDelimited(decoded.text, delimiter), importKind)
      if (typeof table === "string") return { ok: false, reason: table }
      if (table.guessed) notes.push({ code: "headerGuessed" })
      return ok(table.text)
    }
    if (kind === "xlsx") {
      const { readXlsx } = await import("./sheets")
      const { tableToText } = await import("./table")
      let book
      try {
        book = readXlsx(data)
      } catch {
        return { ok: false, reason: "corrupt" }
      }
      if (book.legacyShare >= LEGACY_FONT_LIMIT) return { ok: false, reason: "legacyKhmer", detail: book.legacyFont }
      const parts: string[] = []
      let failure: ExtractFailure = "tableNotUnderstood"
      for (const sheet of book.sheets) {
        const table = tableToText(sheet.rows, importKind)
        if (typeof table === "string") {
          if (table === "readingTable") failure = table
          continue
        }
        if (table.guessed) notes.push({ code: "headerGuessed", detail: sheet.name })
        parts.push(table.text)
      }
      if (parts.length === 0) return { ok: false, reason: failure }
      if (parts.length > 1) notes.push({ code: "sheets", count: parts.length })
      if (book.legacyShare > 0) notes.push({ code: "legacyKhmerPart", detail: book.legacyFont })
      // Each sheet's numbering may restart at 1: keep them apart.
      return ok(parts.join("\n\n"))
    }
    if (kind === "docx") {
      const { extractDocx, DocxError } = await import("./docx")
      try {
        return withFonts(await extractDocx(data))
      } catch (err) {
        if (err instanceof DocxError) return { ok: false, reason: err.reason === "empty" ? "empty" : "corrupt" }
        throw err
      }
    }
    if (kind === "odt") {
      const { extractOdt } = await import("./odt")
      return withFonts(await extractOdt(data))
    }
    if (kind === "rtf") {
      const { rtfToText } = await import("./rtf")
      return withFonts(rtfToText(new TextDecoder("latin1").decode(data)))
    }
    if (kind === "pptx") {
      const { extractPptx } = await import("./pptx")
      const r = extractPptx(data)
      notes.push({ code: "slides", count: r.slides })
      return withFonts(r)
    }

    const { extractPdf, PdfError } = await import("./pdf")
    try {
      const r = await extractPdf(data, { onProgress, signal, ...(loadPdfJs ? { loadPdfJs } : {}) })
      if (r.legacyShare >= LEGACY_FONT_LIMIT) return { ok: false, reason: "legacyKhmer", detail: r.legacyFont }
      if (r.legacyFont) notes.push({ code: "legacyKhmerPart", detail: r.legacyFont })
      if (r.emptyPages) notes.push({ code: "emptyPages", count: r.emptyPages })
      if (r.twoColumnPages) notes.push({ code: "twoColumns", count: r.twoColumnPages })
      if (r.uncertainColumnPages) notes.push({ code: "uncertainColumns", count: r.uncertainColumnPages })
      if (r.rotatedPages) notes.push({ code: "rotatedPages", count: r.rotatedPages })
      return ok(r.text, { pages: r.pages, emptyPages: r.emptyPages })
    } catch (err) {
      if (err instanceof PdfError) return { ok: false, reason: err.reason }
      throw err
    }
  } catch {
    return { ok: false, reason: signal?.aborted ? "cancelled" : "corrupt" }
  }
}
