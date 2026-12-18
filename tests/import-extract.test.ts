import { describe, expect, it } from "vitest"
import { zipSync, strToU8 } from "fflate"
import { documentXmlToText, extractDocx } from "@/lib/import/extract/docx"
import { extractPdf, itemsToLines, removeHeadersAndFooters, PdfError } from "@/lib/import/extract/pdf"
import { extractFile, fileKind, MAX_FILE_BYTES } from "@/lib/import/extract"
import { documentChecks, countInTitle } from "@/lib/import/checks"
import { parseImport, parseParts, type McqDraft } from "@/lib/import"

// All fixtures here are synthetic: generated in the test, never real users' files.

const loadPdfJs = () => import("pdfjs-dist/legacy/build/pdf.mjs")

// ---------- tiny DOCX builder ----------

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const para = (inner: string, numId?: number, ilvl = 0) =>
  `<w:p>${numId !== undefined ? `<w:pPr><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${inner}</w:t></w:r></w:p>`

function makeDocx(bodyXml: string, numberingXml?: string): ArrayBuffer {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>${bodyXml}</w:body></w:document>`),
  }
  if (numberingXml) files["word/numbering.xml"] = strToU8(`<?xml version="1.0"?><w:numbering ${W}>${numberingXml}</w:numbering>`)
  const zipped = zipSync(files)
  return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer
}

// ---------- tiny PDF builder (standard Helvetica, text lines or one image) ----------

const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`)

/** Each page is a list of lines; `null` makes an image-only (scanned-like) page. */
function makePdf(pages: (string[] | null)[]): ArrayBuffer {
  const objects: string[] = []
  const add = (body: string) => {
    objects.push(body)
    return objects.length
  }
  const catalog = add("") // filled later
  const pagesObj = add("")
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
  const image = add("<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\x80\nendstream")
  const kids: number[] = []
  for (const lines of pages) {
    const content = lines
      ? `BT /F1 11 Tf 14 TL 50 790 Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`
      : "q 500 0 0 700 50 50 cm /Im1 Do Q"
    const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Contents ${stream} 0 R /Resources << /Font << /F1 ${font} 0 R >> /XObject << /Im1 ${image} 0 R >> >> >>`
      )
    )
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`
  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`

  let out = "%PDF-1.4\n"
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  const bytes = Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff)
  return bytes.buffer
}

const fileOf = (data: ArrayBuffer | string, name: string, type = "") => new File([data], name, { type })

// ---------- Layout fixtures that mimic real exam files (synthetic content) ----------

/** "Question N" on its own line, A)–D), "Answer: X) … Explanation: …" on one line, wrapping, SECTION headers. */
function sectionedPdfLayout(numbers: number[]): string[] {
  const lines: string[] = ["Synthetic Biology MCQs for Students, Test Author", "", "SECTION 1: CELLS"]
  for (const n of numbers) {
    if (n === 6) lines.push("SECTION 2: GENETICS")
    lines.push(`Question ${n}`)
    if (n === 3) {
      // Option A on the question line, wrapping onto the next line.
      lines.push(`Which structure differs between plant and animal cells in question ${n}: A) The cell wall made of`, "cellulose fibres")
    } else {
      lines.push(`Which statement about topic ${n} is correct?`, `A) First option ${n}`)
    }
    lines.push(`B) Second option ${n}`, `C) Third option ${n}`, `D) Fourth option ${n}`)
    if (n === 4) {
      lines.push(`Answer: B) Second option ${n} which is long and wraps onto the`, `next line of the page Explanation: Wrapped answer with the explanation mid-line.`)
    } else {
      lines.push(`Answer: ${n === 3 ? "A) The cell wall made of cellulose fibres" : `B) Second option ${n}`} Explanation: Because ${n} is`, `explained over two lines.`)
    }
  }
  return lines
}

/** "1." numbering, A.–D., "Answer: C. text", a title line, blank lines like Word paragraphs. */
function numberedDocLayout(count: number, answerFor: (n: number) => string): string[] {
  const lines = ["Synthetic Chemistry MCQ Bank (Test Author)"]
  for (let n = 1; n <= count; n++) {
    const L = answerFor(n)
    lines.push(`${n}. What is property ${n}?`, "", `A. Alpha ${n}`, `B. Beta ${n}`, `C. Gamma ${n}`, `D. Delta ${n}`, "", `Answer: ${L}. ${{ A: "Alpha", B: "Beta", C: "Gamma", D: "Delta" }[L]} ${n}`, "")
  }
  return lines
}

