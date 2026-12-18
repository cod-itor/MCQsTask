// The synthetic import corpus: one generated sample per way teachers and students write
// question banks, with what the importer must do with it. Used by tests/import-corpus.test.ts
// (and it prints the support matrix). No real user content.

import type { ImportKind } from "@/lib/import"
import {
  DOCX_NUMBERING,
  docxPara,
  docxTable,
  makeDocx,
  makeOdt,
  makePdf,
  makePptx,
  makeXlsx,
  utf16,
  utf8,
  windows1252,
  type DocxPara,
} from "./builders"

export type Support = "supported" | "partly" | "message"

export interface CorpusFile {
  name: string
  data: ArrayBuffer
  type?: string
}

/** What a case must produce. Omitted fields aren't checked. */
export interface Expect {
  /** Extraction fails with this reason (the message the user sees). */
  reason?: string
  /** Number of multiple-choice items found. */
  count?: number
  /** Correct answers as letters, in order ("?" = none). */
  answers?: string
  /** Question numbers, in order. */
  numbers?: number[]
  /** Option texts of the first item. */
  firstOptions?: string[]
  /** Document checks that must appear. */
  checks?: string[]
  /** Document checks that must not appear. */
  noChecks?: string[]
  /** Extraction notes that must appear. */
  notes?: string[]
  /** Problems that must appear on some item. */
  problems?: string[]
  /** Items skipped as not multiple choice. */
  skipped?: number
  /** Text that must appear in some question (e.g. joined hyphenation, stems). */
  questionContains?: string[]
  /** Text that must not appear in any question, option or explanation. */
  nowhere?: string[]
  /** Explanations found. */
  explanations?: number
}

export interface CorpusCase {
  id: string
  group: string
  title: string
  support: Support
  /** What's lost when partly supported, or the message when not supported. */
  remark?: string
  kind?: ImportKind
  file: () => CorpusFile
  expect: Expect
}

const q4 = (n: number, q: string, answerLine = "Answer: B", opts = ["Alpha", "Beta", "Gamma", "Delta"]) =>
  [`${n}. ${q}`, ...opts.map((o, i) => `${"ABCD"[i]}. ${o}`), answerLine, ""].join("\n")
const txt = (name: string, text: string): CorpusFile => ({ name, data: utf8(text), type: "text/plain" })

/** A bank in the "1." / "A." / bold-correct-option layout, as Word paragraphs. */
function boldAnswerDocx(mark: (text: string) => DocxPara): ArrayBuffer {
  const paras: (DocxPara | string)[] = ["Synthetic Quiz (Word, bold answers)"]
  const answers = [1, 3, 0]
  answers.forEach((a, k) => {
    paras.push(`${k + 1}. Which option is correct in item ${k + 1}?`)
    ;["First", "Second", "Third", "Fourth"].forEach((o, i) => paras.push(i === a ? mark(`${"ABCD"[i]}. ${o} ${k + 1}`) : `${"ABCD"[i]}. ${o} ${k + 1}`))
  })
  return makeDocx(paras)
}

const KHMER_Q = [
  "១. តើកោសិកាប្រើអ្វីដើម្បីផលិតថាមពល?",
  "ក. ស្នូល",
  "ខ. មីតូកុងដ្រី",
  "គ. រីបូសូម",
  "ឃ. ភ្នាសកោសិកា",
  "ចម្លើយ៖ ខ",
  "ពន្យល់៖ មីតូកុងដ្រីផលិតថាមពល។",
  "២. ទឹកមានរូបមន្តអ្វី?",
  "ក. H2O",
  "ខ. CO2",
  "ចម្លើយ៖ ក",
]

/** Limon S1 text as stored (ASCII/Latin-1 codes that the font draws as Khmer). */
const LIMON = "sMNYr TI1 etIekasikaeRbIG¶IedIm,IpliténamBl ? k> RsUl x> mItUkugRdI K> rIbUsUm X> PñaskaesIka cemøIy³ x"

