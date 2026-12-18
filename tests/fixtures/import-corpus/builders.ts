// Builders for the synthetic import corpus. Every file is generated here, in code:
// no real user content. Word/OpenDocument/PowerPoint/Excel files are zipped with fflate;
// PDFs are written object by object (including a password-protected one).

import { createHash } from "node:crypto"
import { strToU8, zipSync } from "fflate"

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const toArrayBuffer = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer
const zip = (files: Record<string, string>) =>
  toArrayBuffer(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))))

// ---------- Word ----------

export interface DocxRun {
  text: string
  bold?: boolean
  underline?: boolean
  highlight?: string
  color?: string
  font?: string
}
export interface DocxPara {
  runs: DocxRun[] | string
  numId?: number
  ilvl?: number
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'

function docxRun(r: DocxRun): string {
  const props = [
    r.bold ? "<w:b/>" : "",
    r.underline ? '<w:u w:val="single"/>' : "",
    r.highlight ? `<w:highlight w:val="${r.highlight}"/>` : "",
    r.color ? `<w:color w:val="${r.color}"/>` : "",
    r.font ? `<w:rFonts w:ascii="${r.font}" w:hAnsi="${r.font}" w:cs="${r.font}"/>` : "",
  ].join("")
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`
}

export function docxPara(p: DocxPara | string): string {
  const para = typeof p === "string" ? { runs: p } : p
  const runs = typeof para.runs === "string" ? [{ text: para.runs }] : para.runs
  const numPr = para.numId !== undefined ? `<w:pPr><w:numPr><w:ilvl w:val="${para.ilvl ?? 0}"/><w:numId w:val="${para.numId}"/></w:numPr></w:pPr>` : ""
  return `<w:p>${numPr}${runs.map(docxRun).join("")}</w:p>`
}

/** A table whose cells hold one paragraph each. */
export function docxTable(rows: string[][]): string {
  return `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${docxPara(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`
}

/** Numbering: list 1 = decimal "1." questions; list 2 = upper-letter "A." options; list 3 = bullets. */
export const DOCX_NUMBERING = `<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="2"/></w:num>`

export function makeDocx(body: (DocxPara | string)[] | string, opts: { numbering?: string; defaultFont?: string } = {}): ArrayBuffer {
  const xml = typeof body === "string" ? body : body.map(docxPara).join("")
  const files: Record<string, string> = {
    "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    "word/document.xml": `<?xml version="1.0"?><w:document ${W}><w:body>${xml}</w:body></w:document>`,
  }
  if (opts.numbering) files["word/numbering.xml"] = `<?xml version="1.0"?><w:numbering ${W}>${opts.numbering}</w:numbering>`
  if (opts.defaultFont) {
    files["word/styles.xml"] = `<?xml version="1.0"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${opts.defaultFont}" w:hAnsi="${opts.defaultFont}"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`
  }
  return zip(files)
}

// ---------- OpenDocument ----------

export function makeOdt(bodyXml: string, autoStyles = ""): ArrayBuffer {
  return zip({
    mimetype: "application/vnd.oasis.opendocument.text",
    "content.xml": `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"><office:font-face-decls><style:font-face style:name="Limon S1" svg:font-family="'Limon S1'"/></office:font-face-decls><office:automatic-styles>${autoStyles}</office:automatic-styles><office:body><office:text>${bodyXml}</office:text></office:body></office:document-content>`,
  })
}

// ---------- PowerPoint ----------

export interface Slide {
  title: string
  body: (string | { text: string; bold?: boolean })[]
  notes?: string
}

export function makePptx(slides: Slide[]): ArrayBuffer {
  const P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  const para = (t: string | { text: string; bold?: boolean }) => {
    const { text, bold } = typeof t === "string" ? { text: t, bold: false } : t
    return `<a:p><a:r><a:rPr lang="en-US"${bold ? ' b="1"' : ""}/><a:t>${esc(text)}</a:t></a:r></a:p>`
  }
  const files: Record<string, string> = { "[Content_Types].xml": "<Types/>" }
  slides.forEach((s, i) => {
    const n = i + 1
    files[`ppt/slides/slide${n}.xml`] =
      `<?xml version="1.0"?><p:sld ${P}><p:cSld><p:spTree>` +
      `<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody>${para(s.title)}</p:txBody></p:sp>` +
      `<p:sp><p:nvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${s.body.map(para).join("")}</p:txBody></p:sp>` +
      `</p:spTree></p:cSld></p:sld>`
    if (s.notes) {
      files[`ppt/slides/_rels/slide${n}.xml.rels`] = `<Relationships><Relationship Id="rId2" Target="../notesSlides/notesSlide${n}.xml"/></Relationships>`
      files[`ppt/notesSlides/notesSlide${n}.xml`] = `<p:notes ${P}><p:cSld><p:spTree><p:sp><p:txBody>${para(s.notes)}</p:txBody></p:sp></p:spTree></p:cSld></p:notes>`
    }
  })
  return zip(files)
}

// ---------- Excel ----------

/** Sheets of rows; strings go to sharedStrings, numbers stay numbers. `font` styles every cell. */
export function makeXlsx(sheets: { name: string; rows: (string | number)[][] }[], opts: { font?: string } = {}): ArrayBuffer {
  const shared: string[] = []
  const idx = (s: string) => {
    let i = shared.indexOf(s)
    if (i < 0) i = shared.push(s) - 1
    return i
  }
  const col = (i: number) => String.fromCharCode(65 + i)
  const files: Record<string, string> = {
    "[Content_Types].xml": "<Types/>",
    "xl/workbook.xml": `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
      .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}</Relationships>`,
  }
  sheets.forEach((s, si) => {
    const rows = s.rows
      .map(
        (r, ri) =>
          `<row r="${ri + 1}">${r
            .map((c, ci) =>
              typeof c === "number"
                ? `<c r="${col(ci)}${ri + 1}"${opts.font ? ' s="1"' : ""}><v>${c}</v></c>`
                : `<c r="${col(ci)}${ri + 1}" t="s"${opts.font ? ' s="1"' : ""}><v>${idx(c)}</v></c>`
            )
            .join("")}</row>`
      )
      .join("")
    files[`xl/worksheets/sheet${si + 1}.xml`] = `<worksheet><sheetData>${rows}</sheetData></worksheet>`
  })
  files["xl/sharedStrings.xml"] = `<sst>${shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`
  if (opts.font) {
    files["xl/styles.xml"] = `<styleSheet><fonts count="2"><font><name val="Calibri"/></font><font><name val="${opts.font}"/></font></fonts><cellXfs count="2"><xf fontId="0"/><xf fontId="1"/></cellXfs></styleSheet>`
  }
  return zip(files)
}

// ---------- PDF ----------

const pdfEsc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`)

export interface PdfPage {
  /** Lines drawn top to bottom at x (default 50). */
  lines?: string[]
  /** Extra blocks of lines at other positions (e.g. a second column). */
  blocks?: { x: number; y: number; lines: string[] }[]
  /** Draw the lines rotated by 90° (page /Rotate 90 so it reads upright). */
  rotated?: boolean
  /** An image instead of text (a scanned page). */
  image?: boolean
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = Array.from({ length: 256 }, (_, i) => i)
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = new Uint8Array(data.length)
  let i = 0
  j = 0
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255
    j = (j + s[i]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255]
  }
  return out
}

const PAD = Uint8Array.from([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
])
const padPw = (pw: string) => Uint8Array.from([...Buffer.from(pw, "latin1").subarray(0, 32), ...PAD].slice(0, 32))
const md5 = (...parts: Uint8Array[]) => new Uint8Array(createHash("md5").update(Buffer.concat(parts)).digest())
const hex = (u: Uint8Array) => Buffer.from(u).toString("hex")

/**
 * A small PDF. `font` sets the BaseFont name (e.g. "LimonS1" for a legacy Khmer font);
 * `userPassword` encrypts it (RC4 40-bit, standard security handler R2).
 */
export function makePdf(pages: PdfPage[], opts: { font?: string; userPassword?: string } = {}): ArrayBuffer {
  const objects: string[] = []
  const add = (body: string) => objects.push(body)
  add("") // 1 catalog
  add("") // 2 pages
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /${opts.font ?? "Helvetica"} /Encoding /WinAnsiEncoding >>`) // 3
  add("<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\x80\nendstream") // 4
  const kids: number[] = []
  for (const page of pages) {
    let content: string
    if (page.image) content = "q 500 0 0 700 50 50 cm /Im1 Do Q"
    else if (page.rotated) {
      // Text runs upwards; successive lines move right. Page /Rotate 90 shows it upright.
      content = `BT /F1 11 Tf 14 TL 0 1 -1 0 60 60 Tm ${(page.lines ?? []).map((l) => `(${pdfEsc(l)}) Tj T*`).join(" ")} ET`
    } else {
      const blocks = [{ x: 50, y: 790, lines: page.lines ?? [] }, ...(page.blocks ?? [])]
      content = blocks
        .filter((b) => b.lines.length)
        .map((b) => `BT /F1 10 Tf 13 TL ${b.x} ${b.y} Td ${b.lines.map((l) => `(${pdfEsc(l)}) Tj T*`).join(" ")} ET`)
        .join("\n")
    }
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
    const contentId = objects.length
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]${page.rotated ? " /Rotate 90" : ""} /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >> >>`
    )
    kids.push(objects.length)
  }
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>"
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`