describe("DOCX extraction", () => {
  it("turns paragraphs, tabs, breaks and table cells into lines", () => {
    const xml = `<w:document ${W}><w:body>
      ${para("Title &amp; more")}
      <w:p><w:r><w:t>A</w:t></w:r><w:r><w:tab/><w:t>tabbed</w:t></w:r><w:r><w:br/><w:t>next line</w:t></w:r></w:p>
      <w:p><w:r><w:t>Sp</w:t></w:r><w:r><w:t>lit run</w:t></w:r><w:r><w:delText>deleted</w:delText></w:r></w:p>
      <w:tbl><w:tr><w:tc>${para("cell one")}</w:tc><w:tc>${para("cell two")}</w:tc></w:tr></w:tbl>
      <w:p/>
    </w:body></w:document>`
    expect(documentXmlToText(xml).split("\n")).toEqual(["Title & more", "A\ttabbed", "next line", "Split run", "cell one", "cell two", ""])
  })

  it("writes Word's automatic numbering back as text (1., a), restart per level)", () => {
    const numbering = `<w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2)"/></w:lvl></w:abstractNum><w:num w:numId="3"><w:abstractNumId w:val="7"/></w:num>`
    const body = [
      para("Capital of France?", 3, 0),
      para("Berlin", 3, 1),
      para("Paris", 3, 1),
      para("Answer: B"),
      para("Largest ocean?", 3, 0),
      para("Atlantic", 3, 1),
      para("Pacific", 3, 1),
      para("Answer: B"),
    ].join("")
    const text = documentXmlToText(`<w:document ${W}><w:body>${body}</w:body></w:document>`, `<w:numbering ${W}>${numbering}</w:numbering>`)
    expect(text.split("\n")).toEqual([
      "1. Capital of France?",
      "A) Berlin",
      "B) Paris",
      "Answer: B",
      "2. Largest ocean?",
      "A) Atlantic",
      "B) Pacific",
      "Answer: B",
    ])
    const r = parseImport("mcq", text)
    expect(r.items.map((i) => [i.number, i.q, i.answer])).toEqual([
      [1, "Capital of France?", 1],
      [2, "Largest ocean?", 1],
    ])
  })

  it("skips the duplicate fallback copy of text boxes", () => {
    const xml = `<w:document ${W}><w:body><w:p><mc:AlternateContent><mc:Choice>${"<w:r><w:t>Box</w:t></w:r>"}</mc:Choice><mc:Fallback><w:r><w:t>Box</w:t></w:r></mc:Fallback></mc:AlternateContent></w:p></w:body></w:document>`
    expect(documentXmlToText(xml)).toBe("Box")
  })

  it("reads a generated .docx in the numbered layout and finds every question", async () => {
    const body = numberedDocLayout(30, (n) => (n % 5 === 0 ? "C" : "A")).map((l) => para(l)).join("")
    const r = await extractFile(fileOf(makeDocx(body), "Synthetic_Chemistry_30_MCQs.docx"))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const items = parseImport("mcq", r.text).items
    expect(items).toHaveLength(30)
    expect(items.every((i) => i.problems.length === 0)).toBe(true)
    expect(items[4]).toMatchObject({ number: 5, opts: ["Alpha 5", "Beta 5", "Gamma 5", "Delta 5"], answer: 2 })
  })

  it("refuses a file that isn't a Word document", async () => {
    await expect(extractDocx(new Uint8Array([1, 2, 3]).buffer)).rejects.toThrow()
    const r = await extractFile(fileOf("not a zip", "broken.docx"))
    expect(r).toEqual({ ok: false, reason: "corrupt" })
  })
})