export const CORPUS: CorpusCase[] = [
  // ---------------- File types ----------------
  {
    id: "pdf-text",
    group: "File types",
    title: "PDF with a text layer",
    support: "supported",
    file: () => ({
      name: "bank.pdf",
      data: makePdf([
        { lines: ["Synthetic Biology MCQs", "SECTION 1: CELLS", "Question 1", "Which organelle makes ATP?", "A) Nucleus", "B) Mitochondrion", "C) Ribosome", "D) Golgi", "Answer: B) Mitochondrion Explanation: It runs respiration."] },
        { lines: ["Question 2", "Which holds DNA?", "A) Nucleus", "B) Ribosome", "Answer: A) Nucleus Explanation: The nucleus stores it."] },
      ]),
    }),
    expect: { count: 2, answers: "BA", explanations: 2, nowhere: ["SECTION"] },
  },
  {
    id: "pdf-scanned",
    group: "File types",
    title: "PDF scanned (images only)",
    support: "message",
    remark: "“This PDF is a scan…” with a Create with AI button",
    file: () => ({ name: "scan.pdf", data: makePdf([{ image: true }, { image: true }]) }),
    expect: { reason: "scanned" },
  },
  {
    id: "pdf-partly-scanned",
    group: "File types",
    title: "PDF partly scanned",
    support: "partly",
    remark: "Text pages are read; scanned pages are counted and reported (their questions are missing)",
    file: () => ({ name: "mixed.pdf", data: makePdf([{ lines: [q4(1, "Which is right?")] .join("\n").split("\n") }, { image: true }]) }),
    expect: { count: 1, notes: ["emptyPages"], checks: ["emptyPages"] },
  },
  {
    id: "pdf-password",
    group: "File types",
    title: "PDF password-protected",
    support: "message",
    remark: "“This PDF is protected with a password…”",
    file: () => ({ name: "locked.pdf", data: makePdf([{ lines: ["1. Secret?"] }], { userPassword: "secret" }) }),
    expect: { reason: "password" },
  },
  {
    id: "pdf-two-columns",
    group: "File types",
    title: "PDF in two columns",
    support: "supported",
    remark: "Clear two-column pages are read left column, then right; unclear ones get a warning",
    file: () => {
      const col = (from: number) =>
        [from, from + 1, from + 2].flatMap((n) => [`${n}. Question number ${n}?`, `A) Left ${n}`, `B) Right ${n}`, `Answer: B`])
      return { name: "two-columns.pdf", data: makePdf([{ lines: [], blocks: [{ x: 40, y: 790, lines: col(1) }, { x: 320, y: 790, lines: col(4) }] }]) }
    },
    expect: { count: 6, numbers: [1, 2, 3, 4, 5, 6], answers: "BBBBBB", notes: ["twoColumns"] },
  },
  {
    id: "pdf-rotated",
    group: "File types",
    title: "PDF with rotated pages",
    support: "supported",
    file: () => ({ name: "rotated.pdf", data: makePdf([{ rotated: true, lines: q4(1, "Sideways question?").split("\n") }]) }),
    expect: { count: 1, answers: "B", notes: ["rotatedPages"] },
  },
  {
    id: "pdf-hyphenation",
    group: "Text cleanup",
    title: "PDF words hyphenated across lines",
    support: "supported",
    file: () => ({ name: "hyphen.pdf", data: makePdf([{ lines: ["1. Which para-", "site causes malaria?", "A) Plasmodium", "B) Giardia", "Answer: A"] }]) }),
    expect: { count: 1, questionContains: ["parasite causes malaria"] },
  },
  {
    id: "pdf-limon",
    group: "Khmer",
    title: "PDF in a legacy Khmer font (Limon)",
    support: "message",
    remark: "“This file uses an old Khmer font (Limon)…” (font name read by pdf.js)",
    file: () => ({ name: "limon.pdf", data: makePdf([{ lines: [LIMON, LIMON, LIMON] }], { font: "LimonS1" }) }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "docx",
    group: "File types",
    title: "Word (.docx)",
    support: "supported",
    file: () => ({ name: "bank.docx", data: makeDocx([q4(1, "First?"), q4(2, "Second?", "Answer: C")].join("\n").split("\n")) }),
    expect: { count: 2, answers: "BC", noChecks: ["brokenKhmer", "legacyKhmerText", "uncertainColumns"] },
  },
  {
    id: "odt",
    group: "File types",
    title: "OpenDocument (.odt, LibreOffice / Google Docs)",
    support: "supported",
    file: () => ({
      name: "bank.odt",
      data: makeOdt(
        `<text:list text:style-name="L1"><text:list-item><text:p>Which gas do plants take in?</text:p></text:list-item></text:list>` +
          `<text:p>A. Oxygen</text:p><text:p text:style-name="Pbold">B. Carbon dioxide</text:p><text:p>C. Helium</text:p>` +
          `<text:list text:style-name="L1" text:continue-numbering="true"><text:list-item><text:p>Which is a noble gas?</text:p></text:list-item></text:list>` +
          `<text:p>A. Neon</text:p><text:p>B. <text:span text:style-name="T1">Nitrogen</text:span></text:p><text:p>Answer: A</text:p>`,
        `<style:style style:name="Pbold" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style>` +
          `<style:style style:name="T1" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>` +
          `<text:list-style style:name="L1"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."/></text:list-style>`
      ),
    }),
    expect: { count: 2, numbers: [1, 2], answers: "BA" },
  },
  {
    id: "odt-limon",
    group: "Khmer",
    title: "OpenDocument in a legacy Khmer font",
    support: "message",
    remark: "“This file uses an old Khmer font…”",
    file: () => ({
      name: "limon.odt",
      data: makeOdt(`<text:p text:style-name="PL">${LIMON}</text:p><text:p text:style-name="PL">${LIMON}</text:p>`, `<style:style style:name="PL" style:family="paragraph"><style:text-properties style:font-name="Limon S1"/></style:style>`),
    }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "rtf",
    group: "File types",
    title: "Rich Text (.rtf)",
    support: "supported",
    file: () => ({
      name: "bank.rtf",
      data: utf8(
        String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0\fswiss Arial;}}{\colortbl;\red0\green0\blue0;\red255\green0\blue0;}` +
          String.raw`{\*\generator Synthetic;}\f0 Synthetic quiz\par ` +
          String.raw`{\listtext 1.\tab}Which city is the capital of France?\par A. Berlin\par {\b B. Paris}\par C. Rome\par ` +
          String.raw`{\listtext 2.\tab}Caf\'e9 is spelled with which letter?\par A. \u233?e\par B. o\par Answer: A\par }`
      ),
    }),
    expect: { count: 2, answers: "BA", firstOptions: ["Berlin", "Paris", "Rome"] },
  },
  {
    id: "rtf-limon",
    group: "Khmer",
    title: "RTF in a legacy Khmer font",
    support: "message",
    file: () => ({ name: "limon.rtf", data: utf8(String.raw`{\rtf1\ansi{\fonttbl{\f0 Limon S1;}}\f0 ` + LIMON + String.raw`\par ` + LIMON + String.raw`\par }`) }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "pptx",
    group: "File types",
    title: "PowerPoint (.pptx), one question per slide",
    support: "supported",
    remark: "Unlettered bullet options get A) B) C); answers from an Answer line, a bold option or the speaker notes",
    file: () => ({
      name: "quiz.pptx",
      data: makePptx([
        { title: "Which planet is red?", body: ["Venus", "Mars", "Jupiter"], notes: "Answer: B" },
        { title: "Which is the largest ocean?", body: ["Atlantic", { text: "Pacific", bold: true }, "Indian"] },
        { title: "2 + 2 = ?", body: ["A) 3", "B) 4", "Answer: B"] },
      ]),
    }),
    expect: { count: 3, answers: "BBB", notes: ["slides"] },
  },
  {
    id: "xlsx-header",
    group: "Spreadsheets",
    title: "Excel bank with a header row (any column order, Khmer headers)",
    support: "supported",
    file: () => ({
      name: "bank.xlsx",
      data: makeXlsx([
        {
          name: "Bank",
          rows: [
            ["ល.រ", "ចម្លើយ", "សំណួរ", "ជម្រើស ក", "ជម្រើស ខ", "ជម្រើស គ", "ការពន្យល់"],
            [1, "ខ", "Capital of France?", "Berlin", "Paris", "Rome", "Paris is the capital."],
            [2, 3, "Largest planet?", "Mars", "Venus", "Jupiter", ""],
            [3, "Mars", "Red planet?", "Mars", "Earth", "Saturn", ""],
          ],
        },
      ]),
    }),
    expect: { count: 3, answers: "BCA", explanations: 1 },
  },
  {
    id: "xlsx-headerless",
    group: "Spreadsheets",
    title: "Excel bank without a header (Question, A, B, C, D, Answer)",
    support: "partly",
    remark: "Columns are guessed; the preview says so and asks to check",
    file: () => ({
      name: "noheader.xlsx",
      data: makeXlsx([{ name: "Sheet1", rows: [["Q one?", "a", "b", "c", "d", "B"], ["Q two?", "a", "b", "c", "d", "D"]] }]),
    }),
    expect: { count: 2, answers: "BD", notes: ["headerGuessed"], checks: ["headerGuessed"] },
  },
  {
    id: "xlsx-kahoot",
    group: "Spreadsheets",
    title: "Kahoot / Quizizz template (Answer 1–4, Correct answer(s))",
    support: "supported",
    file: () => ({
      name: "kahoot.xlsx",
      data: makeXlsx([
        {
          name: "Kahoot",
          rows: [
            ["Quiz template"],
            ["Question - max 120 characters", "Answer 1 - max 75 characters", "Answer 2", "Answer 3", "Answer 4", "Time limit (sec)", "Correct answer(s) - choose at least one"],
            ["Sky colour?", "Green", "Blue", "Red", "Black", 20, 2],
            ["Even numbers?", "2", "3", "4", "5", 20, "1,3"],
          ],
        },
      ]),
    }),
    expect: { count: 2, answers: "B?", problems: ["multipleAnswers"] },
  },
  {
    id: "xlsx-sheets",
    group: "Spreadsheets",
    title: "Excel bank split over several sheets",
    support: "supported",
    file: () => ({
      name: "chapters.xlsx",
      data: makeXlsx([
        { name: "Chapter 1", rows: [["Question", "A", "B", "Answer"], ["One?", "x", "y", "A"]] },
        { name: "Chapter 2", rows: [["Question", "A", "B", "Answer"], ["Two?", "x", "y", "B"]] },
      ]),
    }),
    expect: { count: 2, answers: "AB", notes: ["sheets"] },
  },
  {
    id: "xlsx-limon",
    group: "Khmer",
    title: "Excel in a legacy Khmer font",
    support: "message",
    file: () => ({ name: "limon.xlsx", data: makeXlsx([{ name: "S", rows: [["Question", "A", "B", "Answer"], [LIMON, "k", "x", "A"]] }], { font: "Limon S1" }) }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "csv",
    group: "Spreadsheets",
    title: "CSV with quotes, commas and line breaks in cells",
    support: "supported",
    file: () => ({
      name: "bank.csv",
      data: utf8('Question,Option A,Option B,Option C,Correct Answer,Explanation\n"Which, of these, is a fruit?",Carrot,Apple,Potato,B,"An apple is\na fruit."\nPick ""two"",one,two,three,two,\n'),
    }),
    expect: { count: 2, answers: "BB", explanations: 1 },
  },
  {
    id: "tsv",
    group: "Spreadsheets",
    title: "TSV / semicolon-separated (Excel in many countries)",
    support: "supported",
    file: () => ({ name: "bank.tsv", data: utf8("Question\tA\tB\tAnswer\nOne?\tx\ty\tA\nTwo?\tx\ty\tB\n") }),
    expect: { count: 2, answers: "AB" },
  },
  {
    id: "csv-semicolon-1252",
    group: "Text encodings",
    title: "CSV saved as Windows-1252 with semicolons",
    support: "supported",
    remark: "Decoded as Windows-1252, with a note to check special characters",
    file: () => ({ name: "excel-fr.csv", data: windows1252("Question;A;B;Answer\nCafé or tea?;Café;Thé;A\n") }),
    expect: { count: 1, answers: "A", notes: ["encodingFallback"], firstOptions: ["Café", "Thé"] },
  },
  {
    id: "quizlet-tsv",
    group: "Spreadsheets",
    title: "Quizlet export (term, definition) for listening",
    support: "supported",
    kind: "listening",
    file: () => ({ name: "quizlet.tsv", data: utf8("apple\tផ្លែប៉ោម\nbook\tសៀវភៅ\n") }),
    expect: { count: 2 },
  },
  {
    id: "reading-table",
    group: "Spreadsheets",
    title: "A spreadsheet chosen in the Reading editor",
    support: "message",
    kind: "reading",
    file: () => ({ name: "reading.xlsx", data: makeXlsx([{ name: "S", rows: [["Question", "Answer"], ["x", "y"]] }]) }),
    expect: { reason: "readingTable" },
  },
  {
    id: "json-kahoot",
    group: "JSON",
    title: "Kahoot-like JSON ({question, answers:[{answer, correct}]})",
    support: "supported",
    file: () => txt("kahoot.json", JSON.stringify({ questions: [{ question: "Sky?", answers: [{ answer: "Green", correct: false }, { answer: "Blue", correct: true }] }] })),
    expect: { count: 1, answers: "B" },
  },
  {
    id: "json-forms",
    group: "JSON",
    title: "Google-Forms-like JSON (items / questionItem / grading)",
    support: "supported",
    file: () =>
      txt(
        "form.json",
        JSON.stringify({
          form: {
            items: [
              { title: "2 + 2?", questionItem: { question: { choiceQuestion: { options: [{ value: "3" }, { value: "4" }] }, grading: { correctAnswers: { answers: [{ value: "4" }] } } } } },
            ],
          },
        })
      ),
    expect: { count: 1, answers: "B" },
  },
  {
    id: "json-variants",
    group: "JSON",
    title: "JSON wrappers, options as object, answer as letter / index / text",
    support: "supported",
    file: () =>
      txt(
        "variants.json",
        JSON.stringify({
          data: {
            questions: [
              { q: "One?", options: { A: "x", B: "y" }, answer: "B" },
              { question: "Two?", choices: ["x", "y"], correctAnswer: 0 },
              { text: "Three?", options: ["x", "y"], answer: "y" },
            ],
          },
        })
      ),
    expect: { count: 3, answers: "BAB", noChecks: ["legacyKhmerText"] },
  },
  {
    id: "json-quizlet",
    group: "JSON",
    title: "Quizlet-like JSON ({term, definition}) for listening",
    support: "supported",
    kind: "listening",
    file: () => txt("terms.json", JSON.stringify([{ term: "apple", definition: "a fruit" }, { term: "book", definition: "to read" }])),
    expect: { count: 2 },
  },
  {
    id: "txt-utf8-bom",
    group: "Text encodings",
    title: "Text UTF-8 with BOM",
    support: "supported",
    file: () => ({ name: "bom.txt", data: utf8(q4(1, "BOM question?"), true) }),
    expect: { count: 1, numbers: [1] },
  },
  {
    id: "txt-utf16le",
    group: "Text encodings",
    title: "Text UTF-16 LE (Windows “Unicode”)",
    support: "supported",
    file: () => ({ name: "le.txt", data: utf16(KHMER_Q.join("\r\n"), "le") }),
    expect: { count: 2, answers: "BA" },
  },
  {
    id: "txt-utf16be",
    group: "Text encodings",
    title: "Text UTF-16 BE",
    support: "supported",
    file: () => ({ name: "be.txt", data: utf16(q4(1, "Big endian?"), "be") }),
    expect: { count: 1 },
  },
  {
    id: "txt-1252",
    group: "Text encodings",
    title: "Text in Windows-1252 (not valid UTF-8)",
    support: "supported",
    file: () => ({ name: "ansi.txt", data: windows1252(q4(1, "What does “café” mean?", "Answer: B", ["Tea", "Coffee"])) }),
    expect: { count: 1, notes: ["encodingFallback"], questionContains: ['"café"'] },
  },
  { id: "doc", group: "File types", title: "Old Word (.doc)", support: "message", remark: "“Save it as .docx or PDF first”", file: () => ({ name: "old.doc", data: utf8("x") }), expect: { reason: "oldDoc" } },
  { id: "xls", group: "File types", title: "Old Excel (.xls)", support: "message", remark: "“Save it as .xlsx or CSV first”", file: () => ({ name: "old.xls", data: utf8("x") }), expect: { reason: "oldXls" } },
  { id: "ppt", group: "File types", title: "Old PowerPoint (.ppt)", support: "message", remark: "“Save it as .pptx or PDF first”", file: () => ({ name: "old.ppt", data: utf8("x") }), expect: { reason: "oldPpt" } },
  { id: "pages", group: "File types", title: "Apple Pages / Numbers / Keynote", support: "message", remark: "“Export to Word, Excel, PowerPoint or PDF”", file: () => ({ name: "notes.pages", data: utf8("x") }), expect: { reason: "apple" } },
  { id: "image", group: "File types", title: "Photo or screenshot (jpg, png, heic)", support: "message", remark: "“Use Create with AI” (no OCR)", file: () => ({ name: "photo.heic", data: utf8("x") }), expect: { reason: "image" } },

  // ---------------- How the answer is marked ----------------
  {
    id: "answer-lines",
    group: "Answer marking",
    title: "Answer lines: Answer: C · Ans: c · Correct answer: (b) · Key: C · ចម្លើយ៖ ខ · Answer: C) text",
    support: "supported",
    file: () =>
      txt(
        "answers.txt",
        [
          q4(1, "One?", "Answer: C"),
          q4(2, "Two?", "Ans: c"),
          q4(3, "Three?", "Correct answer: (b)"),
          q4(4, "Four?", "Key: C"),
          q4(5, "Five?", "ចម្លើយ៖ ខ"),
          q4(6, "Six?", "Answer: D) Delta"),
          q4(7, "Seven?", "Solution: (a)"),
        ].join("\n")
      ),
    expect: { count: 7, answers: "CCBCBDA" },
  },
  {
    id: "answer-key-end",
    group: "Answer marking",
    title: "Answer key at the end (1. C  2. B / 1-C, 2-B / a table)",
    support: "supported",
    file: () => ({
      name: "key-table.docx",
      data: makeDocx(
        [q4(1, "One?", ""), q4(2, "Two?", ""), q4(3, "Three?", "")].join("\n").split("\n").map((l) => docxPara(l)).join("") +
          docxPara("Answer Key") +
          docxTable([["1", "C"], ["2", "A"], ["3", "D"]])
      ),
    }),
    expect: { count: 3, answers: "CAD" },
  },
  {
    id: "answer-key-inline",
    group: "Answer marking",
    title: "Answer key on one line, no header (1.C 2.B 3.A)",
    support: "supported",
    file: () => txt("key.txt", [q4(1, "One?", ""), q4(2, "Two?", ""), q4(3, "Three?", ""), "1.C 2.B 3.A"].join("\n")),
    expect: { count: 3, answers: "CBA" },
  },
  {
    id: "answer-key-sections",
    group: "Answer marking",
    title: "Answer keys per section, with numbering restarting",
    support: "supported",
    file: () =>
      txt(
        "sections.txt",
        ["Section 1: Cells", q4(1, "S1 one?", ""), q4(2, "S1 two?", ""), "Section 2: Genes", q4(1, "S2 one?", ""), q4(2, "S2 two?", ""), "Answer Key", "Section 1", "1-A, 2-B", "Section 2", "1-C, 2-D"].join("\n")
      ),
    expect: { count: 4, answers: "ABCD" },
  },
  {
    id: "docx-bold",
    group: "Answer marking",
    title: "Word: correct option in bold",
    support: "supported",
    file: () => ({ name: "bold.docx", data: boldAnswerDocx((t) => ({ runs: [{ text: t, bold: true }] })) }),
    expect: { count: 3, answers: "BDA" },
  },
  {
    id: "docx-underline",
    group: "Answer marking",
    title: "Word: correct option underlined",
    support: "supported",
    file: () => ({ name: "underline.docx", data: boldAnswerDocx((t) => ({ runs: [{ text: t, underline: true }] })) }),
    expect: { count: 3, answers: "BDA" },
  },
  {
    id: "docx-highlight",
    group: "Answer marking",
    title: "Word: correct option highlighted",
    support: "supported",
    file: () => ({ name: "highlight.docx", data: boldAnswerDocx((t) => ({ runs: [{ text: t, highlight: "yellow" }] })) }),
    expect: { count: 3, answers: "BDA" },
  },
  {
    id: "docx-color",
    group: "Answer marking",
    title: "Word: correct option in colour (letter not coloured)",
    support: "supported",
    file: () => ({ name: "color.docx", data: boldAnswerDocx((t) => ({ runs: [{ text: t.slice(0, 3) }, { text: t.slice(3), color: "FF0000" }] })) }),
    expect: { count: 3, answers: "BDA" },
  },
  {
    id: "docx-ambiguous",
    group: "Answer marking",
    title: "Word: formatting marks more than one option",
    support: "partly",
    remark: "Not guessed: flagged “More than one option is marked”, the user taps the right one",
    file: () => ({
      name: "two-bold.docx",
      data: makeDocx(["1. Which?", { runs: [{ text: "A. One", bold: true }] }, { runs: [{ text: "B. Two", bold: true }] }, "C. Three", "D. Four"]),
    }),
    expect: { count: 1, answers: "?", problems: ["ambiguousMarks"] },
  },
  {
    id: "docx-all-bold",
    group: "Answer marking",
    title: "Word: every option bold (style, not a mark)",
    support: "partly",
    remark: "Ignored as a mark; flagged as no answer",
    file: () => ({ name: "all-bold.docx", data: makeDocx(["1. Which?", ...["A. One", "B. Two", "C. Three"].map((t) => ({ runs: [{ text: t, bold: true }] }))]) }),
    expect: { count: 1, answers: "?", problems: ["noAnswer"] },
  },
  {
    id: "marks",
    group: "Answer marking",
    title: "Marks on an option: *C.  C.*  ✓  ✔  (✓)",
    support: "supported",
    file: () =>
      txt(
        "marks.txt",
        ["1. a?", "A. x", "*B. y", "C. z", "", "2. b?", "A. x", "B. y", "C. z*", "", "3. c?", "A. x ✓", "B. y", "", "4. d?", "A. x", "B. y ✔", "", "5. e?", "A. x (✓)", "B. y"].join("\n")
      ),
    expect: { count: 5, answers: "BCABA" },
  },
  {
    id: "no-answer",
    group: "Answer marking",
    title: "No answer marked at all",
    support: "partly",
    remark: "Imported with the one-tap fix; summary “N questions have no answer marked”",
    file: () => txt("none.txt", [q4(1, "One?", ""), q4(2, "Two?", ""), q4(3, "Three?", "")].join("\n")),
    expect: { count: 3, answers: "???", checks: ["missingAnswers"] },
  },
  {
    id: "multiple-answers",
    group: "Answer marking",
    title: "Several correct answers (Answer: A, C)",
    support: "partly",
    remark: "The app keeps one answer: flagged, the user picks one",
    file: () => txt("multi.txt", [q4(1, "Pick two?", "Answer: A, C"), q4(2, "Pick two again?", "Answer: B and D")].join("\n")),
    expect: { count: 2, answers: "??", problems: ["multipleAnswers"], checks: ["multipleAnswers"] },
  },

  // ---------------- Question and option layout ----------------
  {
    id: "numbering",
    group: "Layout",
    title: "Numbering: 1.  1)  (1)  Q1  Q.1  Question 1:  #1  ១.",
    support: "supported",
    file: () =>
      txt(
        "numbering.txt",
        ["1. a?", "A) x", "B) y", "", "2) b?", "A) x", "B) y", "", "(3) c?", "A) x", "B) y", "", "Q4 d?", "A) x", "B) y", "", "Q.5 e?", "A) x", "B) y", "", "Question 6: f?", "A) x", "B) y", "", "#7 g?", "A) x", "B) y", "", "៨. h?", "A) x", "B) y"].join("\n")
      ),
    expect: { count: 8, numbers: [1, 2, 3, 4, 5, 6, 7, 8] },
  },
  {
    id: "word-numbering",
    group: "Layout",
    title: "Word automatic numbering and bullet options",
    support: "supported",
    file: () => ({
      name: "auto.docx",
      data: makeDocx(
        [
          { runs: "Capital of France?", numId: 1 },
          { runs: "Berlin", numId: 1, ilvl: 1 },
          { runs: "Paris", numId: 1, ilvl: 1 },
          "Answer: B",
          { runs: "Largest ocean?", numId: 1 },
          { runs: "Atlantic", numId: 3 },
          { runs: [{ text: "Pacific", bold: true }], numId: 3 },
        ],
        { numbering: DOCX_NUMBERING }
      ),
    }),
    expect: { count: 2, numbers: [1, 2], answers: "BB" },
  },
  {
    id: "option-styles",
    group: "Layout",
    title: "Options: A.  A)  (A)  a.  a)  [A]  ក ខ គ ឃ  i/ii/iii/iv  bullets",
    support: "supported",
    file: () =>
      txt(
        "options.txt",
        [
          "1. letters?", "A. x", "b) y", "(C) z", "[D] w", "Answer: D", "",
          "2. khmer?", "ក) x", "ខ) y", "Answer: ខ", "",
          "3. roman?", "i) x", "ii) y", "iii) z", "iv) w", "Answer: C", "",
          "4. bullets?", "• x", "• y", "• z", "Answer: y",
        ].join("\n")
      ),
    expect: { count: 4, answers: "DBCB" },
  },
  {
    id: "numbered-options",
    group: "Layout",
    title: "Options numbered 1)–4) under numbered questions",
    support: "supported",
    file: () => txt("numopts.txt", ["1. Which is even?", "1) one", "2) two", "3) three", "Answer: 2", "", "2. Which is odd?", "1. four", "2. five", "Answer: 2"].join("\n")),
    expect: { count: 2, numbers: [1, 2], answers: "BB", firstOptions: ["one", "two", "three"] },
  },
  {
    id: "inline-options",
    group: "Layout",
    title: "Options on one line (spaces or tabs)",
    support: "supported",
    file: () => txt("inline.txt", "1. Capital? A. Paris B. London C. Rome D. Madrid\nAnswer: A\n\n2. Largest?\nA. Mars\tB. Jupiter\tC. Venus\nAnswer: B"),
    expect: { count: 2, answers: "AB", firstOptions: ["Paris", "London", "Rome", "Madrid"] },
  },
  {
    id: "true-false",
    group: "Layout",
    title: "True/False (T/F, True/False, ត្រូវ/ខុស)",
    support: "supported",
    remark: "Become two-option questions",
    file: () => txt("tf.txt", ["1. The sun is a star. (T/F)", "Answer: T", "", "2. Water boils at 50°C.", "Answer: False", "", "៣. ផែនដីរាងមូល។ ត្រូវ/ខុស", "ចម្លើយ៖ ត្រូវ"].join("\n")),
    expect: { count: 3, answers: "ABA", checks: ["trueFalse"] },
  },
  {
    id: "case-stem",
    group: "Layout",
    title: "Case-based stem shared by several questions",
    support: "supported",
    remark: "The case is added to each of its questions",
    file: () =>
      txt(
        "case.txt",
        ["Questions 1-2 refer to the following case:", "A 30-year-old patient has a fever.", q4(1, "Most likely cause?"), q4(2, "Best first test?", "Answer: A"), q4(3, "Unrelated?", "Answer: C")].join("\n")
      ),
    expect: { count: 3, answers: "BAC", questionContains: ["A 30-year-old patient has a fever.<br><br>Most likely cause?"], checks: ["sharedStem"] },
  },
  {
    id: "multiline",
    group: "Layout",
    title: "Multi-line and multi-paragraph question stems",
    support: "supported",
    file: () => txt("multiline.txt", ["Question 1", "A long question that", "continues on a second line", "", "and has a second paragraph?", "A) yes", "B) no", "Answer: A"].join("\n")),
    expect: { count: 1, questionContains: ["continues on a second line and has a second paragraph?"] },
  },
  {
    id: "all-of-above",
    group: "Layout",
    title: "“All / None of the above”, “Both A and B”",
    support: "supported",
    remark: "Kept in place when options are mixed in practice and exams",
    file: () => txt("aota.txt", [q4(1, "Which?", "Answer: D", ["Cats", "Dogs", "Birds", "All of the above"]), q4(2, "Pick?", "Answer: C", ["x", "y", "Both A and B", "None of these"])].join("\n")),
    expect: { count: 2, checks: ["keepOrder"] },
  },
  {
    id: "explanation-labels",
    group: "Layout",
    title: "Explanation labels: Explanation, Rationale, Reason, Note, Exp, Solution, ពន្យល់",
    support: "supported",
    file: () =>
      txt(
        "expl.txt",
        ["Rationale", "Reason", "Note", "Exp", "Solution", "ពន្យល់", "Explanation"].map((l, i) => q4(i + 1, `Q${i + 1}?`, `Answer: A\n${l}: because ${i + 1}`)).join("\n")
      ),
    expect: { count: 7, explanations: 7 },
  },
  {
    id: "non-mcq",
    group: "Layout",
    title: "Essay, matching and fill-in items mixed in",
    support: "partly",
    remark: "Skipped and listed: “N items aren't multiple choice and were skipped”",
    file: () => txt("mixed.txt", [q4(1, "Real MCQ?"), "2. Explain photosynthesis in your own words.", "", "3. The powerhouse of the cell is ________.", "", q4(4, "Another MCQ?")].join("\n")),
    expect: { count: 2, skipped: 2, checks: ["notMcq"] },
  },
  {
    id: "figure",
    group: "Layout",
    title: "Questions that need a figure or table",
    support: "partly",
    remark: "Imported, flagged “may need the picture” (pictures can't come along)",
    file: () => txt("figure.txt", [q4(1, "In Figure 2, which part is the nucleus?"), q4(2, "Using the table below, which value is highest?"), q4(3, "Plain question?")].join("\n")),
    expect: { count: 3, checks: ["needsPicture"] },
  },
  {
    id: "noise",
    group: "Layout",
    title: "Course title, Name: ____, instructions, section titles, headers",
    support: "supported",
    file: () =>
      txt(
        "noise.txt",
        ["BIOLOGY 101 – MIDTERM EXAM", "Name: ______________   Date: ________", "Instructions: Choose the best answer for each question.", "", q4(1, "First?"), "Answer all questions in this section.", "II. GENETICS", q4(2, "Second?", "Answer: C\nExplanation: Because.")].join("\n")
      ),
    expect: { count: 2, answers: "BC", nowhere: ["Name", "Instructions", "GENETICS", "Answer all"] },
  },

  // ---------------- Text cleanup ----------------
  {
    id: "cleanup",
    group: "Text cleanup",
    title: "Smart quotes, non-breaking spaces, zero-width, soft hyphens, ligatures",
    support: "supported",
    file: () => txt("cleanup.txt", "1. What is the “ﬁrst” e­lement​?\nA) Hy­drogen\nB) Helium\nAnswer: A"),
    expect: { count: 1, questionContains: ['What is the "first" element?'], firstOptions: ["Hydrogen", "Helium"] },
  },

  // ---------------- Khmer ----------------
  {
    id: "khmer-docx",
    group: "Khmer",
    title: "Unicode Khmer in Word (Khmer labels and numerals)",
    support: "supported",
    file: () => ({ name: "khmer.docx", data: makeDocx(KHMER_Q) }),
    expect: { count: 2, answers: "BA", numbers: [1, 2], explanations: 1, noChecks: ["brokenKhmer", "legacyKhmerText"] },
  },
  {
    id: "khmer-xlsx",
    group: "Khmer",
    title: "Unicode Khmer in Excel",
    support: "supported",
    file: () => ({ name: "khmer.xlsx", data: makeXlsx([{ name: "S", rows: [["សំណួរ", "ក", "ខ", "ចម្លើយ"], ["ទឹកមានរូបមន្តអ្វី?", "H2O", "CO2", "ក"]] }]) }),
    expect: { count: 1, answers: "A" },
  },
  {
    id: "khmer-odt",
    group: "Khmer",
    title: "Unicode Khmer in OpenDocument",
    support: "supported",
    file: () => ({ name: "khmer.odt", data: makeOdt(KHMER_Q.map((l) => `<text:p>${l}</text:p>`).join("")) }),
    expect: { count: 2, answers: "BA", noChecks: ["brokenKhmer", "legacyKhmerText"] },
  },
  {
    id: "limon-docx",
    group: "Khmer",
    title: "Word in a legacy Khmer font (Limon S1 / ABC)",
    support: "message",
    remark: "“This file uses an old Khmer font (Limon)…”: convert to Unicode or use Create with AI",
    file: () => ({ name: "limon.docx", data: makeDocx([LIMON, LIMON].map((t) => ({ runs: [{ text: t, font: "Limon S1" }] }))) }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "limon-docx-default-font",
    group: "Khmer",
    title: "Word whose default font is a legacy Khmer font (ABC-TEXT)",
    support: "message",
    file: () => ({ name: "abc.docx", data: makeDocx([LIMON, LIMON], { defaultFont: "ABC-TEXT-05" }) }),
    expect: { reason: "legacyKhmer" },
  },
  {
    id: "limon-text",
    group: "Khmer",
    title: "Legacy Khmer pasted as text (no font information)",
    support: "partly",
    remark: "Detected from the text itself and warned; not converted",
    file: () => txt("limon.txt", Array.from({ length: 6 }, () => LIMON).join("\n")),
    expect: { checks: ["legacyKhmerText"] },
  },
  {
    id: "broken-khmer",
    group: "Khmer",
    title: "Damaged Khmer text layer (vowels first, private-use glyphs)",
    support: "partly",
    remark: "Warned “This file's Khmer text looks damaged”; text stays editable",
    file: () => txt("broken.txt", Array.from({ length: 8 }, (_, i) => `${i + 1}. ើតកោសិកា ាប្រើ ិអ្វី?\nA) ុស្នូល\nB) ីមីតូ\nAnswer: A`).join("\n\n")),
    expect: { count: 8, checks: ["brokenKhmer"] },
  },
]