  const id = md5(strToU8("synthetic-corpus"))
  let encrypt = ""
  if (opts.userPassword !== undefined) {
    // Standard security handler, revision 2, 40-bit RC4 (enough to require the password).
    const ownerKey = md5(padPw("owner")).subarray(0, 5)
    const O = rc4(ownerKey, padPw(opts.userPassword))
    const P = -4
    const pBytes = new Uint8Array(new Int32Array([P]).buffer)
    const key = md5(padPw(opts.userPassword), O, pBytes, id).subarray(0, 5)
    const U = rc4(key, PAD)
    add(`<< /Filter /Standard /V 1 /R 2 /O <${hex(O)}> /U <${hex(U)}> /P ${P} >>`)
    encrypt = ` /Encrypt ${objects.length} 0 R`
  }

  let out = "%PDF-1.4\n"
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encrypt} /ID [<${hex(id)}> <${hex(id)}>] >>\nstartxref\n${xref}\n%%EOF\n`
  return toArrayBuffer(Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff))
}

// ---------- Text encodings ----------

export function utf16(text: string, endian: "le" | "be", bom = true): ArrayBuffer {
  const units = [...(bom ? "﻿" : ""), ...text].join("")
  const out = new Uint8Array(units.length * 2)
  for (let i = 0; i < units.length; i++) {
    const c = units.charCodeAt(i)
    out[i * 2 + (endian === "le" ? 0 : 1)] = c & 0xff
    out[i * 2 + (endian === "le" ? 1 : 0)] = c >> 8
  }
  return toArrayBuffer(out)
}

export function windows1252(text: string): ArrayBuffer {
  const map: Record<string, number> = { "€": 0x80, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97 }
  return toArrayBuffer(Uint8Array.from([...text].map((c) => map[c] ?? (c.charCodeAt(0) & 0xff))))
}

export const utf8 = (text: string, bom = false) => toArrayBuffer(strToU8((bom ? "﻿" : "") + text))