describe("PDF extraction", () => {
  it("rebuilds lines from positioned text items", () => {
    const item = (str: string, x: number, y: number, w = str.length * 5) => ({ str, transform: [10, 0, 0, 10, x, y], width: w, height: 10 })
    const lines = itemsToLines([
      item("World", 80, 700),
      item("Hello", 50, 700, 25),
      item("Next", 50, 686),
      item("line", 75, 686.5, 20),
      item("After a gap", 50, 640),
    ])
    expect(lines).toEqual(["Hello World", "Next line", "", "After a gap"])
  })

  it("removes repeated headers, footers and page numbers but keeps question lines", () => {
    const pages = [1, 2, 3, 4].map((p) => [`Course handout`, `Question ${p * 10}`, `Body ${p}`, `${p}`])
    const cleaned = removeHeadersAndFooters(pages)
    expect(cleaned[0]).toEqual(["Question 10", "Body 1"])
    expect(cleaned[3]).toEqual(["Question 40", "Body 4"])
  })

  it("reads a generated multi-page PDF in the sectioned layout", async () => {
    const all = sectionedPdfLayout([1, 2, 3, 4, 5, 6, 7, 9, 9])
    const pages = [all.slice(0, 22), all.slice(22, 44), all.slice(44)].map((p, i) => ["Synthetic header", ...p, `Page ${i + 1}`])
    const progress: number[] = []
    const r = await extractPdf(makePdf(pages), { loadPdfJs, onProgress: (p) => progress.push(p.page) })
    expect(r.pages).toBe(3)
    expect(progress).toEqual([1, 2, 3])
    expect(r.text).not.toContain("Synthetic header")
    expect(r.text).not.toMatch(/^Page \d/m)

    const items = parseImport("mcq", r.text).items
    expect(items.map((i) => i.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 9])
    expect(items.every((i) => i.problems.length === 0)).toBe(true)
    expect(items[2]).toMatchObject({
      q: "Which structure differs between plant and animal cells in question 3:",
      opts: ["The cell wall made of cellulose fibres", "Second option 3", "Third option 3", "Fourth option 3"],
      answer: 0,
    })
    expect(items[3]).toMatchObject({ answer: 1, explanation: "Wrapped answer with the explanation mid-line." })
    expect(items[0].explanation).toBe("Because 1 is explained over two lines.")
    // SECTION headers never leak into explanations.
    expect(items.some((i) => /SECTION/.test(i.explanation ?? ""))).toBe(false)
  })

  it("says a PDF with only images is a scan", async () => {
    await expect(extractPdf(makePdf([null, null]), { loadPdfJs })).rejects.toMatchObject({ reason: "scanned" })
    const err = await extractPdf(makePdf([null]), { loadPdfJs }).catch((e) => e)
    expect(err).toBeInstanceOf(PdfError)
  })

  it("counts scanned pages inside a text PDF", async () => {
    const r = await extractPdf(makePdf([["1. A question long enough to count as text?", "A) yes", "B) no", "Answer: A"], null]), { loadPdfJs })
    expect(r.emptyPages).toBe(1)
  })

  it("reports a damaged PDF and stops when cancelled", async () => {
    await expect(extractPdf(new TextEncoder().encode("%PDF-1.4 garbage").buffer, { loadPdfJs })).rejects.toMatchObject({ reason: "corrupt" })
    const controller = new AbortController()
    controller.abort()
    await expect(extractPdf(makePdf([["x"]]), { loadPdfJs, signal: controller.signal })).rejects.toMatchObject({ reason: "cancelled" })
  })
})

describe("file kinds and limits", () => {
  it("knows the kinds", () => {
    expect(fileKind({ name: "a.PDF" })).toBe("pdf")
    expect(fileKind({ name: "a.docx" })).toBe("docx")
    expect(fileKind({ name: "a.doc" })).toBe("doc")
    expect(fileKind({ name: "a.json" })).toBe("json")
    expect(fileKind({ name: "a.md" })).toBe("text")
    expect(fileKind({ name: "a.png", type: "image/png" })).toBe("image")
    expect(fileKind({ name: "a.HEIC" })).toBe("image")
    expect(fileKind({ name: "a.odt" })).toBe("odt")
    expect(fileKind({ name: "a.rtf" })).toBe("rtf")
    expect(fileKind({ name: "a.pptx" })).toBe("pptx")
    expect(fileKind({ name: "a.xlsx" })).toBe("xlsx")
    expect(fileKind({ name: "a.tsv" })).toBe("csv")
    expect(fileKind({ name: "a.pages" })).toBe("apple")
    expect(fileKind({ name: "a.xls" })).toBe("xls")
    expect(fileKind({ name: "a.ppt" })).toBe("ppt")
    expect(fileKind({ name: "a.zip" })).toBe("unsupported")
  })

  it("refuses old .doc, unsupported and too-large files with a reason", async () => {
    expect(await extractFile(fileOf("x", "old.doc"))).toEqual({ ok: false, reason: "oldDoc" })
    expect(await extractFile(fileOf("x", "archive.zip"))).toEqual({ ok: false, reason: "unsupported" })
    expect(await extractFile(fileOf("x", "photo.jpg", "image/jpeg"))).toEqual({ ok: false, reason: "image" })
    expect(await extractFile(fileOf("x", "old.xls"))).toEqual({ ok: false, reason: "oldXls" })
    expect(await extractFile(fileOf("x", "old.ppt"))).toEqual({ ok: false, reason: "oldPpt" })
    expect(await extractFile(fileOf("x", "doc.pages"))).toEqual({ ok: false, reason: "apple" })
    const big = { name: "big.pdf", type: "application/pdf", size: MAX_FILE_BYTES + 1 } as File
    expect(await extractFile(big)).toEqual({ ok: false, reason: "tooLarge" })
  })

  it("reads text files as they are", async () => {
    const r = await extractFile(fileOf("1. Q?\nA) a\nB) b\nAnswer: A", "q.txt", "text/plain"))
    expect(r).toMatchObject({ ok: true, kind: "text", notes: [] })
  })
})

describe("document checks", () => {
  const letters = (n: number) => (n % 5 === 0 ? "C" : "A") // 80% A

  it("finds gaps, repeated numbers with different questions, bias and missing explanations", () => {
    const lines = numberedDocLayout(40, letters)
    // An extra, different question numbered 7 after 39 (like a stray copy-paste).
    lines.push("7. A different question with the same number?", "A. One", "B. Two", "Answer: B. Two")
    const text = lines.join("\n")
    const items = parseParts("mcq", [text]).items
    expect(items).toHaveLength(41)
    const checks = documentChecks("mcq", items, [{ text, name: "Synthetic_Chemistry_40_MCQs.docx" }])
    expect(checks.map((c) => c.code)).toEqual(["repeatedNumbers", "expectedCount", "answerBias", "noExplanations"])
    expect(checks[0].params).toMatchObject({ numbers: "7", count: 1 })
    expect(checks[1].params).toMatchObject({ expected: 40, found: 41, where: "fileName" })
    expect(checks[2].params).toMatchObject({ letter: "A" })
    expect(Number(checks[2].params.percent)).toBeGreaterThanOrEqual(78)
  })

  it("reports missing numbers and exact repeats, and keeps look-alikes with different options", () => {
    const block = (n: number, opts: string[]) => [`${n}. Same question text?`, ...opts.map((o, i) => `${"ABCD"[i]}. ${o}`), "Answer: A"]
    const text = [
      ...block(1, ["w", "x", "y", "z"]),
      ...block(2, ["p", "q", "r", "s"]), // same text, different options: not a repeat
      ...block(5, ["w", "x", "y", "z"]), // exact repeat of 1
    ].join("\n")
    const items = parseParts("mcq", [text]).items
    const checks = documentChecks("mcq", items)
    expect(checks.find((c) => c.code === "gaps")?.params.ranges).toBe("3–4")
    expect(checks.find((c) => c.code === "exactRepeats")?.params.count).toBe(1)
  })

  it("no bias warning for a balanced set, and explanations count", () => {
    const text = numberedDocLayout(20, (n) => "ABCD"[n % 4])
      .map((l) => (l.startsWith("Answer:") ? `${l}\nExplanation: why` : l))
      .join("\n")
    const checks = documentChecks("mcq", parseParts("mcq", [text]).items as McqDraft[])
    expect(checks).toEqual([])
  })

  it("reads the count promised by a title or file name", () => {
    expect(countInTitle("Course_Notes_324_MCQs_Author")).toBe(324)
    expect(countInTitle("Zoology 180 questions")).toBe(180)
    expect(countInTitle("Unit 3 Notes")).toBeNull()
    expect(countInTitle("Students_IU_180")).toBeNull()
  })

  it("flags scanned pages", () => {
    const text = numberedDocLayout(3, () => "A").join("\n")
    const checks = documentChecks("mcq", parseParts("mcq", [text]).items, [{ text, emptyPages: 2 }])
    expect(checks.find((c) => c.code === "emptyPages")?.params.count).toBe(2)
  })
})

describe("parser: layouts from PDF and Word documents", () => {
  it("splits an explanation written on the answer line", () => {
    const r = parseImport("mcq", "Question 1\nQ?\nA) Scolex\nB) Neck\nC) Proglottid\nAnswer: C) Proglottid Explanation: Segments hold eggs.").items[0]
    expect(r).toMatchObject({ number: 1, q: "Q?", answer: 2, explanation: "Segments hold eggs.", problems: [] })
  })

  it("ends a question at a SECTION / PART / CHAPTER header", () => {
    const r = parseImport(
      "mcq",
      "1. One?\nA) a\nB) b\nAnswer: A\nExplanation: first\nSECTION 2: NEXT TOPIC\n2. Two?\nA) a\nB) b\nAnswer: B\nPart III – More\n3. Three?\nA) a\nB) b\nAnswer: A"
    ).items
    expect(r.map((i) => i.explanation ?? "")).toEqual(["first", "", ""])
    expect(r.map((i) => i.number)).toEqual([1, 2, 3])
  })

  it("joins wrapped option lines in numbered documents", () => {
    const r = parseImport("mcq", "Question 7\nWhich?\nA) A long option that wraps\nonto a second line\nB) Short\nAnswer: A").items[0]
    expect(r.opts).toEqual(["A long option that wraps onto a second line", "Short"])
  })
})
